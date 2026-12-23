// node testes/pulos.js [largura]: percorre todos os estados de cada tela e acusa o que muda de lugar e o título que não cabe.
// Precisa do Playwright e do site/dados.json, feito por scripts/calcular.py.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const B = path.join(__dirname, '..', 'site'), W = +(process.argv[2] || 390);
const tipo = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
(async () => {
  const s = http.createServer((q, r) => { const f = path.join(B, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': tipo[path.extname(f)] || 'application/octet-stream' }); r.end(d || ''); }); }).listen(0);
  const b = await chromium.launch(); let ruim = 0;
  const casos = {
    relatorios: async (cada) => { while (!$('#rl ol')) await new Promise(r => setTimeout(r, 50)); for (const m of ['semana', 'ano', 'tudo', 'datas', 'mes']) { $(`[data-rel=modo] [data-v=${m}]`).click(); for (let k = 0; k < 6; k++) { for (const t of ['artists', 'tracks', 'albums']) for (const n of [5, 50]) { $(`[data-rel=tipo] [data-v=${t}]`).click(); $(`[data-rel=n] [data-v="${n}"]`).click(); await cada([m, k, t, n].join(' ')); } const b = $('#rq button:not(:disabled)'); if (!b) break; b.click(); } } },
    rankings: async (cada) => { for (const t of ['artists', 'tracks', 'albums']) for (const p of ['ult30', ...Object.keys(D.years)]) { $(`[data-v="${t}"]`).click(); $(`[data-v="${p}"]`).click(); await cada(t + ' ' + p); } },
    inicio: async (cada) => { await abrirDiario(); for (let k = D.semanas.length - 1; k > 0; k--) { $('[data-passo="-1"]').click(); await cada('semana ' + k); } },
    historia: async (cada) => { const c = $('#agM'); await abrirDiario(); await cada('sem artista'); $('[data-luz]').click(); await new Promise(r => setTimeout(r, 200)); await cada('aceso'); for (let k = +c.max; k >= 0; k--) { c.value = k; c.dispatchEvent(new Event('input')); await cada('mês ' + k); } },
    generos: async (cada) => { for (let k = 0; k < D.macro.length; k++) { $('[data-salto="1"]').click(); await cada('família ' + k); } },
    descobrir: async (cada) => { const c = $('.est'); for (const b of c.children) { c.scrollLeft = b.offsetLeft + b.offsetWidth / 2 - c.clientWidth / 2; await cada(b.textContent); for (let k = 0; k < 8 && !$('#outra').disabled; k++) { $('#outra').click(); await cada(b.textContent + ' ' + k); } } },
  };
  await Promise.all(Object.entries(casos).map(async ([t, f]) => {
    const c = await b.newContext({ viewport: { width: W, height: 844 }, serviceWorkers: 'block' }), p = await c.newPage(), er = [];
    p.on('pageerror', e => er.push(e.message)); await p.goto(`http://localhost:${s.address().port}/#${t}`); await p.waitForSelector('h1', { state: 'attached' }); await p.waitForTimeout(300);
    const r = await p.evaluate(async src => {
      const espera = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), T = $('#tela');
      // tudo que tem lugar próprio na tela, menos o que gira de propósito, rola ou é lista que troca de itens
      // nos rankings e relatórios a lista muda de tamanho mesmo; o que não pode mexer é o que está acima dela
      const mede = () => [...T.querySelectorAll(location.hash === '#rankings' ? '.seletor,.seletor *' : '*')].filter(e => !e.closest('svg *,.roda,.fatias,#rl,#rq *,.fita *,.est *,#gs *,#gq *,.toque,#lamp *,#corpo') && !/^(B|SPAN|SMALL|I)$/.test(e.tagName)).map(e => { const r = e.getBoundingClientRect(); return [(e.id || e.className || e.tagName), Math.round(r.top), Math.round(r.height), Math.round(r.left), Math.round(r.width)].join(); });
      const a = mede(), pulos = new Set(), cortes = new Set(); let n = 0;
      await (0, eval)('(' + src + ')')(async nome => { await espera(); n++; const b = mede(); if (a.length !== b.length) pulos.add(`${nome}: ${a.length} peças viraram ${b.length}`); b.forEach((x, i) => x !== a[i] && pulos.add(`${nome}: ${a[i]} -> ${x}`)); for (const e of T.querySelectorAll('[style*=height]')) if (e.scrollHeight > e.clientHeight + 2) cortes.add(`${nome}: texto cortado em ${e.id}`); for (const e of T.querySelectorAll('h2[id], .um[id]')) if (e.clientWidth && e.scrollWidth > e.clientWidth + 1) cortes.add(`${nome}: não coube em ${e.id}`); });
      return { n, pulos: [...pulos].slice(0, 5), cortes: [...cortes].slice(0, 5) };
    }, f.toString());
    if (r.pulos.length || r.cortes.length || er.length) ruim = 1;
    console.log(t, r.n, 'estados', JSON.stringify([...r.pulos, ...r.cortes, ...er]));
  }));
  // a aba ativa fica em negrito, e as vizinhas não podem andar por causa disso
  const p = await (await b.newContext({ viewport: { width: W, height: 844 }, serviceWorkers: 'block' })).newPage(); await p.goto(`http://localhost:${s.address().port}/`); await p.waitForSelector('#deck');
  const [lugares, menor] = await p.evaluate(async () => { const as = $$('nav a'), v = new Set(); for (const a of as) { location.hash = a.hash; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); v.add(as.map(x => { const q = x.getBoundingClientRect(); return [q.left, q.top].map(n => n.toFixed(1)); }).join()); } return [v.size, Math.min(...as.map(a => a.getBoundingClientRect().width))]; });
  if (lugares > 1 || menor < 44) ruim = 1; console.log('abas', lugares > 1 ? 'ANDAM' : 'paradas,', 'a menor com', Math.round(menor), 'px');
  // quem anda com o Tab não para atrás da barra de baixo
  await p.evaluate(() => { location.hash = 'rankings'; }); await p.waitForTimeout(200); let atras = 0;
  for (let i = 0; i < 30; i++) { await p.keyboard.press('Tab'); atras += await p.evaluate(() => { const e = document.activeElement, q = e.getBoundingClientRect(), n = $('nav').getBoundingClientRect(); return innerWidth < 1000 && !e.closest('nav') && q.bottom > n.top + 1 && q.top < n.bottom ? 1 : 0; }); }
  if (atras) { ruim = 1; console.log('o foco para atrás da barra', atras, 'vezes'); }
  await b.close(); s.close(); process.exitCode = ruim; console.log(ruim ? 'ALGO SE MEXEU' : `Nada pula em ${W}px.`);
})();
