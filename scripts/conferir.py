"""Refaz as contas até 12/11/2026 e compara com a página feita do CSV naquele dia.

Gêneros ficam de fora: a página antiga não guardou a classificação completa.
"""
import json
import re
import sys
from datetime import datetime

import calcular as modulo
from calcular import FUSO, calcular
from comum import GENEROS, RAIZ, ler_scrobbles

ref = json.loads((RAIZ / "testes" / "novembro-2026.json").read_text(encoding="utf-8"))
mapa = json.loads(GENEROS.read_text(encoding="utf-8"))


def main():
    fim = datetime.strptime(ref["meta"]["last"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=FUSO).timestamp() + 59
    # O arquivo de novembro trazia as horas sem os segundos.
    linhas = [(u - u % 60, a, al, t) for u, a, al, t in ler_scrobbles() if u <= fim]
    if not linhas:
        sys.exit("Não há scrobbles até novembro de 2026 para conferir.")
    # Em novembro só estes nove artistas contavam como ruído; a regra atual pega outros 27 scrobbles.
    nove = ("Medicina Relaxante", "Brown Noise Focus", "Clara Marrom", "Luís Marrom", "Cheston Brown",
            "Nolan Brownwood", "Rustin Brown", "Focus Noise Sounds", "Brown Noise Ocean Sounds")
    mapa["artistas"] = {a: v for a, v in mapa["artistas"].items() if v["g"] != "no"}
    modulo.RUIDO = re.compile("^(" + "|".join(nove) + ") \\|")
    modulo.CHUVA = re.compile("(?!)")  # regra que veio depois; as de arrumar.py também ficam de fora
    D = calcular(linhas, mapa)
    ma, mr, ra, rr = D["math"], ref["math"], D["rec"], ref["rec"]
    itens = [("Scrobbles", D["meta"]["n"], ref["meta"]["n"])]
    itens += [(n, D["meta"][k], ref["meta"][k]) for n, k in (
        ("Artistas", "artists"), ("Álbuns", "albums"), ("Faixas", "tracks"), ("Dias com música", "activeDays"),
        ("Scrobbles de ruído", "noise"))]
    itens += [("Faixas com Remaster", sum("remaster" in t.lower() for *_, t in linhas), ref["meta"]["remaster"])]
    itens += [(f"Artista nº 1 de {y}", D["years"][y]["artists"][0], ref["years"][y]["artists"][0])
              for y in ("2023", "2024", "2025", "2026")]
    itens += [("Cinco primeiros artistas", D["years"]["all"]["artists"][:5], ref["years"]["all"]["artists"][:5]),
              ("Maior sequência", ra["streak"], rr["streak"]), ("Maior silêncio", ra["gap"], rr["gap"]),
              ("Sessões", ra["sessions"], rr["sessions"]), ("Scrobbles de madrugada", ra["night"], rr["night"]),
              ("Gini", round(ma["gini"], 2), mr["gini"]), ("Expoente de Zipf", ma["slope"], mr["slope"]),
              ("Índice h", ma["h"], mr["h"]), ("Artistas efetivos", ma["effN"], mr["effN"]),
              ("Álbuns ouvidos inteiros", [D["fullAlb"][k] for k in ("total", "distinct")],
               [ref["fullAlb"][k] for k in ("total", "distinct")])]
    ruins = 0
    print("| Medida | Agora | Novembro | |\n|---|---|---|---|")
    for nome, a, b in itens:
        ok = a == b
        ruins += not ok
        print(f"| {nome} | {a} | {b} | {'igual' if ok else 'DIFERENTE'} |")
    print(f"\n{'Tudo confere.' if not ruins else f'{ruins} medidas diferentes: investigar antes de seguir.'}")


if __name__ == "__main__":
    main()
