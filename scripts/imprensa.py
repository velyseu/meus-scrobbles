"""Lê os feeds de revistas, blogs e canais de música e anota quais artistas meus cada texto cita.

Quem recomenda é o crítico: este script só conta citações. Guarda título, autor, data, link e os
nomes citados; o texto das resenhas nunca é gravado. Roda no máximo uma vez por dia.
"""
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

from comum import IMPRENSA, gravar_texto, ler_scrobbles

DIAS = 60
INTERVALO = timedelta(hours=20)
AGENTE = {"User-Agent": "Mozilla/5.0 (compatible; leitor-de-feeds/1.0)"}
YT = "https://www.youtube.com/feeds/videos.xml?channel_id="
NATAL = r"christmas|holiday mix|natal\b"

# nome, idioma, tipo, feed, só entram categorias, saem (categoria ou título), abre a página se o feed for resumido
FEEDS = [
    ("Consultoria do Rock", "pt", "texto", "https://www.consultoriadorock.com/feed/", None, None, True),
    ("Scream & Yell", "pt", "texto", "https://screamyell.com.br/site/feed/", r"^música$", None, False),
    ("Música Instantânea", "pt", "texto", "https://musicainstantanea.com.br/feed/", r"^críticas$", None, False),
    ("Hits Perdidos", "pt", "texto", "https://hitsperdidos.com/feed/", r"^(lista|resenha|discos?)", None, False),
    ("The Progressive Aspect", "en", "texto", "https://theprogressiveaspect.net/feed/", r"^album reviews$", None, False),
    ("The Quietus", "en", "texto", "https://thequietus.com/feed/", None, r"^(news|film|books|tv|art|the quietus essay)$", True),
    ("Bandcamp Daily", "en", "texto", "https://daily.bandcamp.com/feed", None, r"video game", True),
    ("Aquarium Drunkard", "en", "texto", "https://aquariumdrunkard.com/feed/", None, NATAL, True),
    ("Angry Metal Guy", "en", "texto", "https://www.angrymetalguy.com/feed/", None, r"contest|giveaway", False),
    ("The Needle Drop", "en", "video", YT + "UCt7fwAhXDy3oNFTAzF2o8Pw", None, r"#shorts|worst|livestream", False),
    ("Alta Fidelidade", "pt", "video", YT + "UCjbwfB_8hlg_GebxV46O_0A", None, r"^notícias|\| notícias", False),
    ("KazaGastão", "pt", "video", YT + "UCA4u8p5rYvuL2-72cAUhXKA", None, r"#shorts", False),
    ("Régis Tadeu", "pt", "video", YT + "UCR_LXN3N28gCJ-zL65SN1iQ", None, r"#shorts", False),
    ("Discoteca Básica", "pt", "video", YT + "UCQsxlZG_0b0KeGhCJS0dKMA", None, r"#shorts", False),
]

# Nomes que também são palavras, lugares ou pessoas: sozinhos não provam nada.
AMBIGUOS = set("""air america asia bauhaus beck belo berlioz blondie blur boston camel can caravan chicago cortex cream
creed danzig dio elita eloy europe fear fellini focus foreigner free genesis ghost gnome heart helmet hole incubus japan
kansas kiss lilian loona love madness nico oasis pantera peso prince propaganda pública queen rush sade santana skank sublime
testament titãs tnt tool toto uk ufo varsóvia wings witchcraft x yes fool snap! journey train poison suede james""".split()) | {"the the", "the church", "the damned", "the band", "government issue"}
SEPARADOR = re.compile(r"(?=.*(?:[,;/&]|\b(?:and|e|ou|or|y|to|a|with|com)\b))[\s,;/&\"'“”‘’()]*(?:\b(?:and|e|ou|or|y|to|a|with|com|the)\b)?[\s,;/&\"'“”‘’()]*")


def pegar(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENTE), timeout=20) as r:
        return r.read(6_000_000)


def limpar(t):
    t = re.sub(r"<(script|style|figcaption).*?</\1>", " ", t or "", flags=re.S)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t))).strip()


def paragrafos(pagina):
    """Só os parágrafos longos do texto: menus e "leia também" citam artistas que não são dele."""
    ini = re.search(r'class="[^"]*entry-content', pagina)
    pagina = pagina[ini.start():] if ini else pagina
    fim = re.search(r'class="[^"]*(?:related|more-content|yarpp|sharedaddy|comments)', pagina)
    pagina = pagina[:fim.start()] if fim else pagina
    ps = [limpar(p) for p in re.findall(r"<p\b[^>]*>(.*?)</p>", pagina, re.S)]
    return " ".join(p for p in ps if len(p) > 90)


