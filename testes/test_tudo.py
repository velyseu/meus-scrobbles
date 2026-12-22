import io
import json
import sys
import unittest
import urllib.error
from datetime import date, datetime
from pathlib import Path
from tempfile import TemporaryDirectory

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "scripts"))
import calcular as c
import comum
import importar as im

MAPA = {"familias": {"prog": "Progressivo", "mpb": "MPB", "other": "Outros"},
        "generos": {"pr": {"nome": "Rock progressivo", "familia": "prog"}, "sa": {"nome": "Samba", "familia": "mpb"},
                    "no": {"nome": "Ruído", "familia": "other"}},
        "artistas": {"Camel": {"g": "pr", "decada": "1970", "pais": "Reino Unido"}, "Cartola": {"g": "sa"}},
        "indicacoes": {"pr": [["Gong", "You", "x", "Camel"], ["Camel", "Mirage", "x", "Camel"]]}}


def uts(s):
    return int(datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=c.FUSO).timestamp())


class ApiFalsa:
    """Imita user.getRecentTracks: do mais novo ao mais antigo, com páginas."""
    def __init__(self, linhas):
        self.linhas, self.pedidos = sorted(linhas, reverse=True), []

    def __call__(self, p):
        self.pedidos.append(p)
        v = [x for x in self.linhas if p.get("from", -1) < x[0] < p["to"]]
        k, n = p["limit"], len(v)
        pag = v[(p["page"] - 1) * k:p["page"] * k]
        fx = [{"artist": {"#text": a}, "album": {"#text": al}, "name": t, "date": {"uts": str(u)}} for u, a, al, t in pag]
        fx.insert(0, {"artist": {"#text": "Agora"}, "album": {"#text": ""}, "name": "Tocando", "@attr": {"nowplaying": "true"}})
        return {"recenttracks": {"track": fx, "@attr": {"totalPages": str(-(-n // k)), "total": str(n)}}}


class Importar(unittest.TestCase):
    L = [(1_700_000_000 + 200 * i, f"A{i % 7}", "Disco, vol. \"1\"", f"Faixa {i}") for i in range(450)]

    def buscar(self, api, desde=0, ate=2_000_000_000):
        return im.buscar("u", "k", desde, ate, pedir=api, dormir=lambda s: None)

    def test_paginas(self):
        api = ApiFalsa(self.L)
        self.assertEqual(sorted(self.buscar(api)), self.L)
        self.assertEqual(len(api.pedidos), 3)
        self.assertNotIn("from", api.pedidos[0])

    def test_limites_do_intervalo_entram(self):
        r = self.buscar(ApiFalsa(self.L), self.L[100][0], self.L[110][0])
        self.assertEqual(sorted(r), self.L[100:111])

    def test_uma_faixa_sem_lista(self):
        t = {"artist": {"#text": "A"}, "album": {"#text": ""}, "name": "T", "date": {"uts": "10"}}
        r = self.buscar(lambda p: {"recenttracks": {"track": t, "@attr": {"totalPages": "1", "total": "1"}}})
        self.assertEqual(r, [(10, "A", "", "T")])

    def test_resposta_incompleta_e_recusada(self):
        with self.assertRaises(im.ErroLastfm):
            self.buscar(lambda p: {"recenttracks": {"track": [], "@attr": {"totalPages": "1", "total": "50"}}})

    def test_juntar_repetido_nao_duplica_e_preserva_gemeos(self):
        gem = self.L + [self.L[-1]]  # dois scrobbles idênticos no mesmo segundo são legítimos
        self.assertEqual(im.juntar(gem, gem[400:], self.L[400][0]), sorted(gem))

    def test_juntar_traz_atrasado_e_correcao(self):
        corrigido = [(u, "Nome certo", al, t) for u, _, al, t in self.L[400:]] + [(self.L[420][0] + 5, "X", "", "Y")]
        r = im.juntar(self.L, corrigido, self.L[400][0])
        self.assertEqual((len(r), r[:400]), (451, self.L[:400]))

    def test_api_vazia_nao_apaga(self):
        with self.assertRaises(im.ErroLastfm):
            im.juntar(self.L, [], self.L[400][0])

    def test_tenta_de_novo_e_nao_mostra_a_chave(self):
        chamadas = []

        def abrir(req, timeout):
            chamadas.append(1)
            if len(chamadas) == 1:
                raise urllib.error.HTTPError(req.full_url, 503, "x", {}, io.BytesIO(b"fora"))
            if len(chamadas) == 2:
                return io.BytesIO(b'{"error":29,"message":"limite"}')
            return io.BytesIO(b'{"ok":1}')
        self.assertEqual(im.pedir({"api_key": "SEGREDO"}, abrir, lambda s: None), {"ok": 1})

        def recusa(req, timeout):
            raise urllib.error.HTTPError(req.full_url, 403, "x", {}, io.BytesIO(b'{"error":10,"message":"Invalid API key"}'))
        with self.assertRaises(im.ErroLastfm) as e:
            im.pedir({"api_key": "SEGREDO"}, recusa, lambda s: None)
        self.assertIn("Invalid API key", str(e.exception))
        self.assertNotIn("SEGREDO", str(e.exception))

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
        self.assertEqual(self.D["rec"]["sessions"], 4)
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
