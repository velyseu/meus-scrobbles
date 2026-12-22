"""Refaz as contas até 12/11/2026 e compara com a página feita do CSV naquele dia.

Gêneros ficam de fora: a página antiga não guardou a classificação completa.
"""
import json
import sys
from datetime import datetime

from calcular import FUSO, calcular
from comum import GENEROS, RAIZ, ler_scrobbles

ref = json.loads((RAIZ / "testes" / "novembro-2026.json").read_text(encoding="utf-8"))
mapa = json.loads(GENEROS.read_text(encoding="utf-8"))


def main():
    fim = datetime.strptime(ref["meta"]["last"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=FUSO).timestamp() + 59
    linhas = [x for x in ler_scrobbles() if x[0] <= fim]
    if not linhas:
        sys.exit("Não há scrobbles até novembro de 2026 para conferir.")
    D = calcular(linhas, mapa)
    ma, mr, ra, rr = D["math"], ref["math"], D["rec"], ref["rec"]
    itens = [("Scrobbles", D["meta"]["n"], ref["meta"]["n"], True)]
    itens += [(n, D["meta"][k], ref["meta"][k], True) for n, k in (
        ("Artistas", "artists"), ("Álbuns", "albums"), ("Faixas", "tracks"), ("Dias com música", "activeDays"),
        ("Scrobbles de ruído", "noise"), ("Faixas com Remaster", "remaster"))]
    itens += [(f"Artista nº 1 de {y}", D["years"][y]["artists"][0], ref["years"][y]["artists"][0], True)
              for y in ("2023", "2024", "2025", "2026")]
    itens += [("Cinco primeiros artistas", D["years"]["all"]["artists"][:5], ref["years"]["all"]["artists"][:5], True),
              ("Maior sequência", ra["streak"], rr["streak"], True), ("Maior silêncio", ra["gap"], rr["gap"], True),
              ("Sessões", ra["sessions"], rr["sessions"], True), ("Scrobbles de madrugada", ra["night"], rr["night"], True),
              ("Gini", round(ma["gini"], 2), mr["gini"], True), ("Expoente de Zipf", ma["slope"], mr["slope"], True),
              ("Índice h", ma["h"], mr["h"], True), ("Artistas efetivos", ma["effN"], mr["effN"], True),
              # O critério antigo não ficou registrado; o atual é uma reconstrução.
              ("Álbuns ouvidos inteiros", D["fullAlb"]["total"], ref["fullAlb"]["total"], False)]
    ruins = 0
    print("| Medida | Agora | Novembro | |\n|---|---|---|---|")
    for nome, a, b, conta in itens:
        ok = a == b
        ruins += conta and not ok
        print(f"| {nome} | {a} | {b} | {'igual' if ok else 'DIFERENTE' if conta else 'critério aproximado'} |")
    print(f"\n{'Tudo confere.' if not ruins else f'{ruins} medidas diferentes: investigar antes de seguir.'}")


if __name__ == "__main__":
    main()