def ler_data(t):
    try:
        d = parsedate_to_datetime(t)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat((t or "").replace("Z", "+00:00"))
        except ValueError:
            return None
    return (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)


def ler_feed(xml):
    out = []
    for x in ET.fromstring(xml.strip()).iter():
        if x.tag.split("}")[-1] not in ("item", "entry"):
            continue
        d = {"t": "", "u": "", "q": "", "d": None, "cat": [], "txt": ""}
        for c in x.iter():
            n, v = c.tag.split("}")[-1], (c.text or "").strip()
            if n == "title" and not d["t"]:
                d["t"] = limpar(v)
            elif n == "link" and not d["u"]:
                d["u"] = v or c.get("href", "")
            elif n in ("creator", "name") and not d["q"]:
                d["q"] = limpar(v)
            elif n in ("pubDate", "published") and not d["d"]:
                d["d"] = ler_data(v)
            elif n == "category":
                d["cat"].append(limpar(v or c.get("term", "")))
            elif n in ("encoded", "content", "description", "summary"):
                d["txt"] = max(d["txt"], limpar(v), key=len)
        if d["t"] and d["u"].startswith("https://") and d["d"]:
            out.append(d)
    return out


def disco_do_titulo(t, fonte):
    """Artista e disco, quando o título segue um dos formatos usados por resenhas."""
    t = re.sub(r"\s*\[[^\]]*\]|\s+(ALBUM |EP |MIXTAPE )?REVIEW$|\s+Review$|\((?:[^)]*(?:box ?set|edition|vinyl|reissue)[^)]*)\)", "", t, flags=re.I).strip()
    t = re.sub(r"^(Crítica|Resenha|Album of the Day|Review)\s*[|:]\s*", "", t, flags=re.I)
    m = (re.fullmatch(r"(.{2,60}?)(?::|,)\s+[“\"](.{1,80}?)[”\"]", t) or re.fullmatch(r"(.{2,60}?)\s+(?:–|::)\s+(.{1,80})", t)
         or (fonte == "The Needle Drop" and re.fullmatch(r"(.{2,60}?)\s+-\s+(.{1,80})", t)))
    return (m[1].strip(), m[2].strip(" “”\"")) if m else (None, None)


CURTOS = {"beatles", "smiths", "strokes", "kinks", "stooges", "cranberries"}  # dispensam o "The"


def tem_curto(a):
    return a.casefold().startswith("the ") and (" " in a[4:] or a[4:].casefold() in CURTOS)


def dobra(nome):
    return re.sub(r"\s(?:and|e)\s", " & ", nome.casefold())


class Citacoes:
    """Acha, num texto, os artistas que eu ouço."""

    def __init__(self, artistas):
        self.por_nome = {}
        for a in artistas:
            self.por_nome.setdefault(dobra(a), a)
            if tem_curto(a):
                self.por_nome.setdefault(dobra(a[4:]), a)
        # Sem caixa só no "the" inicial: "queen" minúsculo não é o Queen.
        nomes = sorted({v for a in artistas for v in ([a, a[4:]] if tem_curto(a) else [a])
                        if len(v) > 2 or v.casefold() in AMBIGUOS}, key=len, reverse=True)
        alt = "|".join(re.sub(r"\\ (?:\\&|and|e)\\ ", r"\\ (?:&|and|e)\\ ", re.sub(r"(^|\\ )[Tt]he\\ ", r"\1[Tt]he\\ ", re.escape(n))) for n in nomes)
        self.re = re.compile(rf"(?<![\w&-])(?:{alt})(?![\w-])") if nomes else None
        self.grito = re.compile(self.re.pattern, re.I) if nomes else None

    def no_titulo(self, titulo, etiquetas=()):
        # Canais escrevem títulos em maiúsculas; ali "THE CLASH" também é The Clash.
        grito = sum(c.isupper() for c in titulo) > 0.6 * sum(c.isalpha() for c in titulo)
        return self.no_texto(titulo, etiquetas, self.grito if grito else self.re)

    def no_texto(self, texto, etiquetas=(), padrao=None):
        if not self.re:
            return []
        ms = [(m.start(), m.end(), self.por_nome.get(dobra(m[0]))) for m in (padrao or self.re).finditer(texto)]
        ms = [m for m in ms if m[2]]
        vale = [m[2].casefold() not in AMBIGUOS for m in ms]
        # Um nome ambíguo vale quando está numa enumeração com outro artista: "Yes, Genesis e King Crimson".
        for ordem in (range(1, len(ms)), range(len(ms) - 2, -1, -1)):
            for i in ordem:
                j = i - 1 if ordem.step == 1 else i + 1
                a, b = sorted((ms[i], ms[j]))
                if not vale[i] and vale[j] and SEPARADOR.fullmatch(texto[a[1]:b[0]]):
                    vale[i] = True
        c = Counter(m[2] for m, v in zip(ms, vale) if v)
        for e in etiquetas:
            if dobra(e) in self.por_nome:
                c[self.por_nome[dobra(e)]] += 1
        return [a for a, _ in c.most_common()]


