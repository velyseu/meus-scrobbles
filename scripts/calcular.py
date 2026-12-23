"""Transforma dados/scrobbles.csv em site/dados.json, o arquivo que o app lê.

Só usa a biblioteca padrão. O formato segue o da página de novembro de 2026.
Horários são convertidos para o de Brasília; ruído para concentração entra nos
totais, mas fica fora de rankings, gêneros e medidas de diversidade.
"""
import json
import math
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from statistics import mean, median
from zoneinfo import ZoneInfo

from arrumar import historico
from comum import DIARIO, DISCOS, GENEROS, IMPRENSA, LISTAS, SAIDA, gravar_texto
from curadoria import montar
from discos import Fichas, diario, disco_da_semana, estante

FUSO = ZoneInfo("America/Sao_Paulo")
MIN_POR_FAIXA = 3.5
PAUSA = 30 * 60
RUIDO = re.compile(r"\b(brown|white|pink|green) noise\b|ru[ií]do (marrom|branco|rosa)", re.I)
# Uma noite de sons para dormir traz dezenas de "artistas" que ninguém cadastra: o trecho todo é ruído.
CHUVA = re.compile(r"noise|ru[ií]do|rumore|rain|storm|thunder|sleep|chuva|slumber|шум|tiếng ồn", re.I)
MUITOS = 45  # linhas de artistas e de faixas em cada ranking; os discos em pé na estante são 15 por tábua
TURNOS = [("Madrugada", "0h às 6h", 0), ("Manhã", "6h às 12h", 6),
          ("Tarde", "12h às 18h", 12), ("Noite", "18h às 24h", 18)]


class S:
    """Um scrobble, já com data local e gênero. `ed` é a edição do disco `al` que tocou, e `da`, o dono do disco."""
    __slots__ = ("uts", "a", "al", "t", "ed", "da", "dt", "dia", "mes", "ano", "h", "wd", "g", "m", "ruido")


def r1(x, d=1):
    return round(x, d)


def preparar(linhas, mapa):
    fam = {k: v["familia"] for k, v in mapa["generos"].items()}
    art = {k.casefold(): v for k, v in mapa["artistas"].items()}
    out = []
    for uts, a, al, t, *disco in linhas:
        s = S()
        s.uts, s.a, s.al, s.t, s.ed, s.da = uts, a, al, t, *(disco or (al, a))
        s.dt = datetime.fromtimestamp(uts, FUSO)
        s.dia = s.dt.date()
        s.mes, s.ano, s.h, s.wd = s.dia.isoformat()[:7], str(s.dia.year), s.dt.hour, s.dia.weekday()
        info = art.get(a.casefold(), {})
        s.g = info.get("g") if info.get("g") in fam else None  # um código que não existe não pode derrubar o app
        s.ruido = s.g == "no" or (s.g is None and bool(RUIDO.search(f"{a} | {al} | {t}")))
        if s.ruido:
            s.g = "no"
        out.append(s)
    for s in sons_para_dormir(out, art):
        s.ruido, s.g = True, "no"
    for s in out:
        s.m = fam.get(s.g, "other")
    return out


def sons_para_dormir(todos, cadastrados):
    """Trechos de 8 ou mais faixas seguidas, só de artistas sem cadastro, em que 40% falam de chuva, ruído ou sono."""
    trecho = []
    for s in [*todos, None]:
        if s and s.a.casefold() not in cadastrados and (not trecho or s.uts - trecho[-1].uts <= PAUSA):
            trecho.append(s)
            continue
        if len(trecho) >= 8 and sum(bool(CHUVA.search(f"{x.a} | {x.al} | {x.t}")) for x in trecho) >= 0.4 * len(trecho):
            yield from trecho
        trecho = [s] if s and s.a.casefold() not in cadastrados else []


def top(it, n):
    """Mais frequentes; empates em ordem alfabética, para o resultado não oscilar."""
    return sorted(Counter(it).items(), key=lambda x: (-x[1], str(x[0])))[:n]


