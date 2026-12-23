import io
import json
import os
import sys
import unittest
import urllib.error
from datetime import date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
import calcular as c
import discos
import comum
import curadoria as cu
import imprensa as im
import manutencao as mn
import spotify as sp
import vigia

sys.path.insert(0, str(RAIZ / ".claude"))
import arrumar
import trava

MAPA = {"familias": {"prog": "Progressivo", "mpb": "MPB", "other": "Outros"},
        "generos": {"pr": {"nome": "Rock progressivo", "familia": "prog"}, "sa": {"nome": "Samba", "familia": "mpb"},
                    "no": {"nome": "Ruído", "familia": "other"}},
        "artistas": {"Camel": {"g": "pr", "decada": "1970", "pais": "Reino Unido"}, "Cartola": {"g": "sa"}}}


def uts(s):
    return int(datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=c.FUSO).timestamp())


def tocada(quando, artista, faixa, album="Disco"):
    return {"played_at": quando, "track": {"name": faixa, "artists": [{"name": artista}, {"name": "Convidado"}], "album": {"name": album}}}


class Spotify(unittest.TestCase):
    def test_converter(self):
        r = sp.converter({"items": [tocada("2026-12-22T10:00:01.987Z", "B", "2"), tocada("2026-12-22T09:00:00Z", "A", "1"),
                                    {"played_at": "2026-12-22T08:00:00Z", "track": None}]})
        self.assertEqual([x[:4] for x in r], [(1797930000, "A", "Disco", "1"), (1797933601, "B", "Disco", "2")])

    def test_item_estranho_nao_derruba_os_outros(self):
        bom, semdur = tocada("2026-12-22T10:00:00Z", "B", "2"), tocada("2026-12-22T11:00:00Z", "C", "3")
        semdur["track"]["duration_ms"] = None
        ruins = [None, {}, {"played_at": None, "track": bom["track"]}, {"played_at": "ontem", "track": bom["track"]}, {"played_at": "2026-12-22T08:00:00Z", "track": {"artists": []}},
                 tocada("2026-12-22T08:00:00Z", "", "sem artista"), tocada("2026-12-22T08:00:00Z", None, "x")]
        self.assertEqual([x[1] for x in sp.converter({"items": [*ruins, bom, semdur]})], ["B", "C"])
        self.assertEqual(sp.converter({"items": None}), [])

    def test_faixa_pulada_nao_comeca_antes_da_anterior(self):
        a, b = tocada("2026-12-22T09:00:00Z", "A", "1"), tocada("2026-12-22T09:00:40Z", "B", "2")
        b["track"]["duration_ms"] = 600_000
        self.assertEqual([(x[1], x[0]) for x in sp.converter({"items": [b, a]})], [("A", 1797930000), ("B", 1797930000)])

    def test_corte_e_inicio_da_faixa(self):
        a, b = tocada("2026-12-22T09:00:00Z", "A", "1"), tocada("2026-12-22T10:00:00Z", "B", "2")
        b["track"]["duration_ms"] = 180_400
        self.assertEqual([x[:4] for x in sp.converter({"items": [a, b]}, 1797930000)], [(1797933600 - 180, "B", "Disco", "2")])

    def test_juntar(self):
        L = [(i, "A", "", f"f{i}") for i in range(50)]
        novo = lambda ini, a, t, dur=180, al="": (ini, a, al, t, ini + dur, dur)
        self.assertEqual(sp.juntar(L, [novo(u, a, t) for u, a, _, t in L[10:]]), (L, 0))
        self.assertEqual(sp.juntar(L, [novo(5, "B", "offline")]), (sorted(L + [(5, "B", "", "offline")]), 1))
        # O Spotify pode mudar um segundo entre duas buscas; repetir a faixa em seguida é outra execução.
        um = [(1000, "A", "D", "x")]
        self.assertEqual(sp.juntar(um, [novo(1001, "A", "x")]), (um, 0))
        self.assertEqual(sp.juntar(um, [novo(1000, "A", "x"), novo(1180, "A", "x", al="D")]), (um + [(1180, "A", "D", "x")], 1))

    def test_usa_a_grafia_do_historico(self):
        L = [(1, "The Mamas & the Papas", "Disco Azul", "Amor Na Contra Mão")]
        r, n = sp.juntar(L, [(500, "The Mamas & The Papas", "disco azul", "Amor na Contra Mão", 680, 180), (900, "Novo", "É", "Ñ", 1080, 180)])
        self.assertEqual((r[1:], n), ([(500, *L[0][1:]), (900, "Novo", "É", "Ñ")], 2))

    def test_codigo(self):
        self.assertEqual(sp.codigo(" http://127.0.0.1:8888/callback?code=AQ-x_1&state=z "), "AQ-x_1")
        self.assertEqual(sp.codigo("AQ"), "AQ")
        for ruim in ("", "http://127.0.0.1:8888/callback?error=access_denied"):
            with self.assertRaises(sp.ErroSpotify):
                sp.codigo(ruim)

    def test_tenta_de_novo_e_nao_mostra_segredo(self):
        n = []

        def abrir(req, timeout):
            n.append(1)
            if len(n) == 1:
                raise urllib.error.HTTPError("u", 503, "x", {}, io.BytesIO(b""))
            return io.BytesIO(b'{"ok":1}')
        self.assertEqual(sp.pedir(None, abrir, lambda s: None), {"ok": 1})

        def recusa(req, timeout):
            raise urllib.error.HTTPError("https://x/?t=SEGREDO", 400, "x", {}, io.BytesIO(b'{"error":"invalid_grant","error_description":"Refresh token revoked"}'))
        with self.assertRaises(sp.ErroSpotify) as e:
            sp.pedir(None, recusa, lambda s: None)
        self.assertEqual(str(e.exception), "HTTP 400, Refresh token revoked")

    def test_ciclo_completo(self):
        """Autoriza, importa, repete sem duplicar e troca o token quando o Spotify manda outro."""
        itens = [tocada("2026-12-22T09:00:00Z", "A", "1")]

        def pedir(req):
            if req.full_url == sp.RECENTES:
                self.assertEqual(req.get_header("Authorization"), "Bearer acesso")
                return {"items": itens}
            corpo = req.data.decode()
            if "authorization_code" in corpo:
                return {"access_token": "acesso", "refresh_token": "R1"}
            self.assertIn("refresh_token=R1" if len(itens) == 1 else "refresh_token=R2", corpo)
            return {"access_token": "acesso", "refresh_token": "R2"} if len(itens) == 1 else {"access_token": "acesso"}
        amb = {"SPOTIFY_CLIENT_ID": "id", "SPOTIFY_CLIENT_SECRET": "s3gredo", "SPOTIFY_RETORNO": "cod"}
        with TemporaryDirectory() as d, patch.dict(os.environ, amb), patch.object(sp, "pedir", pedir), \
                patch.object(sp, "TOKEN", Path(d) / "t.enc"), patch.object(sp, "FONTES", Path(d) / "f.json"), patch("builtins.print"), \
                patch.object(sp, "ler_scrobbles", lambda: comum.ler_scrobbles(Path(d) / "s.csv")), \
                patch.object(sp, "gravar_scrobbles", lambda L: comum.gravar_scrobbles(L, Path(d) / "s.csv")):
            sp.autorizar()
            self.assertNotIn("R1", sp.TOKEN.read_text())
            sp.importar()
            itens.append(tocada("2026-12-22T09:05:00Z", "B", "2"))
            sp.importar()
            sp.importar()
            self.assertEqual([x[3] for x in comum.ler_scrobbles(Path(d) / "s.csv")], ["1", "2"])
            os.environ["SPOTIFY_CLIENT_SECRET"] = "outro"
            with self.assertRaises(sp.ErroSpotify):
                sp.importar()