def interessa(d, inclui, exclui):
    if exclui and any(re.search(exclui, x, re.I) for x in [d["t"], *d["cat"]]):
        return False
    return not inclui or any(re.search(inclui, c, re.I) for c in d["cat"])


def sem_faixas(t):
    """Tira nomes de músicas, que enganam a busca: “The Misfits / The Rebels” é faixa do Carpenter Brut."""
    return re.sub(r"“[^”]{1,80}”|\"[^\"]{1,80}\"|\d\d\. .{2,80}? \(\d+:\d\d\)(?: – [^–]{2,60})*", " · ", t)


def ler_fonte(f, conhecidos, cit, corte):
    nome, idioma, tipo, url, inclui, exclui, abre = f
    out = []
    lidos = ler_feed(pegar(url))
    if not lidos:
        raise ValueError("feed sem nenhum texto")
    for d in lidos:
        if d["u"] in conhecidos or not corte <= d["d"] <= corte + timedelta(days=DIAS + 1) or not interessa(d, inclui, exclui):
            continue
        txt = d["txt"]
        if abre and len(txt) < 1500:
            try:
                txt += " " + paragrafos(pegar(d["u"]).decode("utf-8", "replace"))
            except Exception:  # sem a página, vale o resumo do feed
                pass
        a, al = disco_do_titulo(d["t"], nome)
        quem = "" if tipo == "video" or "@" in d["q"] or d["q"].casefold() == nome.casefold() else d["q"]
        out.append({"f": nome, "l": idioma, "k": tipo, "t": d["t"], "u": d["u"], "q": quem, "d": d["d"].isoformat(timespec="minutes"),
                    "a": a, "al": al, "tit": cit.no_titulo(d["t"], [a] if a else []), "c": cit.no_texto(sem_faixas(txt), d["cat"])})
    return out


def atualizar(antes, artistas, agora, feeds=FEEDS):
    corte = agora - timedelta(days=DIAS)
    itens = [i for i in antes.get("itens", []) if ler_data(i["d"]) >= corte]
    conhecidos, cit, falhas = {i["u"] for i in itens}, Citacoes(artistas), []

    def uma(f):
        try:
            return ler_fonte(f, conhecidos, cit, corte)
        except Exception as e:  # uma revista fora do ar não derruba as outras
            falhas.append(f"{f[0]} ({type(e).__name__})")
            return []
    with ThreadPoolExecutor(8) as ex:
        novos = [i for r in ex.map(uma, feeds) for i in r]
    itens = sorted(itens + novos, key=lambda i: (i["d"], i["u"]), reverse=True)
    return {"lido": agora.isoformat(timespec="minutes"), "falhas": sorted(falhas), "itens": itens}, len(novos)


def main():
    agora = datetime.now(timezone.utc)
    antes = json.loads(IMPRENSA.read_text(encoding="utf-8")) if IMPRENSA.exists() else {}
    if antes.get("lido") and agora - ler_data(antes["lido"]) < INTERVALO and "agora" not in sys.argv:
        return print("Imprensa: já lida hoje.")
    c = Counter(a for _, a, _, _ in ler_scrobbles())
    d, n = atualizar(antes, [a for a, k in c.items() if k >= 3], agora)
    gravar_texto(IMPRENSA, json.dumps(d, ensure_ascii=False, indent=0) + "\n")
    print(f"Imprensa: {n} textos novos, {len(d['itens'])} dos últimos {DIAS} dias." + (f" Sem resposta: {', '.join(d['falhas'])}." if d["falhas"] else ""))


if __name__ == "__main__":
    main()
