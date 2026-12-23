"""Manutenção semanal: diz o que falta completar e grava as respostas, com conferência.

    python3 scripts/manutencao.py                     mostra a saúde do app e as pendências
    python3 scripts/manutencao.py enviar              confere /tmp/respostas.json, testa, grava e publica
    python3 scripts/manutencao.py preencher ARQUIVO   só grava nesta cópia, para conferir à mão

`enviar` é da rotina semanal e só funciona com a trava ligada (.claude/trava.py). Ele trabalha numa
cópia limpa do GitHub: o que tiver sido mexido nesta pasta não vai junto.

O que é conta fica aqui; quem responde só precisa saber de música. Formato das respostas:

    {"artistas": {"Nome": ["código do gênero", "década", "país"], "Outro": null, "Ruído": ["no"]},
     "discos": [["Artista", "Disco", 1973, "#fundo #segunda #filete"], ["Artista", "Disco", 1980, ""]],
     "discos_desconhecidos": [["Artista", "Disco"]]}

`null`, cores vazias e discos desconhecidos querem dizer "não sei": a pergunta só volta em seis meses.
Todo item pendente precisa de resposta, só valem itens pendentes, e nada já preenchido é trocado.
"""
import json
import re
import subprocess
import sys
import time
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from arrumar import historico
from calcular import FUSO, preparar
from comum import DISCOS, FONTES, GENEROS, IMPRENSA, LISTAS, RAIZ, gravar_texto, ler_scrobbles
from curadoria import chave
from discos import Fichas, estante, identidade
from imprensa import FEEDS
from vigia import DISCOS as T_DISCOS, GENEROS as T_GENEROS, MANUTENCAO, SEM as T_SEM, git

SEM_RESPOSTA = RAIZ / "dados" / "sem-resposta.json"
ULTIMO_DIA = RAIZ / "dados" / "ultimo-dia.txt"
ESPERA = timedelta(days=180)
QUANTOS = 40  # de cada tipo, por semana
PARADAS = {"Discoteca Básica"}  # canal que já estava parado quando a lista foi feita
PAISES = ("Brasil", "EUA e Canadá", "Reino Unido", "Outros países")
# Marcar como ruído tira o artista dos rankings, então o nome ou as faixas precisam dizer que é ruído.
SOM = re.compile(r"noise|ru[ií]do|\b(sleep|sono|dormir|rain|chuva|focus|foco|relax\w*|medita\w*|asmr|ocean|oceano|waves|ondas|nature|natureza|hz)\b", re.I)
RESPOSTAS = Path("/tmp/respostas.json")
MARCA = Path("/tmp/.trava-meus-scrobbles")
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


def saude(ultimo_scrobble, ultimo_dia, imprensa, hoje, perda=None):
    """Avisos sobre o que deveria rodar sozinho. Lista vazia quer dizer que está tudo andando."""
    avisos = []
    dia = datetime.strptime(ultimo_dia, "%d/%m/%Y").date() if ultimo_dia else date.min
    if (hoje - dia).days > 1:
        avisos.append(f"A importação não roda desde {ultimo_dia or 'sempre'}.")
    elif (hoje - ultimo_scrobble).days >= 7:
        avisos.append(f"A importação roda, mas nenhuma faixa chega desde {ultimo_scrobble:%d/%m/%Y}.")
    if perda and (hoje - date.fromisoformat(perda)).days <= 7:
        avisos.append(f"Em {date.fromisoformat(perda):%d/%m} podem ter faltado faixas: tocaram mais de 50 entre duas importações.")
    lido = date.fromisoformat(imprensa["lido"][:10]) if imprensa.get("lido") else date.min
    if (hoje - lido).days > 3:
        avisos.append("A leitura da imprensa está parada há mais de três dias.")
    if imprensa.get("falhas"):
        avisos.append("Fontes da imprensa que falharam na última leitura: " + ", ".join(map(str, imprensa["falhas"])) + ".")
    if (hoje - lido).days <= 3:
        mudas = sorted({f[0] for f in FEEDS} - {i["f"] for i in imprensa.get("itens", [])} - PARADAS)
        if mudas:
            avisos.append("Fontes da imprensa sem nenhum texto há 60 dias: " + ", ".join(mudas) + ".")
    return avisos