def familias(ss, chaves):
    c = Counter(s.m for s in ss)
    return {k: c[k] for k in chaves}


def meses_entre(a, b):
    y, m = map(int, a.split("-"))
    while f"{y:04d}-{m:02d}" <= b:
        yield f"{y:04d}-{m:02d}"
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)


def sequencias(dias):
    """Maior sequência de dias seguidos e maior distância entre dois dias com música."""
    seq, ini, buraco = (0, None, None), None, (0, None, None)
    for i, d in enumerate(dias):
        if i == 0 or (d - dias[i - 1]).days > 1:
            ini = d
        n = (d - ini).days + 1
        if n > seq[0]:
            seq = (n, ini, d)
        if i and (d - dias[i - 1]).days - 1 > buraco[0]:
            buraco = ((d - dias[i - 1]).days - 1, dias[i - 1], d)
    f = lambda x: [x[0], x[1] and x[1].isoformat(), x[2] and x[2].isoformat()]
    return f(seq), f(buraco)


def sessoes(ss):
    out = []
    for s in ss:
        if out and s.uts - out[-1][-1].uts <= PAUSA:
            out[-1].append(s)
        else:
            out.append([s])
    return out


def indice_h(cont):
    v = sorted(cont.values(), reverse=True)
    return sum(1 for i, x in enumerate(v, 1) if x >= i)


def entropia(cont):
    n = sum(cont.values())
    return -sum(c / n * math.log(c / n) for c in cont.values()) if n else 0.0


