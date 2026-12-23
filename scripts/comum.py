"""Caminhos e leitura/gravação usados pelos outros scripts."""
import csv
import os
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SCROBBLES = RAIZ / "dados" / "scrobbles.csv"
GENEROS = RAIZ / "dados" / "generos.json"
FONTES = RAIZ / "dados" / "fontes.json"
DISCOS = RAIZ / "dados" / "discos.json"
LISTAS = RAIZ / "dados" / "listas.json"
IMPRENSA = RAIZ / "dados" / "imprensa.json"
SAIDA = RAIZ / "site" / "dados.json"
DIARIO = RAIZ / "site" / "diario.json"
CAMPOS = ["uts", "artista", "album", "faixa"]


def ler_scrobbles(caminho=SCROBBLES):
    """Lista de (uts, artista, album, faixa), em ordem cronológica."""
    if not Path(caminho).exists():
        return []
    with open(caminho, encoding="utf-8", newline="") as f:
        linhas = [(int(r["uts"]), r["artista"], r["album"], r["faixa"]) for r in csv.DictReader(f)]
    return sorted(linhas)


def gravar_texto(caminho, texto):
    """Grava num arquivo temporário e troca no fim: nunca deixa arquivo pela metade."""
    caminho = Path(caminho)
    caminho.parent.mkdir(parents=True, exist_ok=True)
    tmp = caminho.with_suffix(caminho.suffix + ".tmp")
    tmp.write_text(texto, encoding="utf-8", newline="")
    os.replace(tmp, caminho)


def gravar_scrobbles(linhas, caminho=SCROBBLES):
    import io
    s = io.StringIO()
    w = csv.writer(s, lineterminator="\n")
    w.writerow(CAMPOS)
    w.writerows(sorted(linhas))
    gravar_texto(caminho, s.getvalue())
