# Meus scrobbles

Importa meu histórico do Last.fm toda madrugada e calcula as estatísticas do app.

- `scripts/importar.py` busca o que há de novo e guarda em `dados/scrobbles.csv`.
- `scripts/calcular.py` gera `site/dados.json`, que o app lê. Não vai para o git: é refeito a cada rodada.
- `scripts/conferir.py` compara as contas com a página feita em 12/11/2026.
- `dados/generos.json` guarda o gênero de cada artista e as indicações.

## Primeira rodada

1. Em **Settings → Secrets and variables → Actions**, criar o segredo `LASTFM_API_KEY`.
2. Em **Actions → Importação da madrugada → Run workflow**, marcar a opção de rebuscar tudo.
3. Ao terminar, abrir a rodada: o resumo mostra a comparação com novembro.

Depois disso, roda sozinho por volta das 4h17.

## Testes

    python3 -m unittest discover -s testes