def conferir(respostas, mapa, hoje, artistas, discos, fichas):
    """Erros de preenchimento, dadas as pendências. Um só já impede a gravação, para nada entrar pela metade."""
    if not isinstance(respostas, dict) or set(respostas) - {"artistas", "discos", "discos_desconhecidos"}:
        return ["o arquivo só pode ter as chaves artistas, discos e discos_desconhecidos"]
    erros, exemplos, decadas = [], {a: " ".join([a, *e]) for a, _, e in artistas}, dict(fichas.decada)
    dados = respostas.get("artistas", {})
    for a, r in dados.items():
        if a not in exemplos:
            erros.append(f"{a}: não está na lista de artistas pendentes (o nome precisa ser idêntico)")
        elif r == ["no"]:  # ruído para foco não tem década nem país
            if not SOM.search(exemplos[a]):
                erros.append(f"{a}: nada no nome ou nas faixas diz que é ruído; se não souber quem é, use null")
        elif r is not None and (not isinstance(r, list) or len(r) != 3):
            erros.append(f"{a}: preciso de gênero, década e país")
        elif r is not None:
            g, decada, pais = r
            if g not in mapa["generos"] or g == "no":
                erros.append(f"{a}: gênero {g!r} não existe")
            if not (isinstance(decada, str) and re.fullmatch(r"(19|20)\d0", decada) and int(decada) <= hoje.year):
                erros.append(f"{a}: década {decada!r} inválida")
            else:
                decadas[chave(a)] = int(decada)
            if pais not in PAISES:
                erros.append(f"{a}: país {pais!r} inválido")
    pendentes, vistos = {chave_do_disco(a, al): (a, al) for a, al, *_ in discos}, set()
    for d in [*respostas.get("discos", []), *respostas.get("discos_desconhecidos", [])]:
        if not isinstance(d, list) or len(d) not in (2, 4) or not all(isinstance(x, str) and x for x in d[:2]):
            erros.append(f"{d}: preciso de artista, disco, ano e cores")
            continue
        i, nome = chave_do_disco(*d[:2]), f"{d[0]} - {d[1]}"
        if i not in pendentes or i in vistos:
            erros.append(f"{nome}: " + ("aparece duas vezes" if i in vistos else "não está na lista de discos pendentes"))
        vistos.add(i)
        if len(d) == 2:
            continue
        ano, conhecido, decada = d[2], fichas.ano(*d[:2]), decadas.get(chave(d[0]))
        if type(ano) is not int or not 1900 <= ano <= hoje.year:
            erros.append(f"{nome}: ano {ano!r} inválido")
        elif conhecido and ano != conhecido:
            erros.append(f"{nome}: o ano já é conhecido, {conhecido}")
        elif decada and ano < decada:
            erros.append(f"{nome}: {ano} é antes de o artista começar a gravar ({decada}); se não tiver certeza, ponha em discos_desconhecidos")
        if d[3] and not (isinstance(d[3], str) and CORES.fullmatch(d[3])):
            erros.append(f"{nome}: cores {d[3]!r} fora do formato '#rrggbb #rrggbb #rrggbb'")
        elif d[3] and len(set(d[3].split())) == 1:
            erros.append(f"{nome}: três cores iguais; se não lembra da capa, deixe \"\"")
    erros += [f"{a}: ficou sem resposta" for a in exemplos if a not in dados]
    erros += [f"{a} - {al}: ficou sem resposta" for i, (a, al) in pendentes.items() if i not in vistos]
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


def rodadas():
    """As últimas execuções no GitHub: [(quando, se deu certo, endereço)], da mais nova à mais velha."""
    r = subprocess.run(["gh", "api", "repos/velyseu/meus-scrobbles/actions/runs?status=completed&per_page=10", "--jq",
                        '.workflow_runs[]|"\\(.updated_at) \\(.conclusion) \\(.html_url)"'], capture_output=True, text=True, timeout=60)
    linhas = [x.split() for x in r.stdout.splitlines()] if not r.returncode else []
    return [(datetime.fromisoformat(q.replace("Z", "+00:00")), c, u) for q, c, u in linhas if c != "cancelled"]


def saude_do_github(rs, agora):
    if not rs:
        return ["Não consegui ver as rodadas do GitHub."]
    if agora - rs[0][0] > timedelta(hours=12):
        return [f"O GitHub não roda nada desde {rs[0][0].astimezone(FUSO):%d/%m às %Hh%M}: os agendamentos podem ter sido desligados."]
    if all(c != "success" for _, c, _ in rs[:2]):
        return [f"As duas últimas rodadas do GitHub falharam. Detalhes: {rs[0][2]}"]
    return []


