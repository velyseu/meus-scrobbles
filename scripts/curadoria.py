"""Recomendações de gente: listas de críticos e textos da imprensa, cruzados com o histórico.

Aqui não há gosto de máquina, só contas: que discos das listas ainda não ouvi, e que resenhas
citam artistas que eu ouço.
"""
import math
import random
import re
import unicodedata
import zlib
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta

from imprensa import FEEDS

EDICAO = re.compile(r"\s*[(\[][^)\]]*[)\]]|\s+[-–:]\s+.*(remaster|deluxe|edition|edição|version|mono|stereo|anniversary|expanded|vol).*$", re.I)
PARTES = re.compile(r"\s*(?:,|&|/|\+|\be\b|\band\b|\bwith\b|\bfeat\.?|\bcom\b|\bhis orchestra\b)\s*", re.I)
PARTE = re.compile(r"[(\[]((?:pt|part|parte)s?\.?)\s*(\w+)[)\]]", re.I)  # "(Pt. I)" e "(Pt. II)" são faixas diferentes
NAO_E_DISCO = re.compile(r"\b(discos|livros|discografia|aquarium|radio free|videodrome|various artists|v[áa]rios artistas|underground medicine|"
                         r"best of 20|melhores|live sessions|top \d|\d+ (albums|songs))\b|#\d", re.I)
APELIDOS = {"jorgebenjor": "jorgeben", "tomjobim": "antoniocarlosjobim", "jimihendrixexperience": "jimihendrix",
            "mothers": "mothersofinvention", "jupitermaca": "jupiterapple", "pfm": "premiataforneriamarconi",
            "laurynhill": "mslaurynhill", "yusuf": "catstevens", "publicimagelimited": "publicimageltd"}
OUTRO_NOME = {("tylerthecreator", "scumfuckflowerboy"): "flowerboy", ("ledzeppelin", "untitled"): "ledzeppeliniv",
              ("beatles", "whitealbum"): "beatles", ("frankocean", "blond"): "blonde",
              ("secosmolhados", "avoltadesecosmolhados"): "secosmolhados1973"}  # relançamento com o disco de 1973 inteiro
REVEZA = 8  # um disco só concorre ao sorteio uma vez a cada tantas semanas
CONHECIDO = 15  # com mais execuções que isso, o artista não é novidade para a semana
NAO_OUVIDO, COMECADO, OUVIDO, DUVIDA = range(4)
# Estes têm estação própria no rádio, citem ou não alguém que eu ouço: fonte -> nome da estação.
CATIVOS = {"The Needle Drop": "Fantano", "Régis Tadeu": "Régis Tadeu"}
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
    if ano:
        f.add(f"{d}{ano}")  # discos homônimos, separados pelo ano: "Tim Maia (1971)"
    return f


class Acervo:
    def __init__(self, ss):
        faixas, self.artistas = defaultdict(set), Counter()
        for s in ss:
            for a in chaves_artista(s.a):
                self.artistas[a] += 1
            for a in {*chaves_artista(s.a), *chaves_artista(s.da)} if s.al else ():
                faixas[a, s.al].add(chave_disco(PARTE.sub(r" \1 \2", s.t)))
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
            nomes, datado, exato, prefixo = formas(disco, a, ano), set(), set(), set()
            for x, fs, t in self.por_artista[a]:
                if f"{d}{ano}" in fs:
                    datado |= t
                elif fs & nomes:
                    exato |= t
                # O prefixo cobre subtítulos: "Tropicália" e "Tropicália ou Panis et Circencis".
                elif min(len(x), len(d)) >= 9 and (x.startswith(d) or d.startswith(x)):
                    prefixo |= t
            certo |= bool(datado)
            n = max(n, len(datado or exato or prefixo))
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
    metal ou geral) pesa conforme o que ouvi nos últimos 90 dias. A semente é a semana, e cada disco só
    concorre numa de cada oito, para não voltar logo."""
    vez = (segunda - date(2026, 12, 21)).days // 7 % REVEZA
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
    filas = {f: sorted((c for c in cs if dados[c]), key=lambda c: (-nota[c], c))[:80] for f, cs in fam.items()}
    da_vez = {f: [c for c in cs if zlib.crc32("|".join(c).encode()) % REVEZA == vez] for f, cs in filas.items()}
    if len({c[0] for cs in da_vez.values() for c in cs}) >= quantos:
        filas = da_vez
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


def sem_figurinha(t):
    """Tira os emojis dos títulos. No meio, onde costumam separar os assuntos, fica um travessão."""
    figura = lambda c: c in "\ufe0f\u200d" or c > "\u2000" and unicodedata.category(c) in ("So", "Sk")
    partes = "".join("\0" if figura(c) else c for c in t).split("\0")
    return re.sub(r"([^\w\s)”\"]) – ", r"\1 ", " – ".join(p.strip() for p in partes if p.strip()))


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
            meus.append({"f": estacao, "l": i["l"], "k": i["k"], "t": sem_figurinha(i["t"]), "u": i["u"], "q": "", "d": i["d"], "c": [],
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
        x = {k: i[k] for k in ("f", "l", "k", "u", "q", "d")} | {"t": sem_figurinha(i["t"]), "c": sorted(citados, key=lambda a: -total.get(a, 0))[:6]}
        disco = i["a"] and not NAO_E_DISCO.search(i["t"])
        if disco and acervo[chave(i["a"])] <= 2:
            if citados:
                discos.append((nota, {**x, "a": i["a"], "al": i["al"]}))
        elif i["tit"]:
            sobre.append((sum(math.log2(1 + total.get(a, 0)) for a in i["tit"]) * 0.5 ** (dias / 21), {**x, "c": i["tit"]}))
        elif len(citados) >= 2:
            leituras.append((nota, x))
    ordena = lambda xs, n: [x for _, x in sorted(xs, key=lambda y: (-y[0], y[1]["u"]))[:n]]
    return {"lido": imprensa.get("lido"), "fontes": sorted({f[0] for f in FEEDS}),
            "cativos": fixos, "discos": variar(discos, 24), "leituras": ordena(leituras, 12), "sobre": ordena(sobre, 12)}


def montar(D, ss, listas, imprensa, brasileiros, total, agora, hoje):
    segunda = hoje - timedelta(days=hoje.weekday())
    rec = [s for s in ss if segunda - timedelta(days=90) <= s.dia < segunda]
    pesos = Counter("br" if s.a in brasileiros else s.m if s.m in ("prog", "metal") else "geral" for s in rec)
    pesos = {k: v / len(rec) for k, v in pesos.items()} if rec else {}
    D["listas"] = cruzar(listas, Acervo(ss))
    antes = [s for s in ss if s.dia < segunda]  # o que toca durante a semana não mexe no sorteio dela
    D["semana"] = discos_da_semana(cruzar(listas, Acervo(antes)), pesos, segunda)
    D["banca"] = banca(imprensa, total, agora)
