# Meus scrobbles

Guarda o que eu ouço no Spotify e calcula as estatísticas do app.

- `scripts/spotify.py` busca as últimas faixas a cada duas horas e guarda em `dados/scrobbles.csv`.
- `scripts/calcular.py` gera `site/dados.json`, que o app lê. Não vai para o git: é refeito a cada rodada.
- `site/` é o app, publicado no GitHub Pages a cada importação. Funciona sem internet depois de aberto uma vez.
- `scripts/importar_csv.py` carrega um CSV exportado do Last.fm.
- `scripts/conferir.py` compara as contas com a página feita do Last.fm em 12/11/2026.
- `dados/generos.json` guarda o gênero, a década e o país de cada artista.

## De onde vêm as recomendações

Nenhuma é escolhida por IA. São duas fontes, cruzadas com o histórico por contagem:

- **Imprensa.** `scripts/imprensa.py` lê uma vez por dia os feeds de 14 revistas, blogs e canais (a lista está no começo do arquivo) e anota quais artistas do histórico cada texto cita. Guarda só título, autor, data, link e nomes citados em `dados/imprensa.json`. O app mostra as resenhas de artistas desconhecidos que citam artistas conhecidos e leva ao texto original.
- **Críticos.** `dados/listas.json` tem sete listas publicadas, com fonte, ano e link. `scripts/curadoria.py` marca o que já foi ouvido e, toda segunda-feira, sorteia cinco discos que faltam.

Para incluir outra revista ou canal, basta acrescentar uma linha em `FEEDS`.

## O visual

Cada tela segue uma tradição de capas de disco: cartaz psicodélico (Início), selo Elenco (Rankings), *Unknown Pleasures* (História), faixas dos anos 70 (Gêneros) e fanzine punk (Descobrir). Os desenhos são feitos com os dados. As fontes, todas livres, são Archivo, Climate Crisis, Monoton, Caprasimo, Ultra e Courier Prime.

A fonte era para ser o Last.fm, mas desde 1/12/2026 a chave da API dele exige assinatura Pro.

## Conectar o Spotify

1. Guardar o segredo `SPOTIFY_CLIENT_SECRET` em **Settings → Secrets and variables → Actions**.
2. Abrir o link de autorização e aceitar. O navegador termina numa página que não abre: é o esperado.
3. Copiar o endereço dessa página e colar em **Actions → Importar do Spotify → Run workflow**.

## Testes

    python3 -m unittest discover -s testes