def enviar():
    """Confere, testa e publica as respostas numa cópia limpa, onde só os três arquivos de dados podem mudar."""
    if not MARCA.exists() or time.time() - MARCA.stat().st_mtime > 300:
        sys.exit("A trava da rotina não está ligada, então nada será enviado. Não tente de outro jeito: relate isso e pare.")
    if not RESPOSTAS.exists():
        sys.exit(f"Falta escrever {RESPOSTAS}.")
    roda = lambda *a: subprocess.run([sys.executable, *a], cwd=obra, capture_output=True, text=True)
    git("fetch", "-q", "origin", "main")
    with TemporaryDirectory() as tmp:
        obra = Path(tmp) / "obra"
        git("worktree", "add", "-q", "--detach", str(obra), "origin/main")
        try:
            r = roda("scripts/manutencao.py", "preencher", str(RESPOSTAS))
            if r.returncode:
                sys.exit(r.stderr.strip()[:3000])
            for a in (("-m", "unittest", "discover", "-s", "testes"), ("scripts/conferir.py",), ("scripts/calcular.py",)):
                t = roda(*a)
                if t.returncode or (a[0].endswith("conferir.py") and "Tudo confere." not in t.stdout):
                    sys.exit(f"Nada foi enviado: {a[-1]} acusou um problema. Relate isso e pare.\n{(t.stderr or t.stdout)[-600:]}")
            mudou = {x[3:] for x in git("status", "--porcelain", onde=obra).splitlines()}
            if mudou - {T_GENEROS, T_DISCOS, T_SEM}:
                sys.exit(f"Nada foi enviado: mudaram arquivos que não deviam ({', '.join(sorted(mudou))}).")
            if not mudou:
                return print("Nada mudou, nada a enviar.")
            git("add", *sorted(mudou), onde=obra)
            git("commit", "-q", "-m", MANUTENCAO + r.stdout.strip().split("\n")[0], onde=obra)
            for n in range(3):  # a importação pode ter enviado algo no meio do caminho
                try:
                    git("push", "-q", "origin", "HEAD:main", onde=obra)
                    break
                except RuntimeError:
                    if n == 2:
                        raise
                    git("fetch", "-q", "origin", "main", onde=obra)
                    git("rebase", "-q", "origin/main", onde=obra)
        finally:
            git("worktree", "remove", "--force", str(obra))
    print(r.stdout.strip() + "\nEnviado. O GitHub confere e publica sozinho.")


def main():
    hoje = datetime.now(FUSO).date()
    if sys.argv[1:] == ["enviar"]:
        return enviar()
    if sys.argv[1:] and (sys.argv[1] != "preencher" or len(sys.argv) != 3):
        sys.exit(__doc__)
    mapa, discos, sem = ler(GENEROS, {}), ler(DISCOS, []), ler(SEM_RESPOSTA, {})
    ss = [s for s in preparar(historico()[0], mapa) if not s.ruido]
    fichas = Fichas(discos, ler(LISTAS, []), {a: int(x["decada"]) for a, x in mapa["artistas"].items() if x.get("decada")})
    artistas, ds = faltam(ss, mapa, fichas, sem, hoje)
    if sys.argv[1:]:
        try:
            respostas = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
        except ValueError as e:
            sys.exit(f"Nada foi gravado. O arquivo não é um JSON válido: {e}")
        erros = conferir(respostas, mapa, hoje, artistas, ds, fichas)
        if erros:
            sys.exit("Nada foi gravado. Corrija:\n- " + "\n- ".join(erros))
        na, nd = preencher(respostas, mapa, discos, sem, hoje)
        gravar_texto(GENEROS, texto_generos(mapa))
        gravar_texto(DISCOS, texto_discos(discos))
        gravar_texto(SEM_RESPOSTA, json.dumps(sem, ensure_ascii=False, indent=0, sort_keys=True) + "\n")
        print(f"{na} artistas e {nd} discos")
        for a, r in respostas.get("artistas", {}).items():
            print(f"- {a}: " + ("sem resposta" if r is None else ", ".join([mapa["generos"][r[0]]["nome"], *r[1:]])))
        return
    avisos = saude_do_github(rodadas(), datetime.now(FUSO)) + saude(
        ss[-1].dia, ULTIMO_DIA.read_text().strip() if ULTIMO_DIA.exists() else "", ler(IMPRENSA, {}), hoje, ler(FONTES, {}).get("perda"))
    print("SAÚDE\n" + ("\n".join(f"- {x}" for x in avisos) or "Tudo andando."))
    if artistas:
        print("\nGÊNEROS: " + "; ".join(f"{k} = {v['nome']}" for k, v in mapa["generos"].items()) + f"\nPAÍSES: {'; '.join(PAISES)}")
        print("\nARTISTAS SEM GÊNERO (nome | vezes | exemplos)\n" + "\n".join(f"{a} | {k} | {'; '.join(e)}" for a, k, e in artistas))
    if ds:
        print("\nDISCOS INCOMPLETOS (artista | disco | vezes | falta)\n" + "\n".join(
            f"{a} | {al} | {k} | " + (f"cores (é de {fichas.ano(a, al)})" if falta == "cores" else falta) for a, al, k, falta in ds))
    if not artistas and not ds:
        print("\nNada a completar.")


if __name__ == "__main__":
    main()
