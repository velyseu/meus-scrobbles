"""Recomendações de gente: listas de críticos e textos da imprensa, cruzados com o histórico.

Aqui não há gosto de máquina, só contas: que discos das listas ainda não ouvi, e que resenhas
citam artistas que eu ouço.
"""
import math
import random
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timedelta

EDICAO = re.compile(r"\s*[(\[][^)\]]*[)\]]|\s+[-–:]\s+.*(remaster|deluxe|edition|edição|version|mono|stereo|anniversary|expanded|vol).*$", re.I)
PARTES = re.compile(r"\s*(?:,|&|/|\+|\be\b|\band\b|\bwith\b|\bfeat\.?|\bcom\b|\bhis orchestra\b)\s*", re.I)
NAO_E_DISCO = re.compile(r"\b(discos|livros|discografia|aquarium|radio free|videodrome|various artists|v[áa]rios artistas|underground medicine|"
                         r"best of 20|melhores|live sessions|top \d|\d+ (albums|songs))\b|#\d", re.I)
APELIDOS = {"jorgebenjor": "jorgeben", "tomjobim": "antoniocarlosjobim", "jimihendrixexperience": "jimihendrix",
            "mothers": "mothersofinvention"}
OUTRO_NOME = {("tylerthecreator", "scumfuckflowerboy"): "flowerboy", ("ledzeppelin", "untitled"): "ledzeppeliniv",
              ("beatles", "whitealbum"): "beatles"}
CONHECIDO = 15  # com mais execuções que isso, o artista não é novidade para a semana
NAO_OUVIDO, COMECADO, OUVIDO, DUVIDA = range(4)
# Estes têm estação própria no rádio, citem ou não alguém que eu ouço: fonte -> nome da estação.
CATIVOS = {"The Needle Drop": "Fantano", "Regis Tadeu": "Régis Tadeu"}
POR_CATIVO = 5


def letras(nome):
    """Só letras e números, sem acento nem caixa: "U.K." e "UK" são o mesmo nome."""
    t = unicodedata.normalize("NFKD", nome.casefold())
    t = re.sub(r"\s(&|and|e)\s", " ", "".join(c for c in t if not unicodedata.combining(c)))
    return "".join(c for c in re.sub(r"^the\s+", "", t) if c.isalnum())


def chave(nome):
    k = letras(re.sub(r"^(os|as)\s+", "", nome, flags=re.I))
    return APELIDOS.get(k, k)


def chave_disco(nome):
    return letras(EDICAO.sub("", nome)) or letras(nome)


def chaves_artista(nome):
    """"Milton Nascimento and Lô Borges" responde pelo nome inteiro e por cada um dos dois."""
    return {chave(nome)} | {chave(p) for p in PARTES.split(nome) if len(p) > 2}


def formas(disco, artista, ano=None):
    """As grafias por que um disco pode atender: "Tim Maia Racional, Vol. 1" é o "Racional (Vol 1)" do Spotify."""
    a, d = chave(artista), chave_disco(disco)
    f = {d, letras(disco), OUTRO_NOME.get((a, d), d)}
    f |= {x[len(a):] for x in f if x.startswith(a) and len(x) - len(a) >= 4}
    sem_artigo = letras(re.sub(r"^(the|os?|as?|é|uma?)\s+", "", EDICAO.sub("", disco), flags=re.I))
    if sem_artigo and sem_artigo != a:  # "Os Mutantes" e "Mutantes" são discos diferentes
        f.add(sem_artigo)
    if ano and d == a:
        f.add(f"{a}{ano}")  # discos homônimos, que o Spotify distingue pelo ano: "Tim Maia 1971"
    return f


class Acervo:
    def __init__(self, ss):
        faixas, self.artistas = defaultdict(set), Counter()
        for s in ss:
            for a in chaves_artista(s.a):
                self.artistas[a] += 1
                if s.al:
                    faixas[a, s.al].add(chave_disco(s.t))
        self.por_artista = defaultdict(list)
        for (a, al), ts in faixas.items():
            self.por_artista[a].append((chave_disco(al), formas(al, a), ts))

    def vezes(self, artista):
        """Pelo nome inteiro; sem ele, pelo mais ouvido entre os nomes que o compõem."""
        return self.artistas[chave(artista)] or max((self.artistas[a] for a in chaves_artista(artista)), default=0)

    def faixas(self, artista, disco, ano=None):
        """Quantas faixas do disco já ouvi, somadas as edições, e se o ano no título confirma qual disco é."""
        d, n, certo = chave_disco(disco), 0, False
        for a in chaves_artista(artista):
            nomes, ts = formas(disco, a, ano), set()
            for x, fs, t in self.por_artista[a]:
                # O prefixo cobre subtítulos: "Tropicália" e "Tropicália ou Panis et Circencis".
                if fs & nomes or (min(len(x), len(d)) >= 9 and (x.startswith(d) or d.startswith(x))):
                    ts |= t
                    certo |= f"{a}{ano}" in fs
            n = max(n, len(ts))
        return n, certo


def cruzar(listas, acervo):
    out = []
    for l in listas:
        iguais = Counter((chave(i[1]), chave_disco(i[2])) for i in l["itens"])
        itens = []
        for posto, artista, disco, ano in l["itens"]:
            f, certo = acervo.faixas(artista, disco, ano)
            e = OUVIDO if f >= 3 else COMECADO if f else NAO_OUVIDO
            if e and not certo and iguais[chave(artista), chave_disco(disco)] > 1:
                e = DUVIDA  # dois discos com o mesmo nome, como os homônimos de Caetano Veloso
            itens.append([posto, artista, disco, ano, e, acervo.vezes(artista)])
        c = Counter(i[4] for i in itens)
        out.append({**{k: l[k] for k in ("id", "nome", "de", "ano", "sobre", "url", "fam")}, "n": len(itens), "ouvidos": c[OUVIDO], "itens": itens})
    return out


