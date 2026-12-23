"""Trava da manutenção semanal: nessa sessão, só passa o que a manutenção precisa.

O Claude Code chama este arquivo antes de cada ferramenta (.claude/settings.json). Se o pedido que
abriu a sessão não traz a frase MODO TRAVADO, nada muda. Se traz, só passam os dois comandos de
scripts/manutencao.py, a escrita do arquivo de respostas, leitura e busca na web. O resto é recusado.
"""
import json
import re
import sys
from pathlib import Path

FRASE = "MODO TRAVADO"
REPO = Path(__file__).resolve().parent.parent
RESPOSTAS = Path("/tmp/respostas.json")
MARCA = Path("/tmp/.trava-meus-scrobbles")  # scripts/manutencao.py só envia se ela for recente
LIVRES = {"ToolSearch", "WebSearch", "PushNotification", "WrapUp", "TodoWrite", "TaskCreate", "TaskUpdate", "TaskList", "TaskGet"}
COMANDO = re.compile(r"(cd \S*meus-scrobbles/? && )?python3 (\./)?scripts/manutencao\.py( enviar)?( 2>&1)?")
AJUDA = ("Esta é a manutenção travada. Só são aceitos os comandos `python3 scripts/manutencao.py` e "
         f"`python3 scripts/manutencao.py enviar`, sem nada junto, e escrever em {RESPOSTAS}. "
         "Não procure outro caminho: se isso não basta, termine com o relatório dizendo o que parou.")


def travada(transcricao):
    """O pedido que abriu a sessão vem antes da primeira resposta."""
    with open(transcricao, encoding="utf-8") as f:
        for linha in f:
            try:
                d = json.loads(linha)
            except ValueError:
                continue
            if d.get("type") == "assistant":
                return False
            if d.get("type") == "user":
                m = (d.get("message") or {}).get("content") or ""
                if FRASE in (m if isinstance(m, str) else " ".join(x.get("text") or "" for x in m if isinstance(x, dict))):
                    return True
    return False


def pode(ferramenta, dados):
    if dados.get("_host"):  # nunca no computador de ninguém
        return False
    if ferramenta in LIVRES or ferramenta in ("Grep", "Glob"):
        return True
    if ferramenta == "Bash":
        return bool(COMANDO.fullmatch(dados.get("command", "").strip()))
    alvo = Path(dados.get("file_path") or "/").resolve()
    if ferramenta in ("Write", "Edit"):
        return alvo == RESPOSTAS
    if ferramenta == "Read":
        return alvo == RESPOSTAS or (REPO in alvo.parents and alvo.suffix != ".enc")
    return False


def main():
    d = json.load(sys.stdin)
    if not travada(d["transcript_path"]):
        return
    try:
        MARCA.touch()
        passa = pode(d.get("tool_name", ""), d.get("tool_input") or {})
    except Exception:  # na dúvida, travada
        passa = False
    if not passa:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                                                 "permissionDecisionReason": AJUDA}}, ensure_ascii=False))


if __name__ == "__main__":
    main()
