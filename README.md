# Meus scrobbles

Guarda o que eu ouço no Spotify e calcula as estatísticas do app.

- `scripts/arrumar.py` conserta, só na hora das contas, o que o Last.fm registrou torto: faixas marcadas em dobro, artistas com duas grafias, discos homônimos e nomes de edição. As várias edições de um disco e as versões remasterizadas de uma gravação contam juntas. Um disco que o Spotify divide entre dois artistas, como o *Clube da Esquina*, volta a ser um só, e as faixas creditadas a um músico em vez da banda voltam para a banda. O CSV fica como veio.
- `scripts/spotify.py` busca as últimas faixas a cada hora e guarda em `dados/scrobbles.csv`.
- `scripts/calcular.py` gera `site/dados.json`, que o app lê. Não vai para o git: é refeito a cada rodada.
- `site/` é o app, publicado no GitHub Pages a cada importação. Funciona sem internet depois de aberto uma vez. O código está em quatro arquivos: `comum.js` tem o que todas as telas usam, `som.js` tem os sons, `disco.js` tem o disco, o encarte, a busca e a cera, e `telas.js` tem as telas.
- `site/diario.json`, feito junto, tem o que tocou em cada dia. É dele que saem os encartes, a busca, a cera dos discos, os artistas acesos na espiral e os relatórios, tudo contado no próprio aparelho.
- `scripts/importar_csv.py` carrega um CSV exportado do Last.fm.
- `scripts/conferir.py` compara as contas com a página feita do Last.fm em 12/11/2026.
- `dados/generos.json` guarda o gênero, a década e o país de cada artista.

## De onde vêm as recomendações

Nenhuma é escolhida por IA. São duas fontes, cruzadas com o histórico por contagem:

- **Imprensa.** `scripts/imprensa.py` lê uma vez por dia os feeds de 14 revistas, blogs e canais (a lista está no começo do arquivo) e anota quais artistas do histórico cada texto cita. Guarda só título, autor, data, link e nomes citados em `dados/imprensa.json`. O app mostra as resenhas de artistas desconhecidos que citam artistas conhecidos e leva ao texto original. Fantano e Régis Tadeu têm estação própria no rádio, citem ou não alguém do histórico (`CATIVOS`, em `scripts/curadoria.py`).
- **Críticos.** `dados/listas.json` tem sete listas publicadas, com fonte, ano e link. `scripts/curadoria.py` marca o que já foi ouvido e, toda segunda-feira, sorteia cinco discos que faltam.

Para incluir outra revista ou canal, basta acrescentar uma linha em `FEEDS`.

## O que roda sozinho

- **De hora em hora**, no GitHub: importa as faixas novas, refaz as contas e publica o app. Uma vez por dia, lê também a imprensa. Não usa IA.
- **Uma vez por semana**, uma tarefa agendada do Claude faz a manutenção: completa gênero, década e país de artistas novos, ano e cores de discos novos, e avisa se algo parou. Não recomenda nada. O que ela não sabe fica em `dados/sem-resposta.json` por seis meses.

### A trava da rotina semanal

A rotina só responde perguntas; quem mexe nos arquivos são os scripts. Três camadas garantem isso:

1. **Na sessão.** O pedido da tarefa agendada começa com `MODO TRAVADO`. Com essa frase, `.claude/trava.py` recusa tudo, menos `python3 scripts/manutencao.py`, `python3 scripts/manutencao.py enviar` e a escrita de `/tmp/respostas.json`. Sem a frase ou sem a trava, o envio não funciona. Outras sessões não são afetadas.
2. **No envio.** `scripts/manutencao.py` só aceita respostas para o que perguntou, no formato certo, sem trocar nada que já exista. Ele grava numa cópia limpa do GitHub, roda os testes e só então envia.
3. **No GitHub.** Antes de cada publicação, `scripts/vigia.py` olha os últimos 60 envios. Se um commit "Rotina semanal" mexeu onde não devia, ou se qualquer commit apagou ou alterou linhas do histórico, ele desfaz sozinho e a rodada fica vermelha. Para trocar o histórico de propósito, a mensagem do commit precisa dizer "Troca do histórico".

## O visual

