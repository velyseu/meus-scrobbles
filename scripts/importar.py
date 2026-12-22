"""Traz do Last.fm os scrobbles que ainda não estão em dados/scrobbles.csv.

Uso:
    LASTFM_API_KEY=... LASTFM_USER=... python scripts/importar.py [--completo]

Sem opções, rebusca os últimos 14 dias guardados e tudo o que veio depois. A folga
existe porque o Last.fm aceita scrobbles atrasados (celular offline, por exemplo).
O trecho rebuscado substitui o trecho local, então correções feitas no site do
Last.fm também chegam aqui. Com --completo, rebusca o histórico inteiro.
"""
import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from comum import gravar_scrobbles, ler_scrobbles

API = "https://ws.audioscrobbler.com/2.0/"
POR_PAGINA = 200
FOLGA = 14 * 86400
TENTATIVAS = 6
# Erros do Last.fm que costumam passar sozinhos: 8 falha geral, 11 fora do ar,
# 16 indisponível no momento, 29 limite de uso.
PASSAGEIROS = {8, 11, 16, 29}


class ErroLastfm(Exception):
    pass


def pedir(params, abrir=urllib.request.urlopen, dormir=time.sleep):
    """Uma chamada à API, com novas tentativas. As mensagens nunca incluem a chave."""
    url = API + "?" + urllib.parse.urlencode({**params, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": "meus-scrobbles/1.0"})
    motivo = ""
    for n in range(TENTATIVAS):
        if n:
            dormir(min(60, 2 ** n))
        try:
            with abrir(req, timeout=30) as r:
                d = json.load(r)
        except urllib.error.HTTPError as e:
            try:
                d = json.load(e)
            except ValueError:
                d = {}
            if "error" not in d:
                motivo = f"HTTP {e.code}"
                if e.code == 429 or e.code >= 500:
                    continue
                raise ErroLastfm(motivo) from None
        except (OSError, ValueError) as e:
            motivo = type(e).__name__
            continue
        if "error" in d:
            motivo = f"erro {d['error']} do Last.fm: {d.get('message', '')}"
            if d["error"] in PASSAGEIROS:
                continue
            raise ErroLastfm(motivo)
        return d
    raise ErroLastfm(f"desisti depois de {TENTATIVAS} tentativas ({motivo})")


def buscar(usuario, chave, desde, ate, pedir=pedir, dormir=time.sleep):
    """Todos os scrobbles com desde <= uts <= ate."""
    linhas, pagina, paginas, total = [], 1, 1, 0
    while pagina <= paginas:
        p = {"method": "user.getrecenttracks", "user": usuario, "api_key": chave,
             "limit": POR_PAGINA, "page": pagina, "to": ate + 1}
        if desde > 0:
            p["from"] = desde - 1
        r = pedir(p)["recenttracks"]
        if pagina == 1:
            paginas, total = int(r["@attr"]["totalPages"]), int(r["@attr"]["total"])
        faixas = r.get("track", [])
        if isinstance(faixas, dict):  # com uma faixa só, a API não manda lista
            faixas = [faixas]
        for t in faixas:
            if t.get("@attr", {}).get("nowplaying") == "true" or "date" not in t:
                continue
            a = t["artist"]
            linhas.append((int(t["date"]["uts"]), a.get("#text") or a.get("name", ""),
                           t.get("album", {}).get("#text", ""), t["name"]))
        if paginas > 5 and (pagina % 10 == 0 or pagina == paginas):
            print(f"  página {pagina} de {paginas}", flush=True)
        pagina += 1
        dormir(0.25)
    if len(linhas) < total * 0.99:
        raise ErroLastfm(f"vieram {len(linhas)} scrobbles, mas a API anunciou {total}")
    return [x for x in linhas if desde <= x[0] <= ate]


def juntar(locais, novos, desde):
    """Troca o trecho local a partir de `desde` pelo que veio da API."""
    antes = [x for x in locais if x[0] < desde]
    trecho = len(locais) - len(antes)
    # Uma resposta bem menor que o já guardado indica falha do serviço, não limpeza.
    if trecho >= 10 and len(novos) < trecho * 0.5:
        raise ErroLastfm(f"havia {trecho} scrobbles no período e vieram só {len(novos)}; nada foi alterado")
    return sorted(antes + novos)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--completo", action="store_true", help="rebusca o histórico inteiro")
    op = ap.parse_args()
    chave, usuario = os.environ.get("LASTFM_API_KEY", "").strip(), os.environ.get("LASTFM_USER", "").strip()
    if not chave or not usuario:
        sys.exit("Faltam LASTFM_API_KEY ou LASTFM_USER.")
    locais = ler_scrobbles()
    desde = 0 if op.completo or not locais else max(0, locais[-1][0] - FOLGA)
    try:
        novos = buscar(usuario, chave, desde, int(time.time()))
        todos = juntar(locais, novos, desde)
    except ErroLastfm as e:
        sys.exit(f"Importação cancelada: {e}")
    if not todos:
        sys.exit("O Last.fm não devolveu nenhum scrobble. Confira o nome de usuário.")
    gravar_scrobbles(todos)
    print(f"{len(todos)} scrobbles guardados ({len(todos) - len(locais):+d}).")


if __name__ == "__main__":
    main()
