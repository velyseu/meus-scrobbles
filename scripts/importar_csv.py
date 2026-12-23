"""Carrega o histórico exportado do Last.fm (colunas uts, artist, album, track).

Uso: python scripts/importar_csv.py arquivo.csv

O CSV vale até o último scrobble dele; do Spotify fica só o que veio depois. O ponto
de troca vai para dados/fontes.json, e scripts/spotify.py o respeita.
"""
import csv
import json
import sys

from comum import FONTES, gravar_scrobbles, gravar_texto, ler_scrobbles


def main(caminho):
    with open(caminho, encoding="utf-8-sig", newline="") as f:
        base = [(int(r["uts"]), r["artist"], r["album"], r["track"]) for r in csv.DictReader(f)]
    base = [x for x in base if x[0] > 86400]  # datas zeradas são scrobbles sem horário
    fim = max(base)[0]
    tenho = ler_scrobbles()
    depois = [x for x in tenho if x[0] > fim + 600]
    if len(base) + len(depois) < len(tenho) and "menor" not in sys.argv:
        sys.exit(f"O histórico cairia de {len(tenho)} para {len(base) + len(depois)} scrobbles: o CSV parece incompleto. Nada foi gravado. "
                 "Se é isso mesmo, repita com a palavra menor no fim.")
    gravar_scrobbles(base + depois)
    gravar_texto(FONTES, json.dumps({"lastfm_ate": fim}) + "\n")
    print(f"{len(base)} scrobbles do CSV e {len(depois)} do Spotify depois dele.")
    print('Ao enviar, ponha "Troca do histórico" na mensagem do commit: sem isso, scripts/vigia.py desfaz a troca.')


if __name__ == "__main__":
    main(sys.argv[1])
