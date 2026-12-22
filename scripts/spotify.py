"""Guarda em dados/scrobbles.csv o que foi ouvido no Spotify.

Uso:
    python scripts/spotify.py testar      (confere o par Client ID e Client Secret)
    python scripts/spotify.py autorizar   (uma vez; lê SPOTIFY_RETORNO)
    python scripts/spotify.py importar

O Spotify só informa as últimas 50 faixas, por isso a importação roda várias vezes
ao dia. A autorização fica em dados/spotify-token.enc, cifrada com o Client Secret,
que existe apenas nos segredos do GitHub.
"""
import base64
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

from comum import FONTES, RAIZ, gravar_scrobbles, ler_scrobbles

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
        except (OSError, ValueError) as e:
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
    """Faixas terminadas após `depois_de`. O Spotify informa o fim de cada faixa; o
    Last.fm, o início. Descontar a duração deixa as duas fontes no mesmo critério."""
    out = []
    for i in resposta.get("items", []):
        t = i.get("track")
        if t and t.get("artists"):
            uts = int(datetime.fromisoformat(i["played_at"].replace("Z", "+00:00")).timestamp())
            if uts <= depois_de:
                continue
            uts -= round(t.get("duration_ms", 0) / 1000)
            out.append((uts, t["artists"][0]["name"], (t.get("album") or {}).get("name", ""), t["name"]))
    return sorted(out)


def juntar(locais, novos):
    """Acrescenta só o que falta. Diz também se pode ter havido perda desde a última vez."""
    tem = {(u, a, t) for u, a, _, t in locais}
    faltam = [x for x in novos if (x[0], x[1], x[3]) not in tem]
    perda = bool(locais) and len(novos) >= 50 and len(faltam) == len(novos)
    return sorted(locais + faltam), len(faltam), perda


def importar():
    velho = cifra(TOKEN.read_text(encoding="ascii"), abrir_=True)
    r = trocar({"grant_type": "refresh_token", "refresh_token": velho})
    if r.get("refresh_token", velho) != velho:
        guardar_token(r["refresh_token"])
    d = pedir(urllib.request.Request(RECENTES, headers={"Authorization": "Bearer " + r["access_token"]}))
    # Até o último scrobble do CSV vale o Last.fm; a folga cobre essa última faixa.
    corte = json.loads(FONTES.read_text())["lastfm_ate"] + 600 if FONTES.exists() else 0
    todos, n, perda = juntar(ler_scrobbles(), converter(d, corte))
    if n:
        gravar_scrobbles(todos)
    print(f"{n} faixas novas, {len(todos)} no total.")
    if perda:
        print("::warning::As 50 faixas recentes são todas novas: pode ter faltado alguma entre as duas buscas.")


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
