# Meus scrobbles

Guarda o que eu ouço no Spotify e calcula as estatísticas do app.

- `scripts/spotify.py` busca as últimas faixas a cada duas horas e guarda em `dados/scrobbles.csv`.
- `scripts/calcular.py` gera `site/dados.json`, que o app lê. Não vai para o git: é refeito a cada rodada.
- `site/` é o app, publicado no GitHub Pages a cada importação. Funciona sem internet depois de aberto uma vez.
- `scripts/importar_csv.py` carrega um CSV exportado do Last.fm.
- `scripts/conferir.py` compara as contas com a página feita do Last.fm em 12/11/2026.
- `dados/generos.json` guarda o gênero de cada artista e as indicações.

A fonte era para ser o Last.fm, mas desde 1/12/2026 a chave da API dele exige assinatura Pro.

## Conectar o Spotify

1. Guardar o segredo `SPOTIFY_CLIENT_SECRET` em **Settings → Secrets and variables → Actions**.
2. Abrir o link de autorização e aceitar. O navegador termina numa página que não abre: é o esperado.
3. Copiar o endereço dessa página e colar em **Actions → Importar do Spotify → Run workflow**.

## Testes

    python3 -m unittest discover -s testes
