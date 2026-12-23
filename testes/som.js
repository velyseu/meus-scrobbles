// node testes/som.js [largura]: mede o que sai do app em cada gesto. O que tem som precisa soar, e o resto precisa ficar mudo.
// Mede também cada som sozinho: nenhum pode estourar nem sumir. TUDO=1 mostra o que deu certo.
// Precisa do Playwright e dos dados de site/, feitos por scripts/calcular.py.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const B = path.join(__dirname, '..', 'site'), W = +(process.argv[2] || 390), pc = W >= 1000;
const tipo = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
let ruim = 0; const ok = (nome, sim, x = '') => { if (!sim) ruim++; if (!sim || process.env.TUDO) console.log(sim ? '  ok  ' : '  RUIM', nome, x); };
const s = http.createServer((q, r) => { const f = path.join(B, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': tipo[path.extname(f)] || '' }); r.end(d || ''); }); }).listen(0, async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: W, height: pc ? 900 : 844 }, isMobile: !pc, hasTouch: !pc, serviceWorkers: 'block' }), p = await c.newPage(), er = []; p.setDefaultTimeout(5000);
  p.on('pageerror', e => er.push(e.message)); p.on('console', m => { if (m.type() === 'error') er.push(m.text()); });
  await p.goto(`http://localhost:${s.address().port}/`); await p.waitForSelector('#deck');

  // cada som sozinho, sem alto-falante
  for (const [nome, pico] of await p.evaluate(async () => {
    const r = [], mede = async (nome, f) => { const c = new OfflineAudioContext(1, 44100 * 4, 44100); f(oficina(c)); const x = (await c.startRendering()).getChannelData(0); r.push([nome, x.reduce((a, v) => Math.max(a, Math.abs(v)), 0)]); };
    for (const k of Object.keys(oficina(new OfflineAudioContext(1, 1, 44100)).SONS)) await mede(k, o => o.SONS[k](.05, 1));
    for (const k of ['vinil', 'radio']) await mede(k, o => o.LACOS[k]().poe(1, 0)); return r;
  })) ok(`nível de ${nome}`, pico > .05 && pico < .7, pico.toFixed(3));

  const escuta = () => p.evaluate(() => { if (window.an || !som.saida) return; window.an = som.saida.context.createAnalyser(); an.fftSize = 2048; som.saida.connect(an); const v = new Float32Array(2048); setInterval(() => { an.getFloatTimeDomainData(v); for (const x of v) window.pico = Math.max(window.pico, Math.abs(x)); }, 15); });
  const T = ms => p.waitForTimeout(ms), toque = q => pc ? p.locator(q).first().click() : p.locator(q).first().tap(), nada = async () => {};
  const mede = async (nome, f, soa, ms = 600) => { await p.evaluate(() => { window.pico = 0; }); await f(); await escuta(); await T(ms); const v = await p.evaluate(() => window.pico); ok(nome, soa ? v > .008 : v < .002, v.toFixed(4)); };
  const aba = async k => { await toque(`nav a[href="#${k}"]`); await T(850); };

  // a chave fica na contracapa; na volta, o Início abre com um vinil
  const chave = async diz => { await p.evaluate(() => { location.hash = 'contracapa'; }); await p.waitForSelector('[data-som]'); await toque('[data-som]'); ok(`a contracapa passa a dizer ${diz}`, await p.locator('[data-som]').textContent() === diz); };
  const vinil = async () => { await p.evaluate(() => { location.hash = 'inicio'; }); await T(150); await p.evaluate(() => { estado.semana = D.semanas.findLast(w => w[3] && !w[3][2])[0]; mostrar(); }); await T(850); };
  // vem ligado, mas antes do primeiro toque nada soa
  ok('vem ligado', await p.evaluate(() => som.ligado && !som.saida));
  await p.evaluate(() => { estado.semana = D.semanas.findLast((w, i) => w[3] && !w[3][2] && i < D.semanas.length - 2 && i > 4)[0]; mostrar(); });
  await toque('[data-passo="-1"]'); await toque('[data-passo="1"]'); await escuta(); await T(500); await mede('chiado depois do primeiro toque', nada, true, 1200);
  await mede('levanta a agulha', () => toque('.para'), true, 300); await T(800); await mede('disco parado', nada, false);
  await mede('um dente do dial', () => toque('[data-passo="-1"]'), true, 250); await mede('dial rolando', () => p.evaluate(() => $('.fita').scrollBy({ left: 60, behavior: 'smooth' })), true);
  await p.evaluate(() => { estado.parado = false; estado.semana = D.semanas.findLast(w => w[3] && !w[3][2])[0]; mostrar(); }); await T(500);
  await mede('de perto, a agulha levanta', () => toque('.toca'), true, 300); await T(1300); await mede('de perto, quieto', nada, false); await p.keyboard.press('Escape'); await T(1600); await mede('de volta, chia', nada, true, 1200);
  await chave('Ligar os sons'); await vinil(); await mede('desligado', nada, false, 1200); await mede('nem o dial soa', () => toque('[data-passo="-1"]'), false);
  await chave('Desligar os sons'); await vinil(); await mede('ligado outra vez', nada, true, 1200);
  await mede('botão', () => toque('nav a[href="#rankings"]'), true, 150); await T(850); await mede('Rankings quieta', nada, false);
  await mede('o disco sai da capa', () => toque('.pilha .toque'), true); await T(300); await mede('e volta', () => toque('.fecha'), true); await T(300);
  await aba('historia'); await mede('História quieta', nada, false); await mede('espiral', () => p.evaluate(() => { const a = $('#agM'), n = D.months.map(m => m.n); a.value = n.indexOf(Math.max(...n.slice(0, -1))); a.dispatchEvent(new Event('input')); }), true, 250);
  await aba('generos'); await mede('CD', () => toque('[data-salto="1"]'), true); await aba('descobrir'); await mede('estação sintonizada', nada, false);
  await mede('entre duas estações', () => p.evaluate(() => { const e = $('.est'); e.style.scrollSnapType = 'none'; e.scrollLeft += e.scrollLeft > 100 ? -70 : 70; }), true); await aba('relatorios'); await mede('o chiado não segue para outra tela', nada, false);
  await chave('Ligar os sons'); await p.reload(); await p.waitForSelector('[data-som]'); ok('lembra que foi desligado', await p.locator('[data-som]').textContent() === 'Ligar os sons'); await vinil(); await toque('[data-passo="-1"]'); ok('e segue mudo', await p.evaluate(() => !som.saida));
  ok('sem erros', !er.length, er.join(' | ')); await b.close(); s.close(); process.exitCode = ruim ? 1 : 0; console.log(ruim ? `som: ${ruim} RUINS` : 'som: tudo certo');
});