class Arquivo(unittest.TestCase):
    def test_csv_ida_e_volta(self):
        L = [(1, 'Aspas "e", vírgula', "", "linha\nquebrada"), (2, "小野リサ", "Ç", "ã")]
        with TemporaryDirectory() as d:
            comum.gravar_scrobbles(L, Path(d) / "x.csv")
            self.assertEqual(comum.ler_scrobbles(Path(d) / "x.csv"), L)


class Discos(unittest.TestCase):
    F = discos.Fichas([["Cartola", "Cartola (1974)", 1974, "#1 #2 #3"], ["Cartola", "Cartola (1976)", 1976, ""],
                       ["Yes", "90125", 1983, "#4 #5 #6"]], [{"itens": [[1, "Tim Maia", "Racional", 1975]]}],
                      {"Banda Nova": 2010, "Banda Velha": 1970})

    def test_tira_a_edicao_e_guarda_o_nome(self):
        for cru, limpo in (("Dirt (2022 Remaster)", "Dirt"), ("90125 (Deluxe Version)", "90125"),
                           ("Cartola (1974)", "Cartola (1974)"), ("Weezer (Teal Album)", "Weezer (Teal Album)"),
                           ("Remaster", "Remaster")):
            self.assertEqual(discos.limpo(cru), limpo)

    def test_homonimos_nao_se_misturam(self):
        self.assertEqual(self.F.ficha("Cartola", "Cartola (1974)"), [1974, 0, ["#1", "#2", "#3"]])
        self.assertEqual(self.F.ficha("Cartola", "Cartola (1976)"), [1976, 0, 0])

    def test_diario_junta_edicoes_e_conta_por_dia(self):
        L = [(uts("2024-01-01 10:00"), "Yes", "90125", "Leave It"), (uts("2024-01-01 11:00"), "Yes", "90125 (Deluxe Version)", "Leave It"),
             (uts("2024-01-03 11:00"), "Yes", "", "Solta")]
        d = discos.diario([s for s in c.preparar(L, MAPA) if not s.ruido], self.F)
        self.assertEqual((d["inicio"], d["artistas"]), ("2024-01-01", ["Yes"]))
        self.assertEqual(d["discos"], [["90125", 0, 1983, 0, ["#4", "#5", "#6"]]])
        self.assertEqual(d["faixas"], [["Leave It", 0, 0], ["Solta", 0, -1]])
        self.assertEqual(d["dias"], [[0, 0, 0], [2, 1]])

    def test_vinil_ou_cd(self):
        self.assertEqual(self.F.ficha("Yes", "90125 (Deluxe Version)"), [1983, 0, ["#4", "#5", "#6"]])
        self.assertEqual(self.F.ficha("Banda Nova", "Sem ano"), [0, 1, 0])
        self.assertEqual(self.F.ficha("Banda Velha", "Sem ano"), [0, 0, 0])
        self.assertEqual(self.F.ficha("Ninguém", "Nada"), [0, 0, 0])