def discos_da_semana(cruzadas, pesos, segunda, quantos=5):
    """Sorteia entre os discos mais bem colocados que ainda não ouvi. A área (música brasileira, prog,
    metal ou geral) pesa conforme o que ouvi nos últimos 90 dias. A semente é a semana."""
    rnd = random.Random(segunda.isoformat())
    onde, nota, dados, fam = defaultdict(list), Counter(), {}, defaultdict(set)
    for l in cruzadas:
        for posto, artista, disco, ano, e, k in l["itens"]:
            c = (chave(artista), chave_disco(disco))
            if l["id"] not in [x[0] for x in onde[c]]:
                onde[c].append([l["id"], posto])
            nota[c] += 1 - (posto - 1) / l["n"] if posto else 0.4
            if e == NAO_OUVIDO and k <= CONHECIDO:
                dados.setdefault(c, [artista, disco, ano, k])
                fam[l["fam"]].add(c)
            else:
                dados[c] = None
    filas = {f: sorted((c for c in cs if dados[c]), key=lambda c: (-nota[c], c))[:40] for f, cs in fam.items()}
    peso, out, artistas = {f: pesos.get(f, 0) + 0.05 for f in filas}, [], set()
    while len(out) < quantos and any(filas.values()):
        f = rnd.choices(sorted(filas), [peso[x] if filas[x] else 0 for x in sorted(filas)])[0]
        c = filas[f].pop(rnd.randrange(len(filas[f])))
        if c[0] in artistas:
            continue
        artistas.add(c[0])
        a, d, ano, k = dados[c]
        out.append([a, d, ano, sorted(onde[c], key=lambda x: x[1] or 999), k])
        peso[f] /= 3
    return {"desde": segunda.isoformat(), "itens": out}


def variar(xs, n):
    """Em ordem de nota, mas cada texto a mais da mesma revista vale menos que o anterior."""
    xs, usos, out = sorted(xs, key=lambda y: (-y[0], y[1]["u"])), Counter(), []
    while xs and len(out) < n:
        i = max(range(len(xs)), key=lambda k: (xs[k][0] * 0.6 ** usos[xs[k][1]["f"]], -k))
        usos[xs[i][1]["f"]] += 1
        out.append(xs.pop(i)[1])
    return out


def cativos(imprensa, acervo):
    """Os últimos vídeos de quem tem estação própria, com quantas vezes já ouvi o artista do título."""
    out = []
    for fonte, estacao in CATIVOS.items():
        meus = []
        for i in sorted(imprensa.get("itens", []), key=lambda i: i["d"], reverse=True):
            a, _, al = (i["a"], "", i["al"]) if i["a"] else i["t"].partition(" - ")
            if i["f"] != fonte or not al or "/shorts/" in i["u"]:
                continue
            serie = bool(re.search(r"#\d", a))  # "Discos Raros #08" não é um artista
            meus.append({"f": estacao, "l": i["l"], "k": i["k"], "t": i["t"], "u": i["u"], "q": "", "d": i["d"], "c": [],
                         "a": a, "al": al, "n": None if serie else acervo[chave(a)], "disco": bool(i["a"])})
        out += meus[:POR_CATIVO]
    return out


def banca(imprensa, total, agora):
    """Separa os textos em discos novos para mim, leituras e textos sobre quem já ouço."""
    acervo = Counter()
    for a, k in total.items():
        acervo[chave(a)] += k
    fixos = cativos(imprensa, acervo)
    ja = {x["u"] for x in fixos}
    discos, leituras, sobre = [], [], []
    for i in imprensa.get("itens", []):
        if i["u"] in ja:
            continue
        dias = (agora - datetime.fromisoformat(i["d"])).days
        citados = [a for a in i["c"] if not i["a"] or chave(a) != chave(i["a"])]
        nota = sum(math.log2(1 + total.get(a, 0)) for a in citados[:12]) * 0.5 ** (dias / 21)
        x = {k: i[k] for k in ("f", "l", "k", "t", "u", "q", "d")} | {"c": sorted(citados, key=lambda a: -total.get(a, 0))[:6]}
        disco = i["a"] and not NAO_E_DISCO.search(i["t"])
        if disco and acervo[chave(i["a"])] <= 2:
            if citados:
                discos.append((nota, {**x, "a": i["a"], "al": i["al"]}))
        elif i["tit"]:
            sobre.append((sum(math.log2(1 + total.get(a, 0)) for a in i["tit"]) * 0.5 ** (dias / 21), {**x, "c": i["tit"]}))
        elif len(citados) >= 2:
            leituras.append((nota, x))
    ordena = lambda xs, n: [x for _, x in sorted(xs, key=lambda y: (-y[0], y[1]["u"]))[:n]]
    return {"lido": imprensa.get("lido"), "fontes": sorted({i["f"] for i in imprensa.get("itens", [])}),
            "cativos": fixos, "discos": variar(discos, 24), "leituras": ordena(leituras, 12), "sobre": ordena(sobre, 12)}


def montar(D, ss, listas, imprensa, brasileiros, total, agora, hoje):
    segunda = hoje - timedelta(days=hoje.weekday())
    rec = [s for s in ss if segunda - timedelta(days=90) <= s.dia < segunda]
    pesos = Counter("br" if s.a in brasileiros else s.m if s.m in ("prog", "metal") else "geral" for s in rec)
    pesos = {k: v / len(rec) for k, v in pesos.items()} if rec else {}
    D["listas"] = cruzar(listas, Acervo(ss))
    D["semana"] = discos_da_semana(D["listas"], pesos, segunda)
    D["banca"] = banca(imprensa, total, agora)