Cada tela é um aparelho de som, no estilo dos rádios e toca-discos da Braun dos anos 60: toca-discos (Início), prateleira de lombadas (Rankings), sulco de vinil (História), tocador de CD (Gêneros), rádio (Descobrir) e CDs empilhados, vistos de cima (Relatórios), que no relatório de um ano dão lugar a meio vinil, com um risco por dia. Um toque num disco ou num artista, em qualquer tela, abre o encarte dele. A contracapa, no fim do Início, explica o resto. A fonte, livre, é a Schibsted Grotesk.

O ícone é um recorte do Rei Carmesim, que Barry Godber pintou para a parte de dentro da capa de *In the Court of the Crimson King*, do King Crimson (1969). Os direitos são de seus titulares.

As capas não são baixadas nem imitadas: entram só como cor. `dados/discos.json` tem uma linha por disco, com artista, disco, ano e três cores que lembram a capa (fundo, segunda cor e filete). Um disco sem cores fica branco. De 1990 em diante, o disco aparece como CD.

Nada pode mudar de lugar quando um texto muda de tamanho: todo texto que varia tem espaço reservado. `testes/pulos.js` confere isso e também se cada título cabe na linha. Em janelas de 1000 pixels ou mais, o app muda de desenho: menu na lateral, aparelho na metade esquerda, listas na direita e os discos dos Rankings em pé. Esse limite está em `estilo.css` e em `larga()`, no `comum.js`, e `testes/computador.js` confere o desenho em cinco tamanhos.

### Os sons

Cada aparelho tem o seu: a agulha que pousa, o chiado do vinil, os dentes do dial, o rádio fora da estação, o disco saindo da capa, o CD procurando a faixa, os sulcos da espiral e os botões. O navegador faz todos na hora, em `som.js`, e nenhum arquivo é baixado. Vêm ligados, mas o navegador só deixa soar depois do primeiro toque na tela. O botão no toca-discos liga e desliga, e o aparelho lembra. O estalo mais forte do vinil volta a cada 3,33 segundos, que é o giro a 18 rpm, e na espiral o mês com mais faixas soa mais forte. `testes/som.js` mede o que sai em cada gesto.

### O que está riscado na cera

Muitos vinis trazem um recado riscado à mão entre o último sulco e o selo ([a história desse costume](https://www.thevinylfactory.com/features/secret-history-messages-etched-runout-groove)). No app, esse lugar tem o dia em que o disco chegou ao histórico e a primeira faixa que tocou, ou um recado meu, que fica só no aparelho. Seis discos trazem o recado das prensagens originais:

- dos Smiths, *The Queen Is Dead* ([Radio X](https://www.radiox.co.uk/artists/the-smiths/40-things-you-didnt-know-about-the-queen-is-dead/)), *Hatful of Hollow* ([Wikipedia](https://en.wikipedia.org/wiki/Hatful_of_Hollow)), *Meat Is Murder* ([Shortlist](https://www.shortlist.com/news/20-things-you-probably-didnt-know-about-meat-is-murder)) e *Strangeways, Here We Come* ([Morrissey-solo](https://www.morrissey-solo.com/wiki/Strangeways,_Here_We_Come));
- do Clash, *London Calling* ([The Vinyl Factory](https://www.thevinylfactory.com/features/secret-history-messages-etched-runout-groove));
- do Led Zeppelin, *Led Zeppelin III* ([Louder](https://www.loudersound.com/features/25-things-you-didn-t-know-about-led-zeppelin-iii)).

Eles estão em `CERA`, no `disco.js`.

"Disco é cultura", na contracapa, vinha impresso nos discos brasileiros depois que uma lei de 1969 deixou as gravadoras abaterem do ICM os direitos pagos a autores e artistas nacionais ([Lei Complementar nº 4](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp04.htm), [estudo da FGV](https://repositorio.fgv.br/items/d1cec044-40b2-437d-a915-2544e9fd319e)).

### De onde vem o histórico

A fonte era para ser o Last.fm, mas desde 1/12/2026 a chave da API dele exige assinatura Pro.

## Conectar o Spotify

1. Guardar o segredo `SPOTIFY_CLIENT_SECRET` em **Settings → Secrets and variables → Actions**.
2. Abrir o link de autorização e aceitar. O navegador termina numa página que não abre: é o esperado.
3. Copiar o endereço dessa página e colar em **Actions → Importar do Spotify → Run workflow**.

## Testes

    python3 -m unittest discover -s testes
    node testes/pulos.js 390
    node testes/novidades.js 390
    node testes/computador.js