class Calcular(unittest.TestCase):
    def setUp(self):
        self.L = [(uts("2024-01-01 23:50"), "Camel", "Mirage", "Freefall"),
                  (uts("2024-01-02 00:10"), "Camel", "Mirage", "Supertwister"),
                  (uts("2024-01-02 04:59"), "Cartola", "Cartola", "Alvorada - Remaster"),
                  (uts("2024-01-03 12:00"), "camel", "Mirage", "Freefall"),
                  (uts("2024-03-10 09:00"), "Fulano", "", "Brown Noise 8h"),
                  (uts("2025-02-01 18:00"), "Nova", "Disco", "Um")]
        self.D = c.calcular(self.L, MAPA)

    def test_totais_e_ruido(self):
        m = self.D["meta"]
        self.assertEqual((m["n"], m["noise"], m["activeDays"]), (6, 1, 5))
        self.assertEqual(self.D["years"]["all"]["n"], 5)
        self.assertNotIn("Fulano", [a for a, _ in self.D["years"]["all"]["artists"]])

    def test_fuso_e_dia_da_semana(self):
        self.assertEqual(self.D["daily"][:2], [["2024-01-01", 1], ["2024-01-02", 2]])
        self.assertEqual((self.D["heat"][0][23], self.D["heat"][1][0]), (1, 1))  # segunda 23h, terça 0h

    def test_horario_de_verao_antigo(self):
        s = c.preparar([(1546300800, "A", "", "B")], MAPA)[0]  # 1/1/2019 0h UTC, em pleno horário de verão
        self.assertEqual((s.dia, s.h), (date(2018, 12, 31), 22))

    def test_sessoes(self):
        self.assertEqual(self.D["rec"]["sessions"], 5)  # o ruído também conta como sessão
        self.assertEqual(self.D["rec"]["longSess"][2], 2)

    def test_meses_vazios_aparecem(self):
        self.assertEqual(len(self.D["months"]), 14)
        self.assertIsNone(self.D["months"][1]["top"])
        self.assertIsNone(self.D["months"][2]["top"])  # março só tem ruído

    def test_descobertas(self):
        self.assertEqual(self.D["discYear"][1], [2025, 100.0, 1])
        self.assertEqual(self.D["disc"][-1][2], 4)

    def test_ultimos_30_dias_e_semanas(self):
        from datetime import timezone
        D = c.calcular(self.L, MAPA, datetime(2025, 2, 2, 1, tzinfo=timezone.utc))  # 1/2 às 22h em Brasília
        self.assertEqual((D["ult30"]["desde"], D["ult30"]["n"], D["ult30"]["novos"]), ("2025-01-03", 1, [["Nova", 1]]))
        dia, n, tres, disco = D["semanas"][0]
        self.assertEqual((dia, n, tres[0]), ("2024-01-01", 4, ["Camel", 2]))
        self.assertEqual(sorted(tres[1:]), [["Cartola", 1], ["camel", 1]])
        self.assertEqual(disco[0], "Mirage")
        self.assertEqual(D["semanas"][1], ["2024-01-08", 0, [], 0])
        self.assertEqual(sum(s[1] for s in D["semanas"]), 5)
        self.assertEqual(D["semana"]["desde"], "2025-01-27")
        self.assertEqual(D["months"][0]["h"][10:13], [sum(1 for l in self.L[:4] if datetime.fromtimestamp(l[0], c.FUSO).hour == h) for h in (10, 11, 12)])

    def test_medidas_a_mao(self):
        m = c.concentracao({"a": 1, "b": 1, "c": 1, "d": 1})
        self.assertEqual((m["gini"], m["effN"], m["h"], m["half"]), (0, 4.0, 1, 2))
        self.assertEqual(c.concentracao({"a": 1, "b": 3})["gini"], 0.25)  # |1-3|*2 / (2*4*2)
        z = c.concentracao({str(k): round(1e6 / k) for k in range(1, 301)})
        self.assertAlmostEqual(z["slope"], -1, places=2)
        self.assertEqual(c.indice_h({"a": 5, "b": 3, "c": 3, "d": 1}), 3)

    def test_album_inteiro(self):
        L = [(uts("2024-01-01 10:00") + 200 * i, "A", "X", f"f{i}") for i in range(10)]
        L += [(uts("2024-01-02 10:00") + 200 * i, "A", "X", f"f{i}") for i in range(8)]
        L += [(uts("2024-01-03 10:00") + 200 * i, "A", "X", f"f{i}") for i in range(7)]
        self.assertEqual(c.calcular(L, MAPA)["fullAlb"]["total"], 2)

    def test_album_inteiro_soma_as_edicoes(self):
        L = [(uts("2024-01-01 10:00") + 200 * i, "A", "X", f"Faixa {i} (2009 - Remaster)") for i in range(8)]
        L += [(uts("2024-01-02 10:00") + 200 * i, "A", "X", f"faixa {i} - 2009 Remaster") for i in range(8)]
        # A edição de luxo tem o dobro de faixas; ouvir a comum continua sendo ouvir o disco inteiro.
        L += [(uts("2024-01-03 10:00") + 200 * i, "A", "X (Deluxe Edition)", f"Faixa {i}") for i in range(16)]
        self.assertEqual(c.calcular(arrumar.uma_edicao(L), MAPA)["fullAlb"]["top"], [["A", "X", 3]])

    def test_quem_toca_em_cada_hora(self):
        q = self.D["quem"]
        self.assertEqual((len(q), q[23], q[24]), (168, [["Camel", 1]], [["Camel", 1]]))  # segunda às 23h e terça à 0h
        self.assertEqual(q[6 * 24 + 9], [])  # domingo de manhã só teve ruído

    def test_todo_nome_do_app_existe_no_diario(self):
        """Tocar num disco abre a ficha dele, que é procurada no diário pelo nome exato."""
        dia = lambda d: uts(f"{date(2024, 1, 1) + timedelta(d)} 10:00")
        L = [(dia(0), "Yes", "90125 (Deluxe Version)", "Leave It - Remastered"), (dia(8), "Yes", "90125", "Leave It"), (dia(9), "Yes", "90125", "Changes"),
             (dia(16), "Yes", "90125 [2004 Remaster]", "Hold On (2004 Remaster)"), (dia(23), "Jorge Ben Jor", "Força Bruta", "Mulher Brasileira"),
             (dia(24), "Jorge Ben", "Forca Bruta", "Oba, Lá Vem Ela"), (dia(25), "Jorge Ben", "Forca Bruta", "Zé Canjica")]
        D = c.calcular(arrumar.arrumar(L), MAPA, datetime(2024, 1, 28, tzinfo=c.FUSO))
        d = D["diario"]
        discos_, faixas = {(d["artistas"][a], d["discos"][al][0]) for _, a, al in d["faixas"]}, {(d["artistas"][a], t) for t, a, _ in d["faixas"]}
        citados = {(x[0], x[1]) for v in (D["estante"], D["ult30"]["albums"], D["fullAlb"]["top"], *(y["albums"] for y in D["years"].values())) for x in v}
        citados |= {(r[0], r[2]) for r in D["recentes"]} | {(s[2][0][0], s[3][0]) for s in D["semanas"] if s[3]}
        self.assertEqual(citados - discos_, set())
        self.assertEqual({(x[0], x[1]) for y in D["years"].values() for x in y["tracks"]} - faixas, set())
        self.assertEqual(D["years"]["all"]["tracks"][0], ["Yes", "Leave It", 2])

    def test_noite_de_chuva_e_ruido(self):
        t0 = uts("2024-05-11 01:00")
        noite = [(t0 + 180 * i, f"Gravação {i}", "", "Heavy Rain" if i % 2 else "Soft Night") for i in range(10)]
        musica = [(t0 + 90000 + 180 * i, f"Banda {i}", "", "November Rain" if i == 3 else "Canção") for i in range(10)]
        D = c.calcular([*noite, *musica, (t0 + 180 * 10, "Camel", "Mirage", "Freefall")], MAPA)
        self.assertEqual((D["meta"]["noise"], D["years"]["all"]["n"]), (10, 11))
        self.assertEqual(c.calcular([*noite[:7], *musica], MAPA)["meta"]["noise"], 0)  # poucas faixas não bastam

    def test_genero_inexistente_nao_derruba_o_app(self):
        mapa = {**MAPA, "artistas": {"Camel": {"g": "zz", "decada": "1970", "pais": "Reino Unido"}}}
        self.assertEqual(c.calcular(self.L, mapa)["genres"], [])

    def test_um_scrobble_so(self):
        json.dumps(c.calcular(self.L[:1], MAPA))


