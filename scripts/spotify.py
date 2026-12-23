"""Guarda em dados/scrobbles.csv o que foi ouvido no Spotify.

Uso:
    python scripts/spotify.py testar      (confere o par Client ID e Client Secret)
    python scripts/spotify.py autorizar   (uma vez; lê SPOTIFY_RETORNO)
    python scripts/spotify.py importar

O Spotify só informa as últimas 50 faixas, por isso a importação roda a cada hora. A autorização fica em dados/spotify-token.enc, cifrada com o Client Secret,
que existe apenas nos segredos do GitHub.
"""
import base64
import http.client
import json
import os
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime
from zoneinfo import ZoneInfo

from comum import FONTES, RAIZ, gravar_scrobbles, gravar_texto, ler_scrobbles

TOKEN = RAIZ / "dados" / "spotify-token.enc"
RETORNO = "http://127.0.0.1:8888/callback"
CONTAS = "https://accounts.spotify.com/api/token"
RECENTES = "https://api.spotify.com/v1/me/player/recently-played?limit=50"
TENTATIVAS = 5


class ErroSpotify(Exception):
    pass


def pedir(req, abrir=urllib.request.urlopen, dormir=time.sleep):
    """Uma chamada, com novas tentativas. As mensagens não incluem tokens nem segredos."""
    motivo = ""
    for n in range(TENTATIVAS):
        if n:
            dormir(2 ** n)
        try:
            with abrir(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            try:
                d = json.load(e)
                det = d.get("error_description") or d.get("error")
                det = det.get("message") if isinstance(det, dict) else det
            except (ValueError, AttributeError):
                det = None
            motivo = f"HTTP {e.code}" + (f", {det}" if det else "")
            if e.code != 429 and e.code < 500:
                raise ErroSpotify(motivo) from None
        except (OSError, ValueError, http.client.HTTPException) as e:
            motivo = type(e).__name__
    raise ErroSpotify(f"desisti depois de {TENTATIVAS} tentativas ({motivo})")


def cifra(dados, abrir_=False):
    """AES-256 pelo openssl, com a senha lida do ambiente (nunca na linha de comando)."""
    r = subprocess.run(["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-a",
                        "-pass", "env:SPOTIFY_CLIENT_SECRET", "-d" if abrir_ else "-salt"],
                       input=dados.encode(), capture_output=True)
    if r.returncode:
        raise ErroSpotify("não consegui abrir a autorização guardada; o Client Secret mudou? Autorize de novo.")
    return r.stdout.decode()


def guardar_token(t):
    TOKEN.parent.mkdir(parents=True, exist_ok=True)
    TOKEN.write_text(cifra(t), encoding="ascii")


def trocar(campos):
    par = f"{os.environ['SPOTIFY_CLIENT_ID']}:{os.environ['SPOTIFY_CLIENT_SECRET']}"
    return pedir(urllib.request.Request(CONTAS, data=urllib.parse.urlencode(campos).encode(), headers={
        "Authorization": "Basic " + base64.b64encode(par.encode()).decode(),
        "Content-Type": "application/x-www-form-urlencoded"}))


def codigo(texto):
    """Aceita o endereço inteiro para onde o Spotify mandou o navegador, ou só o código."""
    texto = texto.strip()
    if "?" in texto:
        q = urllib.parse.parse_qs(urllib.parse.urlparse(texto).query)
        if "code" not in q:
            raise ErroSpotify("o endereço colado não traz o código de autorização")
        return q["code"][0]
    if not texto:
        raise ErroSpotify("faltou colar o endereço de retorno")
    return texto


def autorizar():
    r = trocar({"grant_type": "authorization_code", "code": codigo(os.environ.get("SPOTIFY_RETORNO", "")),
                "redirect_uri": RETORNO})
    guardar_token(r["refresh_token"])
    print("Spotify conectado.")


def testar():
    trocar({"grant_type": "client_credentials"})
    print("Client ID e Client Secret conferem.")


def converter(resposta, depois_de=0):
    """Faixas terminadas após `depois_de`: (começo, artista, álbum, faixa, fim, duração). O Spotify informa
    o fim de cada faixa; o Last.fm, o início. Faixa pulada não pode começar antes de a anterior acabar."""
    out, antes = [], 0
    for i in sorted(resposta.get("items") or [], key=lambda i: (i or {}).get("played_at") or ""):
        try:
            t = i["track"]
            fim = int(datetime.fromisoformat(i["played_at"].replace("Z", "+00:00")).timestamp())
            dur = round((t.get("duration_ms") or 0) / 1000)
            quem, disco, faixa = t["artists"][0]["name"], (t.get("album") or {}).get("name") or "", t["name"]
        except (AttributeError, IndexError, KeyError, TypeError, ValueError):
            continue  # episódio, arquivo local ou item sem dados: não pode derrubar os outros
        if fim > depois_de and quem and faixa:
            out.append((max(fim - dur, antes), quem, disco, faixa, fim, dur))
        antes = fim
    return out


def dobra(s):
    return unicodedata.normalize("NFC", s).casefold()


def juntar(locais, novos):
    """Acrescenta só o que falta, na grafia que o histórico já usa. Diz quantas faltavam."""
    art, alb, fai, livres = {}, {}, {}, defaultdict(list)
    for u, a, al, t in locais:
        k = dobra(a)
        art.setdefault(k, a), alb.setdefault((k, dobra(al)), al), fai.setdefault((k, dobra(t)), t)
        livres[k, dobra(t)].append(u)
    faltam = []
    for ini, a, al, t, fim, dur in novos:
        k = dobra(a)
        ja = [u for u in livres[k, dobra(t)] if fim - dur - 2 <= u <= fim]
        if ja:
            livres[k, dobra(t)].remove(ja[0])  # a mesma execução, ainda que o Spotify mude um segundo
        else:
            faltam.append((ini, art.get(k, a), alb.get((k, dobra(al)), al), fai.get((k, dobra(t)), t)))
    return sorted(locais + faltam), len(faltam)


def importar():
    velho = cifra(TOKEN.read_text(encoding="ascii"), abrir_=True)
    r = trocar({"grant_type": "refresh_token", "refresh_token": velho})
    if r.get("refresh_token", velho) != velho:
        guardar_token(r["refresh_token"])
    d = pedir(urllib.request.Request(RECENTES, headers={"Authorization": "Bearer " + r["access_token"]}))
    # Até o último scrobble do CSV vale o Last.fm; a folga cobre essa última faixa.
    fontes = json.loads(FONTES.read_text()) if FONTES.exists() else {}
    corte = fontes["lastfm_ate"] + 600 if "lastfm_ate" in fontes else 0
    locais, novos = ler_scrobbles(), converter(d, corte)
    todos, n = juntar(locais, novos)
    if n:
        gravar_scrobbles(todos)
    print(f"{n} faixas novas, {len(todos)} no total.")
    if locais and n and n == len(novos) and len(d["items"]) >= 50:  # scripts/manutencao.py avisa por esta data
        gravar_texto(FONTES, json.dumps({**fontes, "perda": datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()}) + "\n")
        print("::warning::As faixas recentes são todas novas: pode ter faltado alguma entre as duas buscas.")


if __name__ == "__main__":
    acoes = {"testar": testar, "autorizar": autorizar, "importar": importar}
    if len(sys.argv) != 2 or sys.argv[1] not in acoes:
        sys.exit(__doc__)
    for v in ("SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET"):
        if not os.environ.get(v):
            sys.exit(f"Falta {v}.")
    try:
        acoes[sys.argv[1]]()
    except ErroSpotify as e:
        sys.exit(f"Spotify: {e}")
