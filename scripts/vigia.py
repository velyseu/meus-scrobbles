"""Confere no GitHub, antes de publicar, os últimos envios. Se um deles estragou algo, desfaz e avisa.

- Commits da manutenção semanal só podem completar as tabelas de gêneros e discos.
- O histórico só cresce: nenhum commit pode apagar ou alterar uma linha de dados/scrobbles.csv,
  a não ser que a mensagem diga "Troca do histórico" (reimportação do arquivo do Last.fm).
"""
import json
import re
import subprocess
import sys

from comum import RAIZ

MANUTENCAO = "Rotina semanal: "  # começo do título dos commits que scripts/manutencao.py faz
TROCA = "Troca do histórico"
GENEROS, DISCOS, SEM, HISTORICO = "dados/generos.json", "dados/discos.json", "dados/sem-resposta.json", "dados/scrobbles.csv"
QUANTOS = 60


def git(*args, onde=RAIZ):
    r = subprocess.run(["git", "-c", "core.quotepath=off", *args], cwd=onde, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f"git {args[0]}: {r.stderr.strip()[-300:]}")
    return r.stdout


def so_completa(antes, depois):
    """Problemas ao passar de um conjunto de tabelas a outro; completar o que estava vazio não é problema."""
    erros = []
    a, d = json.loads(antes[GENEROS]), json.loads(depois[GENEROS])
    if (a["familias"], a["generos"]) != (d["familias"], d["generos"]):
        erros.append("mexeu na lista de gêneros")
    erros += [f"trocou os dados de {x}" for x, v in a["artistas"].items() if d["artistas"].get(x) != v]
    novos = {(x[0], x[1]): x for x in json.loads(depois[DISCOS])}
    for x in json.loads(antes[DISCOS]):
        y = novos.get((x[0], x[1]))
        if y != x and not (y and y[2] == x[2] and not x[3]):
            erros.append(f"trocou os dados de {x[0]} - {x[1]}")
    return erros


def problemas(c, titulo, mensagem, onde=RAIZ):
    arquivos = set(git("diff-tree", "--no-commit-id", "--name-only", "-r", c, onde=onde).split("\n")) - {""}
    ler = lambda rev, f: git("show", f"{rev}:{f}", onde=onde) if git("ls-tree", rev, f, onde=onde) else ""
    erros = []
    if titulo.startswith(MANUTENCAO):
        fora = arquivos - {GENEROS, DISCOS, SEM}
        if fora:
            erros.append("mexeu em " + ", ".join(sorted(fora)))
        erros += so_completa(*({f: ler(rev, f) for f in (GENEROS, DISCOS)} for rev in (f"{c}^", c)))
    if HISTORICO in arquivos and TROCA not in mensagem:
        perdidas = set(ler(f"{c}^", HISTORICO).split("\n")) - set(ler(c, HISTORICO).split("\n"))
        if perdidas:
            erros.append(f"apagou ou alterou {len(perdidas)} linhas do histórico")
    return erros


def ruins(onde=RAIZ):
    """Commits recentes com problema e ainda não desfeitos, do mais novo ao mais antigo."""
    saida, desfeitos = [], set()
    for bloco in git("log", f"-{QUANTOS}", "--no-merges", "--format=%H%x1f%P%x1f%B%x1e", onde=onde).split("\x1e"):
        if not bloco.strip():
            continue
        c, pai, mensagem = bloco.strip().split("\x1f")
        desfaz = re.findall(r"This reverts commit ([0-9a-f]{40})", mensagem)
        desfeitos |= set(desfaz)
        if desfaz or c in desfeitos or not pai or subprocess.run(["git", "cat-file", "-e", f"{pai}:scripts/vigia.py"], cwd=onde, capture_output=True).returncode:
            continue  # desfaz outro, já desfeito, de antes de existir a vigia, ou com o pai fora do que foi baixado
        erros = problemas(c, mensagem.split("\n")[0], mensagem, onde)
        if erros:
            saida.append((c, mensagem.split("\n")[0], erros))
    return saida


def main():
    achados = ruins()
    if not achados:
        return print("Vigia: nada estranho nos últimos envios.")
    for c, titulo, erros in achados:
        print(f"::error::Desfazendo o commit {c[:7]} ({titulo}): {'; '.join(erros[:5])}")
        try:
            git("revert", "--no-edit", c)
        except RuntimeError as e:  # mexeram nas mesmas linhas depois: não dá para desfazer sozinho
            subprocess.run(["git", "revert", "--abort"], cwd=RAIZ)
            sys.exit(f"::error::Não consegui desfazer {c[:7]}; o app fica na versão anterior até alguém olhar. {e}")
    git("pull", "--rebase")
    git("push")
    sys.exit("Vigia: desfiz o que está acima. O app continua com a versão anterior, e a próxima rodada publica normalmente.")


if __name__ == "__main__":
    main()