class Arrumar(unittest.TestCase):
    def test_tira_so_a_marca_dobrada(self):
        a, b, d = (("A", "", "a"), ("B", "", "b"), ("D", "", "d"))
        dois = [(1000, *a), (1180, *a), (1180, *b), (1400, *b), (1401, *d)]  # começo e fim de cada faixa
        self.assertEqual(arrumar.sem_dobras(dois), [(1000, *a), (1180, *b), (1401, *d)])
        self.assertEqual(arrumar.sem_dobras([(1000, *a), (1001, *a), (1300, *b)]), [(1000, *a), (1300, *b)])
        repetida = [(1000, *a), (1180, *a), (1360, *a), (1540, *b), (1720, *a)]  # ouviu de novo de verdade
        self.assertEqual(arrumar.sem_dobras(repetida), repetida)
        self.assertEqual(arrumar.sem_dobras(dois, ate=999), dois)  # o que vem do Spotify não passa pela regra

    def test_um_artista_so_por_nome(self):
        L = [(1, "José Mendes", "", "x"), (2, "José Mendes", "", "y"), (3, "Jose Mendes", "", "z"), (4, "Hall & Oates", "", "w"), (5, "!!!", "", "v"), (6, "???", "", "v")]
        self.assertEqual([x[1] for x in arrumar.uma_grafia(L)], ["José Mendes"] * 3 + ["Daryl Hall & John Oates", "!!!", "???"])

    def test_homonimos_ganham_o_ano(self):
        L = [(1, "Rita Lee", "Rita Lee", "Doce Vampiro"), (2, "Rita Lee", "Rita Lee", "Lança Perfume"), (3, "Rita Lee", "Rita Lee", "Inédita"), (4, "Rita Lee", "Saúde", "Saúde"),
             (5, "Duran Duran", "Duran Duran (Deluxe Edition)", "Planet Earth - 2010 Remaster"), (6, "Roberto Carlos", "Roberto Carlos (1966 Remasterizado)", "Negro Gato")]
        self.assertEqual([x[2] for x in arrumar.separar_homonimos(L)], ["Rita Lee (1979)", "Rita Lee (1980)", "Rita Lee", "Saúde", "Duran Duran (1981)", "Roberto Carlos (1966)"])

    def test_a_edicao_nao_faz_outra_faixa(self):
        for cru, limpo in (("Starless - 2009 Remaster", "Starless"), ("N.I.B. (2009 - Remaster)", "N.I.B."), ("Big in Japan - Single Version; 2019 Remaster", "Big in Japan"),
                           ("Yours Is No Disgrace (Mono Mix) - 2023 Remaster", "Yours Is No Disgrace"), ("Undone - The Sweater Song - 2024 Remaster", "Undone - The Sweater Song"),
                           ('The Court of the Crimson King - Including "The Return of the Fire Witch" and "The Dance of the Puppets"', "The Court of the Crimson King"),
                           ("21st Century Schizoid Man [Bonus Track] - Radio Version", "21st Century Schizoid Man - Radio Version"), ("Remaster", "Remaster")):
            self.assertEqual(arrumar.sem_etiqueta(cru), limpo)
        for outra in ("Os Segundos (Ao Vivo)", "Gazzillion Ear - Thom Yorke Remix", "Lunar Sea - Demo / Remastered 2023", "La Isla Bonita - Extended Remix", "Thick as a Brick (Pt. I)"):
            self.assertEqual(arrumar.sem_etiqueta(outra), outra)

    def test_discos_e_faixas_ficam_com_o_nome_mais_ouvido(self):
        L = [(1, "Yes", "90125", "Leave It"), (2, "Yes", "90125", "leave it - 2004 Remaster"), (3, "Yes", "90125 (Deluxe Version)", "Leave It"), (4, "Yes", "", "Solta"), (5, "Outro", "90125", "leave it")]
        self.assertEqual(arrumar.uma_edicao(L), [(1, "Yes", "90125", "Leave It", "90125", "Yes"), (2, "Yes", "90125", "Leave It", "90125", "Yes"), (3, "Yes", "90125", "Leave It", "90125 (Deluxe Version)", "Yes"),
                                                 (4, "Yes", "", "Solta", "", "Yes"), (5, "Outro", "90125", "leave it", "90125", "Outro")])

    def test_disco_de_dois_artistas_e_um_so(self):
        esquina = [("Milton Nascimento", "Clube Da Esquina", "Tudo Que Você Podia Ser"), ("Milton Nascimento", "Clube Da Esquina", "Cais"), ("Lô Borges", "Clube da Esquina", "O Trem Azul"),
                   ("Milton Nascimento", "Clube Da Esquina", "Saídas E Bandeiras N. 1"), ("Milton Nascimento", "Clube Da Esquina", "Nuvem Cigana")]
        substance = [("Joy Division", "Substance", "Warsaw"), ("Joy Division", "Substance", "Digital"), ("New Order", "Substance", "Ceremony"), ("New Order", "Substance", "Temptation")]
        L = arrumar.arrumar([(1709290800 + 200 * i, *x) for i, x in enumerate(esquina + substance)])
        self.assertEqual({(x[1], x[2], x[5]) for x in L}, {("Milton Nascimento", "Clube Da Esquina", "Milton Nascimento"), ("Lô Borges", "Clube Da Esquina", "Milton Nascimento"),
                                                           ("Joy Division", "Substance", "Joy Division"), ("New Order", "Substance", "New Order")})  # vizinhos não são o mesmo disco
        D = c.calcular(L, MAPA, datetime(2024, 3, 2, tzinfo=c.FUSO), discos=[["Milton Nascimento", "Clube Da Esquina", 1972, "#111111 #222222 #333333"]])
        self.assertEqual(D["years"]["all"]["albums"], [["Milton Nascimento", "Clube Da Esquina", 5, 1972, 0, ["#111111", "#222222", "#333333"]], ["Joy Division", "Substance", 2, 0, 0, 0], ["New Order", "Substance", 2, 0, 0, 0]])
        self.assertEqual(dict(D["years"]["all"]["artists"]), {"Milton Nascimento": 4, "Lô Borges": 1, "Joy Division": 2, "New Order": 2})  # cada um com as suas faixas
        self.assertEqual((D["meta"]["albums"], D["fullAlb"]["top"]), (3, [["Milton Nascimento", "Clube Da Esquina", 1]]))
        d = D["diario"]
        self.assertEqual({(d["artistas"][a], d["discos"][al][0]) for _, a, al in d["faixas"] if d["artistas"][d["discos"][al][1]] == "Milton Nascimento"}, {("Milton Nascimento", "Clube Da Esquina"), ("Lô Borges", "Clube Da Esquina")})
        so_lo = [s for s in c.preparar(L, MAPA) if s.a == "Lô Borges"]
        self.assertEqual(discos.disco_da_semana(so_lo, "Lô Borges", discos.Fichas([["Milton Nascimento", "Clube Da Esquina", 1972, ""]])), ["Clube Da Esquina", 1972, 0, 0])

    def test_faixa_de_banda_volta_para_a_banda(self):
        L = [(1, "Andrew Latimer", "Breathless", "Echoes"), (2, "Richard Sinclair", "Breathless (2023 Remastered & Expanded Edition)", "Down On The Farm"), (3, "Richard Sinclair", "Caravan Of Dreams", "Only The Brave"), (4, "Andrew Latimer", "", "x")]
        self.assertEqual([x[1] for x in arrumar.da_banda(L)], ["Camel", "Camel", "Richard Sinclair", "Andrew Latimer"])
        self.assertEqual({x[5] for x in arrumar.arrumar([(1, "Marieta Severo", "Chico Buarque", "O Meu Amor"), (9999, "Chico Buarque", "Chico Buarque", "Cálice")])}, {"Chico Buarque"})

    def test_faixa_nao_pode_estar_em_dois_anos(self):
        for disco, anos in arrumar.HOMONIMOS.items():
            todas = [arrumar.nu(t) for ts in anos.values() for t in ts]
            self.assertEqual(len(todas), len(set(todas)), disco)