def concentracao(cont):
    v = sorted(cont.values())
    n, tot = len(v), sum(v)
    if not n:
        return {}
    gini = 2 * sum(i * x for i, x in enumerate(v, 1)) / (n * tot) - (n + 1) / n
    ac, lor, passo = 0, [], max(1, n // 120)
    for i, x in enumerate(v, 1):
        ac += x
        if (i - 1) % passo == 0 or i == n:
            lor.append([r1(i / n, 4), r1(ac / tot, 4)])
    rk = sorted(cont.items(), key=lambda x: (-x[1], x[0]))
    metade, ac = 0, 0
    while ac < tot / 2:
        ac += rk[metade][1]
        metade += 1
    k = min(300, n)
    out = {"gini": r1(gini, 3), "n": n, "h": indice_h(cont), "half": metade,
           "once": sum(1 for x in v if x == 1), "top1": r1(100 * rk[0][1] / tot),
           "top10": r1(100 * sum(x for _, x in rk[:10]) / tot), "top50": r1(100 * sum(x for _, x in rk[:50]) / tot),
           "H": r1(entropia(cont), 2), "effN": r1(math.exp(entropia(cont))), "lorenz": lor}
    xs, ys = [math.log(i) for i in range(1, k + 1)], [math.log(x) for _, x in rk[:k]]
    mx, my = mean(xs), mean(ys)
    sxx, syy = sum((x - mx) ** 2 for x in xs), sum((y - my) ** 2 for y in ys)
    if sxx and syy:
        sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
        out.update(slope=r1(sxy / sxx, 3), ic=r1(my - sxy / sxx * mx, 2), r2=r1(sxy ** 2 / (sxx * syy), 3))
    pos = sorted({min(n, round(1.09 ** i)) for i in range(0, 200) if 1.09 ** i <= n * 1.09} | {1, n})
    out["rank"] = [[p, rk[p - 1][1], rk[p - 1][0]] for p in pos]
    return out


def periodo(ss, estreia, mapa, fichas, ano=None):
    dias = Counter(s.dia.isoformat() for s in ss)
    arts = {s.a for s in ss}
    fino = Counter(s.g for s in ss if s.g)
    return {"n": len(ss), "artists": [list(x) for x in top((s.a for s in ss), MUITOS)],
            "albums": estante(ss, fichas, 15),
            "tracks": [[*k, n] for k, n in top(((s.a, s.t) for s in ss), MUITOS)],
            "ua": len(arts), "ut": len({(s.a, s.t) for s in ss}), "days": len(dias),
            "fine": [[mapa["generos"][g]["nome"], n] for g, n in top(fino.elements(), 3)],
            "newA": sum(1 for a in arts if ano is None or estreia[a].ano == ano),
            "busiest": list(top(dias.elements(), 1)[0])}


def destaque(parte, total_art, n_total, minimo):
    """Artistas cuja fatia no recorte supera a fatia no histórico (razão entre as duas)."""
    c = Counter(s.a for s in parte)
    out = [[a, r1((k / len(parte)) / (total_art[a] / n_total), 2), k] for a, k in c.items() if total_art[a] >= minimo and k >= 15]
    return sorted(out, key=lambda x: (-x[1], x[0]))


def albuns_inteiros(ss):
    """Dias em que se ouviu pelo menos 80% das faixas conhecidas de um álbum (5 ou mais). A conta é por
    edição, para as faixas extras de uma edição de luxo não fazerem falta a quem ouviu a comum."""
    conhecidas, por_dia = defaultdict(set), defaultdict(set)
    for s in ss:
        if s.al:
            ed = s.ed.casefold()  # o mesmo disco vem escrito "Da Esquina" com um artista e "da Esquina" com outro
            conhecidas[s.da, ed].add(s.t)
            por_dia[s.da, s.al, ed, s.dia].add(s.t)
    c = Counter((a, al) for (a, al, ed, _), ts in por_dia.items()
                if len(conhecidas[a, ed]) >= 5 and len(ts) >= 0.8 * len(conhecidas[a, ed]))
    return {"total": sum(c.values()), "distinct": len(c), "top": [[*k, n] for k, n in top(c.elements(), 12)]}


def semanas(ss, fichas):
    """Uma linha por semana (segunda a domingo), inclusive as vazias:
    [segunda, faixas, [[artista, vezes] dos três primeiros], disco do primeiro]."""
    g = defaultdict(list)
    for s in ss:
        g[s.dia - timedelta(days=s.wd)].append(s)
    out, d, fim = [], min(g), max(g)
    while d <= fim:
        x = g.get(d, [])
        a = [list(k) for k in top((s.a for s in x), 3)]
        out.append([d.isoformat(), len(x), a, disco_da_semana(x, a[0][0], fichas) if a else 0])
        d += timedelta(days=7)
    return out


def calcular(linhas, mapa, agora=None, listas=(), imprensa=None, discos=(), dobras=0):
    agora = agora or datetime.now(timezone.utc)
    todos = preparar(sorted(linhas), mapa)
    ss = [s for s in todos if not s.ruido]
    if not ss:
        raise ValueError("não há scrobbles para calcular")
    fams = list(mapa["familias"])
    n, total = len(ss), Counter(s.a for s in ss)
    estreia, ultima, por_art = {}, {}, defaultdict(list)
    for s in ss:
        estreia.setdefault(s.a, s)
        ultima[s.a] = s
        por_art[s.a].append(s)
    dias = Counter(s.dia for s in todos)
    od = sorted(dias)
    anos = sorted({s.ano for s in ss})
    por_ano = {y: [s for s in ss if s.ano == y] for y in anos}
    D = {"versao": 1, "atualizado": agora.isoformat(timespec="seconds")}

    marcados = {s.a for s in ss if s.g}
    D["meta"] = {"n": len(todos), "first": todos[0].dt.strftime("%Y-%m-%d %H:%M:%S"),
                 "last": todos[-1].dt.strftime("%Y-%m-%d %H:%M:%S"), "span": (od[-1] - od[0]).days + 1,
                 "activeDays": len(dias), "artists": len({s.a for s in todos}),
                 "albums": len({(s.da, s.al) for s in todos if s.al}), "tracks": len({(s.a, s.t) for s in todos}),
                 "hours": round(len(todos) * MIN_POR_FAIXA / 60), "tagged": len({s.a for s in todos if s.g}),
                 "coverage": r1(100 * sum(total[a] for a in marcados) / n),
                 "noise": len(todos) - n, "dobras": dobras}

    grupos = defaultdict(list)
    for s in todos:
        grupos[s.mes].append(s)
    D["months"] = []
    fam_art = {a: x[0].m for a, x in por_art.items()}
    for m in meses_entre(todos[0].mes, todos[-1].mes):
        g = grupos.get(m, [])
        t3 = [list(x) for x in top((s.a for s in g if not s.ruido), 3)]
        D["months"].append({"m": m, "n": len(g), "top": t3[0] if t3 else None, "top3": t3,
                            "tm": fam_art[t3[0][0]] if t3 else None, "g": familias(g, fams),
                            "h": [Counter(s.h for s in g)[h] for h in range(24)]})
    tri = defaultdict(list)
    for s in todos:
        tri[f"{s.ano} T{(s.dia.month + 2) // 3}"].append(s)
    D["quarters"] = [{"q": q, "n": len(g), "g": familias(g, fams)} for q, g in sorted(tri.items())]
    fichas = Fichas(discos, listas, {a: int(x["decada"]) for a, x in mapa["artistas"].items() if x.get("decada")})
    D["years"] = {"all": periodo(ss, estreia, mapa, fichas), **{y: periodo(por_ano[y], estreia, mapa, fichas, y) for y in anos}}

    cm = Counter(s.m for s in todos)
    D["macro"] = [[k, nome, cm[k]] for k, nome in mapa["familias"].items()]
    arts_g = defaultdict(Counter)
    for s in todos:
        if s.g:
            arts_g[s.g][s.a] += 1
    D["fine"] = sorted(([g, mapa["generos"][g]["nome"], mapa["generos"][g]["familia"], sum(c.values()), len(c)]
                        for g, c in arts_g.items()), key=lambda x: -x[3])

    D["heat"] = [[0] * 24 for _ in range(7)]
    D["macroHour"] = {k: [0] * 24 for k in fams}
    for s in todos:
        D["heat"][s.wd][s.h] += 1
        D["macroHour"][s.m][s.h] += 1
    D["daily"] = [[d.isoformat(), dias[d]] for d in od]

    # Recordes
    art_dia, faixa_dia = Counter((s.dia, s.a) for s in ss), Counter((s.dia, s.a, s.t) for s in ss)
    por_dia = defaultdict(list)
    for s in ss:
        por_dia[s.dia].append(s)
    seq, buraco = sequencias(od)
    sess = sessoes(todos)
    longa = max(sess, key=lambda x: (x[-1].uts - x[0].uts, len(x)))
    D["rec"] = {"bestDay": [[d.isoformat(), k, [list(x) for x in top((s.a for s in por_dia[d]), 3)]]
                            for d, k in top((s.dia for s in ss), 5)],
                "streak": seq, "gap": buraco,
                "artistDay": [[k[0].isoformat(), k[1], v] for k, v in top(art_dia.elements(), 5)],
                "trackDay": [[k[0].isoformat(), k[1], k[2], v] for k, v in top(faixa_dia.elements(), 5)],
                "sessions": len(sess), "sessMed": float(median(map(len, sess))), "sessMean": r1(mean(map(len, sess))),
                "longSess": [longa[0].dt.strftime("%Y-%m-%d %H:%M:%S"), longa[-1].dt.strftime("%Y-%m-%d %H:%M:%S"),
                             len(longa), r1((longa[-1].uts - longa[0].uts) / 3600 + MIN_POR_FAIXA / 60),
                             [list(x) for x in top((s.a for s in longa), 3)]],
                "night": sum(1 for s in todos if s.h < 5),
                "avgActive": r1(mean(dias.values())), "medActive": float(median(dias.values()))}
    marcos = [1, 1000] + list(range(5000, len(todos), 5000)) + [len(todos)]
    D["miles"] = [[k, todos[k - 1].a, todos[k - 1].t, todos[k - 1].dt.strftime("%Y-%m-%d %H:%M:%S")]
                  for k in sorted(set(marcos)) if k <= len(todos)]

    # Relógio
    geral = Counter(s.m for s in ss)
    por_hora = defaultdict(list)
    for s in ss:
        por_hora[s.wd * 24 + s.h].append(s.a)
    D["quem"] = [[list(x) for x in top(por_hora[k], 3)] for k in range(7 * 24)]  # da segunda à 0h ao domingo às 23h
    D["dayparts"] = []
    for nome, faixa, h0 in TURNOS:
        p = [s for s in ss if h0 <= s.h < h0 + 6]
        c = Counter(s.m for s in p)
        mac = sorted(([mapa["familias"][k], r1((c[k] / len(p)) / (geral[k] / n), 2)] for k in fams
                      if k != "other" and p and geral[k]), key=lambda x: -x[1])
        D["dayparts"].append({"name": nome, "range": faixa, "n": len(p), "share": r1(100 * len(p) / n),
                              "artists": destaque(p, total, n, 40)[:5] if p else [], "macro": mac,
                              "top": [list(x) for x in top((s.a for s in p), 3)]})
    D["weekdays"] = []
    for w in range(7):
        p = [s for s in ss if s.wd == w]
        D["weekdays"].append({"n": len(p), "lift": destaque(p, total, n, 40)[:3] if p else [],
                              "top": [list(x) for x in top((s.a for s in p), 1)]})

    # Décadas e países: só com os artistas que têm esses campos em generos.json
    info = {k.casefold(): v for k, v in mapa["artistas"].items()}
    campo = lambda a, c: info.get(a.casefold(), {}).get(c)
    for chave, c in (("decades", "decada"), ("countries", "pais")):
        g = defaultdict(Counter)
        for s in ss:
            if campo(s.a, c):
                g[campo(s.a, c)][s.a] += 1
        D[chave] = [[k, sum(v.values()), [list(x) for x in top(v.elements(), 3)]] for k, v in sorted(g.items())]
    D["countries"].sort(key=lambda x: -x[1])
    com = [(s, int(campo(s.a, "decada"))) for s in ss if campo(s.a, "decada")]
    D["meanEra"] = round(mean(d for _, d in com)) + 5 if com else None
    D["pre90"] = r1(100 * sum(1 for _, d in com if d < 1990) / len(com)) if com else None
    D["brYear"] = []
    for y in anos:
        p = [s for s in por_ano[y] if campo(s.a, "pais")]
        if p:
            D["brYear"].append([int(y), r1(100 * sum(1 for s in p if campo(s.a, "pais") == "Brasil") / len(p))])

    # Descobertas
    novos, ac = Counter(e.mes for e in estreia.values()), 0
    D["disc"] = []
    for m in D["months"]:
        ac += novos[m["m"]]
        D["disc"].append([m["m"], novos[m["m"]], ac])
    D["discYear"], D["bestDisc"] = [], {}
    for y in anos:
        k = {a for a, e in estreia.items() if e.ano == y}
        D["discYear"].append([int(y), r1(100 * sum(1 for s in por_ano[y] if s.a in k) / len(por_ano[y])), len(k)])
        D["bestDisc"][y] = [[a, total[a], estreia[a].dia.isoformat()] for a in sorted(k, key=lambda a: (-total[a], a))[:6]]
    D["nMonths"] = len(D["months"])
    leais = sorted(((a, len({s.mes for s in x}), total[a]) for a, x in por_art.items()), key=lambda x: (-x[1], -x[2], x[0]))
    D["loyal"] = [list(x) for x in leais[:12]]
    flash = []
    for a, x in por_art.items():
        if len(x) < 40:
            continue
        j, melhor, ini = 0, 0, None
        for i, s in enumerate(x):
            while s.uts - x[j].uts > 30 * 86400:
                j += 1
            if i - j + 1 > melhor:
                melhor, ini = i - j + 1, x[j].dia.isoformat()
        flash.append([a, round(100 * melhor / len(x)), len(x), ini])
    D["flash"] = sorted(flash, key=lambda x: (-x[1], -x[2]))[:8]
    corte = todos[-1].dia - timedelta(days=365)
    D["forgot"] = [[a, k, ultima[a].dia.isoformat()] for a, k in top(total.elements(), None) if ultima[a].dia < corte][:12]

    # Hábitos
    uma, fundo = [], []
    for a, x in por_art.items():
        c = Counter(s.t for s in x)
        t, k = min(c.items(), key=lambda y: (-y[1], y[0]))
        if k > len(x) / 2 and len(x) >= 13:
            uma.append([a, t, k, len(x)])
        fundo.append([a, len(c), len(x)])
    D["oneSong"] = sorted(uma, key=lambda x: (-x[2], x[3], x[0]))[:10]
    D["deep"] = sorted(fundo, key=lambda x: (-x[1], -x[2], x[0]))[:10]
    D["fullAlb"] = albuns_inteiros(ss)

    # Diversidade
    D["math"] = concentracao(total)
    D["math"]["htr"] = indice_h(Counter((s.a, s.t) for s in ss))
    D["math"]["years"] = []
    for y in anos:
        c = Counter(s.a for s in por_ano[y])
        D["math"]["years"].append([int(y), r1(math.exp(entropia(c))), len(c), r1(100 * max(c.values()) / len(por_ano[y]))])

    # Gêneros e artistas ainda sem classificação 
    D["genres"] = []
    for g, nome, fam, k, na in D["fine"]:
        if g == "no":
            continue
        c = arts_g[g]
        x = [s for s in ss if s.g == g]
        D["genres"].append({"k": g, "name": nome, "macro": fam, "n": k, "na": na, "share": r1(100 * k / n),
                            "top": [list(y) for y in top(c.elements(), 8)],
                            "low": [list(y) for y in top(c.elements(), None) if y[1] in (3, 4)][:10],
                            "first": x[0].dia.isoformat(), "peak": top((s.mes for s in x), 1)[0][0]})
    hoje = agora.astimezone(FUSO).date()
    D["semanas"] = semanas(ss, fichas)
    D["diario"] = diario(ss, fichas)  # vai para um arquivo à parte, com o que tocou em cada dia
    D["estante"] = estante(ss, fichas)
    brasileiros = {a for a in total if campo(a, "pais") == "Brasil"}
    montar(D, ss, listas, imprensa or {}, brasileiros, total, agora, hoje)
    D["recentes"] = [[s.a, s.t, s.al, s.dt.strftime("%Y-%m-%d %H:%M")] for s in ss[-15:][::-1]]
    ini = hoje - timedelta(days=29)
    u = [s for s in ss if s.dia >= ini]
    D["ult30"] = {"desde": ini.isoformat(), "n": len(u),
                  "antes": sum(1 for s in ss if ini - timedelta(days=30) <= s.dia < ini),
                  "artists": [list(x) for x in top((s.a for s in u), MUITOS)],
                  "albums": estante(u, fichas, 15),
                  "tracks": [[*k, k2] for k, k2 in top(((s.a, s.t) for s in u), MUITOS)],
                  "ua": len({s.a for s in u}), "ut": len({(s.a, s.t) for s in u}),
                  "novos": [[a, total[a]] for a in sorted((a for a, e in estreia.items() if e.dia >= ini), key=lambda a: (-total[a], a))]}
    D["semGenero"] = [[a, k] for a, k in top(total.elements(), None) if a not in marcados and k >= 3]
    return D


def main():
    ler = lambda p, vazio: json.loads(p.read_text(encoding="utf-8")) if p.exists() else vazio
    linhas, dobras = historico()
    D = calcular(linhas, ler(GENEROS, None), listas=ler(LISTAS, []), imprensa=ler(IMPRENSA, {}), discos=ler(DISCOS, []), dobras=dobras)
    gravar_texto(DIARIO, json.dumps(D.pop("diario"), ensure_ascii=False, separators=(",", ":")))
    gravar_texto(SAIDA, json.dumps(D, ensure_ascii=False, separators=(",", ":")))
    m = D["meta"]
    print(f"{m['n']} scrobbles ({dobras} dobrados de fora), {m['artists']} artistas, {m['coverage']}% com gênero, até {m['last']}.")


if __name__ == "__main__":
    main()
