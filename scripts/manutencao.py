"""Manutenção semanal: diz o que falta completar e grava as respostas, com conferência.

    python3 scripts/manutencao.py                       mostra a saúde do app e as pendências
    python3 scripts/manutencao.py preencher RESPOSTAS   grava um JSON de respostas

O que é conta fica aqui; quem responde só precisa saber de música. Formato das respostas:

    {"artistas": {"Nome": ["código do gênero", "década", "país"], "Outro": null, "Ruído": ["no"]},
     "discos": [["Artista", "Disco", 1973, "#fundo #segunda #filete"], ["Artista", "Disco", 1980, ""]],
     "discos_desconhecidos": [["Artista", "Disco"]]}

`null`, cores vazias e discos desconhecidos querem dizer "não sei": a pergunta só volta em seis meses.
Nada do que já está preenchido é trocado.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

from calcular import FUSO, preparar
from comum import DISCOS, GENEROS, IMPRENSA, LISTAS, RAIZ, gravar_texto, ler_scrobbles
from discos import Fichas, estante, identidade

SEM_RESPOSTA = RAIZ / "dados" / "sem-resposta.json"
ULTIMO_DIA = RAIZ / "dados" / "ultimo-dia.txt"
ESPERA = timedelta(days=180)
QUANTOS = 40  # de cada tipo, por semana
PAISES = ("Brasil", "EUA e Canadá", "Reino Unido", "Outros países")
CORES = re.compile(r"#[0-9a-f]{6} #[0-9a-f]{6} #[0-9a-f]{6}")


def ler(p, vazio):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else vazio


def chave_do_disco(artista, disco):
    return " | ".join(identidade(artista, disco))


def faltam(ss, mapa, fichas, sem, hoje):
    """Artistas e discos que aparecem no app e ainda estão incompletos, dos mais ouvidos aos menos."""
    vale = lambda tipo, k: k not in sem.get(tipo, {}) or hoje - date.fromisoformat(sem[tipo][k]) >= ESPERA
    com = {a.casefold() for a in mapa["artistas"]}
    n, mes, exemplos = Counter(), Counter(), defaultdict(Counter)
    for s in ss:
        if s.a.casefold() not in com:
            n[s.a] += 1
            mes[s.a] += hoje - s.dia <= timedelta(days=30)
            exemplos[s.a][f"{s.t} ({s.al})" if s.al else s.t] += 1
    artistas = [(a, k, [x for x, _ in exemplos[a].most_common(2)]) for a, k in sorted(n.items(), key=lambda x: (-x[1], x[0]))
                if (k >= 5 or mes[a] >= 3) and vale("artistas", a)][:QUANTOS]
    recentes = [s for s in ss if hoje - s.dia <= timedelta(days=90)]
    discos, vistos = [], set()
    for a, al, k, ano, _, cores in estante(ss, fichas, 60) + estante(recentes, fichas, 40):
        i = chave_do_disco(a, al)
        if i not in vistos and not (ano and cores) and vale("discos", i):
            discos.append((a, al, k, "cores" if ano else "ano e cores"))
        vistos.add(i)
    return artistas, discos[:QUANTOS]


def saude(ultimo_scrobble, ultimo_dia, imprensa, hoje):
    """Avisos sobre o que deveria rodar sozinho. Lista vazia quer dizer que está tudo andando."""
    avisos = []
    dia = datetime.strptime(ultimo_dia, "%d/%m/%Y").date() if ultimo_dia else date.min
    if (hoje - dia).days > 1:
        avisos.append(f"A importação não roda desde {ultimo_dia or 'sempre'}.")
    elif (hoje - ultimo_scrobble).days >= 7:
        avisos.append(f"A importação roda, mas nenhuma faixa chega desde {ultimo_scrobble:%d/%m/%Y}.")
    lido = date.fromisoformat(imprensa["lido"][:10]) if imprensa.get("lido") else date.min
    if (hoje - lido).days > 3:
        avisos.append("A leitura da imprensa está parada há mais de três dias.")
    if imprensa.get("falhas"):
        avisos.append("Fontes da imprensa que falharam na última leitura: " + ", ".join(map(str, imprensa["falhas"])) + ".")
    return avisos


def conferir(respostas, mapa, hoje):
    """Erros de preenchimento. Um só já impede a gravação, para nada entrar pela metade."""
    erros = []
    if set(respostas) - {"artistas", "discos", "discos_desconhecidos"}:
        erros.append("chave desconhecida nas respostas")
    for a, r in respostas.get("artistas", {}).items():
        if r is None or r == ["no"]:  # ruído para foco não tem década nem país
            continue
        if not isinstance(r, list) or len(r) != 3:
            erros.append(f"{a}: preciso de gênero, década e país")
            continue
        g, decada, pais = r
        if g not in mapa["generos"]:
            erros.append(f"{a}: gênero {g!r} não existe")
        if not (isinstance(decada, str) and re.fullmatch(r"(19|20)\d0", decada) and int(decada) <= hoje.year):
            erros.append(f"{a}: década {decada!r} inválida")
        if pais not in PAISES:
            erros.append(f"{a}: país {pais!r} inválido")
    for d in respostas.get("discos", []):
        if len(d) != 4 or not all(isinstance(x, str) and x for x in d[:2]):
            erros.append(f"{d}: preciso de artista, disco, ano e cores")
        elif type(d[2]) is not int or not 1900 <= d[2] <= hoje.year:
            erros.append(f"{d[1]}: ano {d[2]!r} inválido")
        elif d[3] and not CORES.fullmatch(d[3]):
            erros.append(f"{d[1]}: cores {d[3]!r} fora do formato '#rrggbb #rrggbb #rrggbb'")
    return erros


def preencher(respostas, mapa, discos, sem, hoje):
    """Aplica as respostas às tabelas, sem trocar nada que já exista. Devolve quantos artistas e discos mudaram."""
    com, na, nd = {a.casefold() for a in mapa["artistas"]}, 0, 0
    for a, r in respostas.get("artistas", {}).items():
        if a.casefold() in com:
            continue
        if r is None:
            sem.setdefault("artistas", {})[a] = hoje.isoformat()
        else:
            mapa["artistas"][a] = dict(zip(("g", "decada", "pais"), r))
            sem.get("artistas", {}).pop(a, None)
            na += 1
    onde = {chave_do_disco(d[0], d[1]): d for d in discos}
    for a, al, ano, cores in respostas.get("discos", []):
        i = chave_do_disco(a, al)
        if i not in onde:
            onde[i] = [a, al, ano, cores]
            discos.append(onde[i])
            nd += 1
        elif cores and not onde[i][3]:
            onde[i][3] = cores
            nd += 1
        if onde[i][3]:
            sem.get("discos", {}).pop(i, None)
        else:
            sem.setdefault("discos", {})[i] = hoje.isoformat()
    for a, al in respostas.get("discos_desconhecidos", []):
        sem.setdefault("discos", {})[chave_do_disco(a, al)] = hoje.isoformat()
    return na, nd


def texto_generos(mapa):
    linha = lambda d: ",\n".join(f"{json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}" for k, v in d)
    artistas = sorted(mapa["artistas"].items(), key=lambda x: x[0].casefold())
    return (f'{{\n"familias": {json.dumps(mapa["familias"], ensure_ascii=False)},\n"generos": {{\n{linha(mapa["generos"].items())}\n}},\n'
            f'"artistas": {{\n{linha(artistas)}\n}}\n}}\n')


def texto_discos(discos):
    return "[\n" + ",\n".join(json.dumps(d, ensure_ascii=False) for d in discos) + "\n]\n"


def main():
    hoje = datetime.now(FUSO).date()
    mapa, discos, sem = ler(GENEROS, {}), ler(DISCOS, []), ler(SEM_RESPOSTA, {})
    if sys.argv[1:2] == ["preencher"]:
        respostas = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
        erros = conferir(respostas, mapa, hoje)
        if erros:
            sys.exit("Nada foi gravado. Corrija:\n- " + "\n- ".join(erros))
        na, nd = preencher(respostas, mapa, discos, sem, hoje)
        gravar_texto(GENEROS, texto_generos(mapa))
        gravar_texto(DISCOS, texto_discos(discos))
        gravar_texto(SEM_RESPOSTA, json.dumps(sem, ensure_ascii=False, indent=0, sort_keys=True) + "\n")
        print(f"Gravado: {na} artistas e {nd} discos.")
        return
    ss = [s for s in preparar(ler_scrobbles(), mapa) if not s.ruido]
    fichas = Fichas(discos, ler(LISTAS, []), {a: int(x["decada"]) for a, x in mapa["artistas"].items() if x.get("decada")})
    avisos = saude(ss[-1].dia, ULTIMO_DIA.read_text().strip() if ULTIMO_DIA.exists() else "", ler(IMPRENSA, {}), hoje)
    print("SAÚDE\n" + ("\n".join(f"- {x}" for x in avisos) or "Tudo andando."))
    artistas, ds = faltam(ss, mapa, fichas, sem, hoje)
    if artistas:
        print("\nGÊNEROS: " + "; ".join(f"{k} = {v['nome']}" for k, v in mapa["generos"].items()) + f"\nPAÍSES: {'; '.join(PAISES)}")
        print("\nARTISTAS SEM GÊNERO (nome | vezes | exemplos)\n" + "\n".join(f"{a} | {k} | {'; '.join(e)}" for a, k, e in artistas))
    if ds:
        print("\nDISCOS INCOMPLETOS (artista | disco | vezes | falta)\n" + "\n".join(" | ".join(map(str, d)) for d in ds))
    if not artistas and not ds:
        print("\nNada a completar.")


if __name__ == "__main__":
    main()