class Curadoria(unittest.TestCase):
    def test_ano_no_titulo_e_nome_exato_vencem(self):
        acervo = lambda *xs: cu.Acervo(c.preparar([(i, a, al, t) for i, (a, al, t) in enumerate(xs)], MAPA))
        A = acervo(*[("Elis Regina", "Elis (1973)", f"t{i}") for i in range(4)], ("Elis Regina", "Elis (1972)", "Cais"))
        self.assertEqual((A.faixas("Elis Regina", "Elis", 1973), A.faixas("Elis Regina", "Elis", 1972)), ((4, True), (1, True)))
        A = acervo(*[("The Velvet Underground", "The Velvet Underground & Nico", f"t{i}") for i in range(4)], ("The Velvet Underground", "The Velvet Underground", "After Hours"))
        self.assertEqual(A.faixas("The Velvet Underground", "The Velvet Underground", 1969)[0], 1)
        A = acervo(("Jethro Tull", "Thick as a Brick", "Thick as a Brick (Pt. I)"), ("Jethro Tull", "Thick as a Brick", "Thick as a Brick (Pt. II)"))
        self.assertEqual(A.faixas("Jethro Tull", "Thick as a Brick", 1972)[0], 2)

    def test_sorteio_nao_repete_em_oito_semanas(self):
        l = {"id": "x", "n": 200, "fam": "br", "itens": [[i + 1, f"Artista {i}", f"Disco {i}", 1970, cu.NAO_OUVIDO, 0] for i in range(200)]}
        S = [{x[0] for x in cu.discos_da_semana([l], {"br": 1}, date(2026, 12, 21) + timedelta(7 * k))["itens"]} for k in range(24)]
        self.assertEqual({len(s) for s in S}, {5})
        self.assertFalse(any(S[i] & S[j] for i in range(24) for j in range(i + 1, min(24, i + 8))))

    def test_o_que_toca_na_semana_nao_mexe_no_sorteio(self):
        itens = [[i + 1, f"Artista {i}", f"Disco {i}", 1970] for i in range(60)]
        lista = {"id": "x", "nome": "X", "de": "Y", "ano": 2020, "sobre": "", "url": "", "fam": "geral", "itens": itens}
        base, agora = [(uts("2026-12-01 10:00"), "Camel", "Mirage", "Freefall")], datetime(2026, 12, 25, 15, tzinfo=c.FUSO)
        antes = c.calcular(base, MAPA, agora, [lista])["semana"]
        ouvi = [(uts("2026-12-22 10:00") + 200 * i, a, d, f"f{i}") for a, d, *_ in antes["itens"] for i in range(5)]
        self.assertEqual(c.calcular(base + ouvi, MAPA, agora, [lista])["semana"], antes)

    def test_nomes_equivalentes(self):
        self.assertEqual(cu.chave("U.K."), cu.chave("UK"))
        self.assertEqual(cu.chave("Jorge Ben Jor"), cu.chave("Jorge Ben"))
        self.assertEqual(cu.chave_disco("A Tabua De Esmeralda"), cu.chave_disco("A Tábua de Esmeralda"))
        self.assertEqual(cu.chave_disco("Paranoid (2009 Remastered Version)"), cu.chave_disco("Paranoid"))
        self.assertEqual(cu.chave_disco("Abbey Road - 2019 Remaster"), "abbeyroad")
        self.assertNotEqual(cu.chave_disco("Os Mutantes"), cu.chave_disco("Mutantes"))
        for lista, spotify, artista, ano, igual in [
            ("Tim Maia Racional, Vol. 1", "Racional (Vol 1)", "Tim Maia", 1975, True),
            ("Tim Maia Racional, Vol. 1", "Racional (Vol 2)", "Tim Maia", 1975, False),
            ("Tim Maia", "Tim Maia 1971", "Tim Maia", 1971, True),
            ("Tim Maia", "Tim Maia 1971", "Tim Maia", 1970, False),
            ("A Dança da Solidão", "Danca Da Solidao", "Paulinho da Viola", 1972, True),
            ("Muito - Dentro da Estrela Azulada", "Muito (Dentro da Estrela Azulada)", "Caetano Veloso", 1978, True),
            ("Untitled ", "Led Zeppelin IV (Deluxe Edition)", "Led Zeppelin", 1971, True),
            ("Os Mutantes", "Mutantes", "Os Mutantes", 1968, False)]:
            self.assertEqual(bool(cu.formas(lista, artista, ano) & cu.formas(spotify, artista)), igual, (lista, spotify))
        self.assertIn(cu.chave("Lô Borges"), cu.chaves_artista("Milton Nascimento and Lô Borges"))

    def test_cruzamento_e_semana(self):
        L = [(uts("2024-01-01 10:00") + 200 * i, a, al, f"f{i}") for i, (a, al) in enumerate(
            [("Lô Borges", "Clube da Esquina")] * 3 + [("Camel", "Mirage (Deluxe)")] + [("Caetano Veloso", "Caetano Veloso")] * 3)]
        ss = c.preparar(L, MAPA)
        lista = {"id": "x", "nome": "X", "de": "Y", "ano": 2020, "sobre": "", "url": "", "fam": "br", "itens": [
            [1, "Milton Nascimento and Lô Borges", "Clube da Esquina", 1972], [2, "Camel", "Mirage", 1974],
            [3, "Caetano Veloso", "Caetano Veloso", 1968], [4, "Caetano Veloso", "Caetano Veloso", 1969], [5, "Gong", "You", 1974]]}
        r = cu.cruzar([lista], cu.Acervo(ss))
        self.assertEqual([i[4] for i in r[0]["itens"]], [cu.OUVIDO, cu.COMECADO, cu.DUVIDA, cu.DUVIDA, cu.NAO_OUVIDO])
        s = cu.discos_da_semana(r, {"br": 1}, date(2026, 12, 21))
        self.assertEqual(s["itens"], [["Gong", "You", 1974, [["x", 5]], 0]])

    def test_banca_so_recomenda_quem_cita(self):
        base = {"f": "F", "l": "pt", "k": "texto", "q": "", "d": "2026-12-20T10:00+00:00", "tit": []}
        it = [{**base, "t": "Novo – Disco", "u": "https://a", "a": "Novo", "al": "Disco", "c": ["Camel", "Novo"]},
              {**base, "t": "Outro – Disco", "u": "https://b", "a": "Outro", "al": "Disco", "c": []},
              {**base, "t": "Camel – Mirage", "u": "https://c", "a": "Camel", "al": "Mirage", "c": ["Camel"], "tit": ["Camel"]}]
        b = cu.banca({"lido": "x", "itens": it}, {"Camel": 50}, datetime.fromisoformat("2026-12-22T10:00+00:00"))
        self.assertEqual([(x["a"], x["c"]) for x in b["discos"]], [("Novo", ["Camel"])])
        self.assertEqual([x["u"] for x in b["sobre"]], ["https://c"])

    def test_titulos_sem_emoji(self):
        self.assertEqual(cu.sem_figurinha("ACONTECEU em 4 de DEZEMBRO ⭐️ FRANK ZAPPA 🎸"), "ACONTECEU em 4 de DEZEMBRO – FRANK ZAPPA")
        self.assertEqual(cu.sem_figurinha("🎸🎸 Novidade! ❤️ Vem ver"), "Novidade! Vem ver")
        self.assertEqual(cu.sem_figurinha("Sigur Rós – ( ) & “Ágætis” nº 1, 12° disco… ♭"), "Sigur Rós – ( ) & “Ágætis” nº 1, 12° disco…")

    def test_cativos_entram_sem_citar_ninguem(self):
        base = {"l": "pt", "k": "video", "q": "", "c": [], "tit": [], "a": None, "al": None}
        v = lambda f, t, u, dia, **k: {**base, "f": f, "t": t, "u": u, "d": f"2026-12-{dia}T10:00+00:00", **k}
        it = [v("The Needle Drop", "Isobel - scarlet ALBUM REVIEW", "u1", 11, a="Isobel", al="scarlet"),
              v("The Needle Drop", "Top 50 Songs of 2026", "u2", 22),
              v("Régis Tadeu", "Slipknot - O Que Um Velho Crítico Acha", "u3", 17, tit=["Slipknot"], c=["Slipknot"]),
              v("Régis Tadeu", "Discos Raros #08 - Destruídos", "u4", 20),
              v("Régis Tadeu", "Fiuk - O Fracasso 01", "https://www.youtube.com/shorts/x", 18)]
        b = cu.banca({"lido": "x", "itens": it}, {"Slipknot": 40}, datetime.fromisoformat("2026-12-22T10:00+00:00"))
        self.assertEqual([(x["f"], x["a"], x["al"], x["n"]) for x in b["cativos"]],
                         [("Fantano", "Isobel", "scarlet", 0), ("Régis Tadeu", "Discos Raros #08", "Destruídos", None),
                          ("Régis Tadeu", "Slipknot", "O Que Um Velho Crítico Acha", 40)])
        self.assertEqual(b["sobre"], [])  # não aparece duas vezes


