import io
import json
import os
import sys
import unittest
import urllib.error
from datetime import date, datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
import calcular as c
import comum
import spotify as sp

MAPA = {"familias": {"prog": "Progressivo", "mpb": "MPB", "other": "Outros"},
        "generos": {"pr": {"nome": "Rock progressivo", "familia": "prog"}, "sa": {"nome": "Samba", "familia": "mpb"},
                    "no": {"nome": "Ruído", "familia": "other"}},
        "artistas": {"Camel": {"g": "pr", "decada": "1970", "pais": "Reino Unido"}, "Cartola": {"g": "sa"}},
        "indicacoes": {"pr": [["Gong", "You", "x", "Camel"], ["Camel", "Mirage", "x", "Camel"]]}}


def uts(s):
    return int(datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=c.FUSO).timestamp())


def tocada(quando, artista, faixa, album="Disco"):
    return {"played_at": quando, "track": {"name": faixa, "artists": [{"name": artista}, {"name": "Convidado"}], "album": {"name": album}}}


class Spotify(unittest.TestCase):
    def test_converter(self):
        r = sp.converter({"items": [tocada("2026-12-22T10:00:01.987Z", "B", "2"), tocada("2026-12-22T09:00:00Z", "A", "1"),
                                    {"played_at": "2026-12-22T08:00:00Z", "track": None}]})
        self.assertEqual(r, [(1797930000, "A", "Disco", "1"), (1797933601, "B", "Disco", "2")])

    def test_corte_e_inicio_da_faixa(self):
        a, b = tocada("2026-12-22T09:00:00Z", "A", "1"), tocada("2026-12-22T10:00:00Z", "B", "2")
        b["track"]["duration_ms"] = 180_400
        self.assertEqual(sp.converter({"items": [a, b]}, 1797930000), [(1797933600 - 180, "B", "Disco", "2")])

    def test_juntar(self):
        L = [(i, "A", "", f"f{i}") for i in range(50)]
        self.assertEqual(sp.juntar(L, L[10:]), (L, 0, False))
        atrasada = (5, "B", "", "offline")
        self.assertEqual(sp.juntar(L, [atrasada])[:2], (sorted(L + [atrasada]), 1))
        novas = [(100 + i, "A", "", "x") for i in range(50)]
        self.assertTrue(sp.juntar(L, novas)[2])
        self.assertFalse(sp.juntar([], novas)[2])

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
        self.assertEqual((m["n"], m["noise"], m["activeDays"], m["remaster"]), (6, 1, 5, 1))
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

    def test_indicacao_some_quando_ja_foi_ouvida(self):
        g = next(g for g in self.D["genres"] if g["k"] == "pr")
        self.assertEqual([r[0] for r in g["recs"]], ["Gong"])

    def test_indicacao_adotada_ignora_pontuacao(self):
        m = {**MAPA, "indicacoes": {"pr": [["U.K.", "UK", "x", "Camel"], ["Gong", "You", "x", "Camel"]]}}
        D = c.calcular(self.L + [(uts("2025-02-02 10:00"), "UK", "UK", "Alaska")], m)
        self.assertEqual(D["adotadas"], [["UK", 1, "2025-02-02"]])
        self.assertEqual([r[0] for g in D["genres"] for r in g["recs"]], ["Gong"])

    def test_ultimos_30_dias_e_semanas(self):
        from datetime import timezone
        D = c.calcular(self.L, MAPA, datetime(2025, 2, 2, 1, tzinfo=timezone.utc))  # 1/2 às 22h em Brasília
        self.assertEqual((D["ult30"]["desde"], D["ult30"]["n"], D["ult30"]["novos"]), ("2025-01-03", 1, [["Nova", 1]]))
        self.assertEqual(D["semanas"][0], ["2024-01-01", 4, "prog", "Camel", 2])
        self.assertEqual(sum(s[1] for s in D["semanas"]), 5)
        self.assertEqual(D["semana"]["desde"], "2025-01-27")
        self.assertEqual([r[0] for r in D["semana"]["itens"]], ["Gong"])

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

    def test_um_scrobble_so(self):
        json.dumps(c.calcular(self.L[:1], MAPA))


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