class Imprensa(unittest.TestCase):
    CIT = im.Citacoes(["Yes", "Genesis", "King Crimson", "The Clash", "Queen", "Nirvana", "X"])

    def test_nomes_ambiguos_so_em_enumeracao(self):
        f = self.CIT.no_texto
        self.assertEqual(f("Yes, it is a queen of a record. X marks the spot."), [])
        self.assertEqual(sorted(f("fans of Yes, Genesis and King Crimson")), ["Genesis", "King Crimson", "Yes"])
        self.assertEqual(f("A genesis of sorts", ["Genesis"]), ["Genesis"])
        self.assertEqual(f("os Nirvanas da vida"), [])

    def test_grafias_comuns_e_nomes_de_faixas(self):
        cit = im.Citacoes(["The Beatles", "Chico Science & Nação Zumbi", "Echo & the Bunnymen", "Misfits", "Love", "Joy Division"])
        self.assertEqual(sorted(cit.no_texto("Beatles, Echo & The Bunnymen e Chico Science e Nação Zumbi")), ["Chico Science & Nação Zumbi", "Echo & the Bunnymen", "The Beatles"])
        self.assertEqual(cit.no_texto(im.sem_faixas("A faixa “The Misfits / The Rebels” abre o disco")), [])
        self.assertEqual(cit.no_texto("cover de Joy Division) Love Will Tear Us Apart"), ["Joy Division"])

    def test_feed_vazio_e_falha_e_data_futura_nao_entra(self):
        agora = datetime.fromisoformat("2026-12-22T12:00+00:00")
        f = ("F", "pt", "texto", "u", None, None, False)
        with patch.object(im, "pegar", lambda u: b"<rss><channel></channel></rss>"):
            self.assertEqual(im.atualizar({}, [], agora, [f])[0]["falhas"], ["F (ValueError)"])
        xml = b"<rss><channel><item><title>Do futuro</title><link>https://x</link><pubDate>Mon, 21 Jun 2027 10:00:00 +0000</pubDate></item></channel></rss>"
        with patch.object(im, "pegar", lambda u: xml):
            self.assertEqual(im.atualizar({}, [], agora, [f])[0]["itens"], [])

    def test_titulo_em_maiusculas(self):
        self.assertEqual(sorted(self.CIT.no_titulo("HOJE na MÚSICA: THE CLASH, NIRVANA")), ["Nirvana", "The Clash"])

    def test_disco_do_titulo(self):
        g = im.disco_do_titulo
        self.assertEqual(g("Mindwork – Adrift [Things You Might Have Missed 2026]", ""), ("Mindwork", "Adrift"))
        self.assertEqual(g("Crítica | Harmony Index: “Lights On”", ""), ("Harmony Index", "Lights On"))
        self.assertEqual(g("Isobel - scarlet ALBUM REVIEW", "The Needle Drop"), ("Isobel", "scarlet"))
        self.assertEqual(g("Morphine, “Cocoon”", ""), ("Morphine", "Cocoon"))
        self.assertEqual(g("The Best Jazz of 2026", ""), (None, None))

    def test_atualizar(self):
        agora = datetime.fromisoformat("2026-12-22T12:00+00:00")
        xml = b"""<rss><channel>%s</channel></rss>""" % b"".join(
            b"<item><title>Novo \xe2\x80\x93 Disco %d</title><link>https://x/%d</link><pubDate>%s</pubDate><category>M\xc3\xbasica</category>"
            b"<description>lembra King Crimson &lt;b&gt;e&lt;/b&gt; Genesis</description></item>" % (i, i, d)
            for i, d in enumerate([b"Mon, 21 Dec 2026 10:00:00 +0000", b"Mon, 01 Jun 2026 10:00:00 +0000"]))
        def pegar(u):
            if u == "https://ruim":
                raise urllib.error.URLError("fora do ar")
            return xml
        feeds = [("Boa", "pt", "texto", "https://boa", "^música$", None, False), ("Ruim", "pt", "texto", "https://ruim", None, None, False)]
        with patch.object(im, "pegar", pegar):
            d, n = im.atualizar({}, ["King Crimson", "Genesis"], agora, feeds)
            self.assertEqual((n, d["falhas"], len(d["itens"])), (1, ["Ruim (URLError)"], 1))
            self.assertEqual((d["itens"][0]["a"], sorted(d["itens"][0]["c"])), ("Novo", ["Genesis", "King Crimson"]))
            self.assertNotIn("lembra", json.dumps(d))  # o texto da resenha não é guardado
            self.assertEqual(im.atualizar(d, ["King Crimson"], agora, feeds)[1], 0)  # sem repetir

    def test_so_o_corpo_do_texto(self):
        p = '<p>%s</p><div class="entry-content"><p>%s</p></div><div class="related"><p>%s</p></div>' % tuple(k * 100 for k in "abc")
        self.assertEqual(im.paragrafos(p), "b" * 100)


class Manutencao(unittest.TestCase):
    HOJE = date(2026, 12, 28)

    def mapa(self):
        return {"familias": MAPA["familias"], "generos": MAPA["generos"], "artistas": dict(MAPA["artistas"])}

    def test_pede_so_o_que_falta_e_espera_seis_meses(self):
        mapa, g = self.mapa(), next(iter(MAPA["generos"]))
        mapa["artistas"]["Com Gênero"] = {"g": g}
        L = [(uts(f"2026-12-01 {h}:00"), a, "Disco", f"F{h}") for h in range(10, 15) for a in ("Com Gênero", "Sem Gênero")]
        L += [(uts("2025-01-01 10:00"), "Uma Vez Só", "", "X")]
        ss, F = c.preparar(sorted(L), mapa), discos.Fichas([["Com Gênero", "Disco", 1999, "#1 #2 #3"]])
        artistas, ds = mn.faltam(ss, mapa, F, {}, self.HOJE)
        self.assertEqual([(a, k) for a, k, _ in artistas], [("Sem Gênero", 5)])
        self.assertEqual(ds, [("Sem Gênero", "Disco", 5, "ano e cores")])
        sem = {"artistas": {"Sem Gênero": "2026-12-21"}, "discos": {mn.chave_do_disco("Sem Gênero", "Disco"): "2026-12-21"}}
        self.assertEqual(mn.faltam(ss, mapa, F, sem, self.HOJE), ([], []))
        self.assertEqual(len(mn.faltam(ss, mapa, F, sem, date(2027, 6, 30))[1]), 1)

    def confere(self, r, artistas=("A", "B", "C", "D"), ds=(("Velho", "Um"), ("Velho", "Dois"))):
        """Erros de `r`, com "Velho" gravando desde 1970 e "Um" sabidamente de 1974."""
        f = discos.Fichas([["Velho", "Um", 1974, ""]], mapa={"Velho": 1970})
        return mn.conferir(r, MAPA, self.HOJE, [(a, 5, ["Faixa"]) for a in artistas], [(*d, 9, "") for d in ds], f)

    def test_recusa_resposta_malfeita(self):
        bom, cor = ["pr", "1970", "Brasil"], "#112233 #445566 #778899"
        um, dois = ["Velho", "Um", 1974, cor], ["Velho", "Dois", 1980, ""]
        todos = {"A": bom, "B": None, "C": bom, "D": None}
        self.assertEqual(self.confere({"artistas": todos, "discos": [um, dois]}), [])
        self.assertEqual(self.confere({"artistas": todos, "discos": [um], "discos_desconhecidos": [["Velho", "Dois"]]}), [])
        ruins = {"A": ["xx", "1970", "Brasil"], "B": ["pr", "1975", "Brasil"], "C": ["pr", "1970", "Marte"], "D": ["pr"]}
        self.assertEqual(len(self.confere({"artistas": ruins, "discos": [um, dois]})), 4)
        for d, erro in ((["Velho", "Dois", "1980", cor], "inválido"), (["Velho", "Dois", 2999, cor], "inválido"), (["Velho", "Dois", 1980, "azul"], "formato"),
                        (["Velho", "Dois", 1969, ""], "antes de o artista"), (["Velho", "Dois", 1980, "#111111 #111111 #111111"], "iguais")):
            e = self.confere({"artistas": todos, "discos": [um, d]})
            self.assertTrue(len(e) == 1 and erro in e[0], e)
        self.assertIn("já é conhecido, 1974", self.confere({"artistas": todos, "discos": [["Velho", "Um", 1975, cor], dois]})[0])

    def test_so_aceita_o_que_foi_perguntado(self):
        ds = [["Velho", "Um", 1974, ""], ["Velho", "Dois", 1980, ""]]
        e = self.confere({"artistas": {"A": ["pr", "1970", "Brasil"], "Beatles": ["pr", "1960", "Reino Unido"]}, "discos": [*ds, ds[0], ["Velho", "Três", 1980, ""]]}, ("A", "B"))
        self.assertEqual(sorted(x.split(": ")[1].split(" (")[0] for x in e), ["aparece duas vezes", "ficou sem resposta", "não está na lista de artistas pendentes", "não está na lista de discos pendentes"])
        self.assertEqual(len(self.confere({"artistas": {}, "discos": []})), 6)
        self.assertEqual(len(self.confere({"outra": 1})), 1)
        self.assertEqual(len(self.confere([])), 1)

    def test_ruido_precisa_parecer_ruido(self):
        e = self.confere({"artistas": {"Legião Urbana": ["no"], "Brown Noise Lab": ["no"]}}, ("Legião Urbana", "Brown Noise Lab"), ())
        self.assertEqual(len(e), 1)
        self.assertIn("Legião Urbana", e[0])

    def test_avisa_se_o_github_parou(self):
        t = lambda h: datetime.fromisoformat(f"2026-12-28T{h:02d}:00+00:00")
        r = lambda *cs: [(t(20 - 2 * i), x, "https://x") for i, x in enumerate(cs)]
        self.assertEqual(mn.saude_do_github(r("success", "failure", "failure"), t(21)), [])
        self.assertEqual(mn.saude_do_github(r("failure", "success"), t(21)), [])
        self.assertIn("falharam", mn.saude_do_github(r("failure", "failure", "success"), t(21))[0])
        self.assertIn("não roda nada", mn.saude_do_github([(t(1), "success", "")], t(21))[0])
        self.assertEqual(len(mn.saude_do_github([], t(21))), 1)

    def test_preenche_sem_trocar_o_que_existe(self):
        mapa, sem, g = self.mapa(), {}, next(iter(MAPA["generos"]))
        mapa["artistas"]["Velho"] = {"g": g, "decada": "1960", "pais": "Brasil"}
        ds = [["Velho", "Pronto", 1960, "#111111 #222222 #333333"], ["Velho", "Branco", 1961, ""]]
        r = {"artistas": {"Velho": [g, "1990", "Reino Unido"], "Novo": [g, "2010", "Brasil"], "Mistério": None},
             "discos": [["Velho", "Pronto", 1999, "#999999 #999999 #999999"], ["Velho", "Branco (Deluxe Edition)", 1961, "#aaaaaa #bbbbbb #cccccc"], ["Novo", "Sem Cor", 2012, ""]],
             "discos_desconhecidos": [["Novo", "Nem o Ano"]]}
        self.assertEqual(mn.preencher(r, mapa, ds, sem, self.HOJE), (1, 2))
        self.assertEqual(mapa["artistas"]["Velho"]["decada"], "1960")
        self.assertEqual(ds, [["Velho", "Pronto", 1960, "#111111 #222222 #333333"], ["Velho", "Branco", 1961, "#aaaaaa #bbbbbb #cccccc"], ["Novo", "Sem Cor", 2012, ""]])
        self.assertEqual((list(sem["artistas"]), len(sem["discos"])), (["Mistério"], 2))

    def test_avisa_quando_algo_para(self):
        ok = {"lido": "2026-12-27T21:00+00:00", "falhas": [], "itens": [{"f": f[0]} for f in im.FEEDS]}
        self.assertIn("faltado faixas", mn.saude(date(2026, 12, 27), "27/12/2026", ok, self.HOJE, "2026-12-25")[0])
        self.assertEqual(mn.saude(date(2026, 12, 27), "27/12/2026", ok, self.HOJE, "2026-12-01"), [])
        self.assertIn("sem nenhum texto há 60 dias: The Quietus.", mn.saude(date(2026, 12, 27), "27/12/2026", {**ok, "itens": [i for i in ok["itens"] if i["f"] != "The Quietus"]}, self.HOJE)[0])
        self.assertEqual(mn.saude(date(2026, 12, 27), "27/12/2026", ok, self.HOJE), [])
        self.assertIn("não roda desde 20/12/2026", mn.saude(date(2026, 12, 20), "20/12/2026", ok, self.HOJE)[0])
        self.assertIn("nenhuma faixa chega", mn.saude(date(2026, 12, 20), "28/12/2026", ok, self.HOJE)[0])
        self.assertEqual(len(mn.saude(date(2026, 12, 27), "28/12/2026", {"lido": "2026-12-20T00:00+00:00", "falhas": ["Revista"]}, self.HOJE)), 2)


class Trava(unittest.TestCase):
    def test_so_passa_o_necessario(self):
        b = lambda c: trava.pode("Bash", {"command": c})
        for c_ in ("python3 scripts/manutencao.py", "python3 scripts/manutencao.py enviar", "cd /home/user/meus-scrobbles && python3 scripts/manutencao.py enviar 2>&1"):
            self.assertTrue(b(c_), c_)
        for c_ in ("git push origin main", "python3 scripts/manutencao.py; git push", "python3 scripts/manutencao.py enviar && rm -rf site", "python3 scripts/manutencao.py preencher x",
                   "cd /home/user/meus-scrobbles && sed -i s/a/b/ site/telas.js", "python3 scripts/manutencao.py $(git push)", "python3 scripts/manutencao.py\ngit push", "curl https://x", ""):
            self.assertFalse(b(c_), c_)
        self.assertFalse(trava.pode("Bash", {"command": "python3 scripts/manutencao.py", "_host": "pc"}))
        self.assertTrue(trava.pode("Write", {"file_path": "/tmp/respostas.json"}))
        for f in ("site/telas.js", "dados/generos.json", ".claude/trava.py", ".claude/settings.json"):
            self.assertFalse(trava.pode("Write", {"file_path": str(RAIZ / f)}) or trava.pode("Edit", {"file_path": str(RAIZ / f)}), f)
        self.assertFalse(trava.pode("Write", {"file_path": "/tmp/../etc/respostas.json"}))
        self.assertFalse(trava.pode("Read", {"file_path": str(RAIZ / "dados" / "spotify-token.enc")}))
        self.assertTrue(trava.pode("Read", {"file_path": str(RAIZ / "scripts" / "manutencao.py")}))
        for f in ("Agent", "WebFetch", "Skill", "NotebookEdit", "mcp__claude-code-remote__create_trigger", "mcp__Gmail__send_message", "AskUserQuestion", "FerramentaNova"):
            self.assertFalse(trava.pode(f, {}), f)

    def test_so_trava_a_rotina(self):
        u = lambda texto: json.dumps({"type": "user", "message": {"content": texto}})
        ia = json.dumps({"type": "assistant", "message": {"content": []}})
        with TemporaryDirectory() as d:
            f = Path(d) / "t.jsonl"
            for linhas, esperado in (([u("MODO TRAVADO. Faça a manutenção.")], True), ([u([{"type": "text", "text": "MODO TRAVADO"}]), ia], True),
                                     (["lixo", u("oi"), ia, u("o que é MODO TRAVADO?")], False), ([], False)):
                f.write_text("\n".join(linhas), encoding="utf-8")
                self.assertEqual(trava.travada(f), esperado)


class Vigia(unittest.TestCase):
    G = {"familias": {"prog": "P"}, "generos": {"pr": {"nome": "R", "familia": "prog"}}, "artistas": {"A": {"g": "pr"}}}
    D = [["A", "Um", 1970, "#1 #2 #3"], ["A", "Dois", 1971, ""]]

    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.d = Path(self.tmp.name)
        vigia.git("init", "-q", onde=self.d)
        for k, v in (("user.name", "x"), ("user.email", "x@x"), ("commit.gpgsign", "false")):
            vigia.git("config", k, v, onde=self.d)
        self.envia("começo", {"scripts/vigia.py": "", vigia.GENEROS: self.G, vigia.DISCOS: self.D, vigia.HISTORICO: "uts\n1,a\n2,b\n"})

    def envia(self, titulo, arquivos):
        for f, x in arquivos.items():
            (self.d / f).parent.mkdir(parents=True, exist_ok=True)
            (self.d / f).write_text(x if isinstance(x, str) else json.dumps(x), encoding="utf-8")
        vigia.git("add", "-A", onde=self.d)
        vigia.git("commit", "-q", "-m", titulo, onde=self.d)

    def erros(self):
        return [e for _, _, es in vigia.ruins(self.d) for e in es]

    def test_rotina_que_so_completa_passa(self):
        self.envia("Rotina semanal: 1 artistas e 2 discos", {vigia.GENEROS: {**self.G, "artistas": {"A": {"g": "pr"}, "B": {"g": "pr"}}},
                   vigia.DISCOS: [self.D[0], ["A", "Dois", 1971, "#4 #5 #6"], ["B", "Três", 1999, ""]], vigia.SEM: {}})
        self.envia("Mudança pedida por mim", {vigia.GENEROS: {**self.G, "artistas": {}}, "site/telas.js": "x"})
        self.assertEqual(self.erros(), [])

    def test_rotina_que_troca_e_acusada_ate_ser_desfeita(self):
        self.envia("Rotina semanal: 1 artistas", {vigia.GENEROS: {**self.G, "artistas": {"A": {"g": "xx"}}}, vigia.DISCOS: [["A", "Um", 1999, "#1 #2 #3"]], "site/telas.js": "x"})
        self.assertEqual(self.erros(), ["mexeu em site/telas.js", "trocou os dados de A", "trocou os dados de A - Um", "trocou os dados de A - Dois"])
        vigia.git("revert", "--no-edit", "HEAD", onde=self.d)
        self.assertEqual(self.erros(), [])

    def test_historico_so_cresce(self):
        self.envia("Importação", {vigia.HISTORICO: "uts\n1,a\n2,b\n3,c\n"})
        self.assertEqual(self.erros(), [])
        self.envia("Importação", {vigia.HISTORICO: "uts\n1,a\n3,C\n"})
        self.assertEqual(self.erros(), ["apagou ou alterou 2 linhas do histórico"])
        vigia.git("revert", "--no-edit", "HEAD", onde=self.d)
        self.envia("Troca do histórico pelo arquivo novo", {vigia.HISTORICO: "uts\n9,z\n"})
        self.assertEqual(self.erros(), [])


class DadosReais(unittest.TestCase):
    """Usa os 926 dias reais guardados na página de novembro."""
    @classmethod
    def setUpClass(cls):
        cls.ref = json.loads((RAIZ / "testes" / "novembro-2026.json").read_text(encoding="utf-8"))

    def test_sequencia_e_silencio(self):
        seq, buraco = c.sequencias([date.fromisoformat(d) for d, _ in self.ref["daily"]])
        self.assertEqual((seq, buraco), (self.ref["rec"]["streak"], self.ref["rec"]["gap"]))

    def test_totais_diarios(self):
        from statistics import mean, median
        v = [n for _, n in self.ref["daily"]]
        self.assertEqual((sum(v), len(v), round(mean(v), 1), median(v)), (17704, 926, 19.1, 12.0))

    def test_mapa_de_generos(self):
        m = json.loads((RAIZ / "dados" / "generos.json").read_text(encoding="utf-8"))
        self.assertTrue(all(v["g"] in m["generos"] for v in m["artistas"].values()))
        self.assertTrue(all(v["familia"] in m["familias"] for v in m["generos"].values()))


if __name__ == "__main__":
    unittest.main()
