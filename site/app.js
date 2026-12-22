"use strict";
let D;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (x, d = 0) => Number(x).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
const pct = (a, b) => num(100 * a / b, 1) + "%";
const M3 = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ML = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const data = s => `${+s.slice(8, 10)} ${M3[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const mes = s => `${ML[+s.slice(5, 7) - 1]} de ${s.slice(0, 4)}`;
const maiusc = s => s[0].toUpperCase() + s.slice(1);
const plural = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;
const cor = f => `var(--${f || "other"})`;
const guarda = {
  ler(k, v) { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } },
  por(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento, segue sem lembrar */ } },
};
const quero = new Set(guarda.ler("quero", [])), dispenso = new Set(guarda.ler("dispenso", []));
const estado = { periodo: "ult30", tipo: "artists", parte: "tempo", genero: null };
const nomeFam = k => D.macro.find(m => m[0] === k)[1];
const capa = (t, sub, extra = "") => `<header class="capa"><div class="miolo"><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ""}${extra}</div></header>`;
const secao = (t, sub, corpo) => `<section><div class="miolo"><h2>${t}</h2>${sub ? `<p class="apoio">${sub}</p>` : ""}${corpo}</div></section>`;
const escolha = (nome, ops, atual) => `<div class="escolha" role="group" data-escolha="${nome}">${ops.map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${k === atual}">${t}</button>`).join("")}</div>`;
const lista = xs => `<ul class="lista">${xs.map(([a, b, c]) => `<li><b>${esc(a)}</b><span class="n">${esc(c)}</span>${b ? `<small>${esc(b)}</small>` : ""}</li>`).join("")}</ul>`;
const rank = (xs, corDe) => `<ol class="rank">${xs.map(([a, b, n], i) => `<li><span class="p n">${i + 1}</span><b>${esc(a)}${b ? `<small>${esc(b)}</small>` : ""}</b><span class="q n">${num(n)}</span><i style="width:${(100 * n / xs[0][2]).toFixed(1)}%${corDe ? `;--c:${corDe(i)}` : ""}"></i></li>`).join("")}</ol>`;
const legenda = () => `<div class="legenda">${D.macro.map(([k, n]) => `<span><i style="--c:${cor(k)}"></i>${esc(n)}</span>`).join("")}</div>`;

/* ---------- Início: o vinil. Cada volta é um ano, da borda para o centro. ---------- */
const V = { c: 210, fora: 178, dentro: 58 };
function geo(iso) {
  const [y, m, d] = iso.split("-").map(Number), y0 = +D.semanas[0][0].slice(0, 4);
  const f = (Date.UTC(y, m - 1, d + 3) - Date.UTC(y, 0, 1)) / 864e5 / 365.25;
  return { volta: y - y0 + f, ang: f * 2 * Math.PI };
}
function vinil() {
  const S = D.semanas, voltas = Math.ceil(geo(S.at(-1)[0]).volta), esp = (V.fora - V.dentro) / voltas, mx = Math.max(...S.map(s => s[1]));
  V.p = S.map(s => { const g = geo(s[0]), r = V.fora - esp * g.volta; return { x: Math.sin(g.ang), y: -Math.cos(g.ang), r, h: s[1] ? Math.max(1.5, s[1] / mx * esp * 1.25) : 0 }; });
  const pt = (p, r) => `${(V.c + p.x * r).toFixed(1)},${(V.c + p.y * r).toFixed(1)}`;
  const sulco = V.p.map(p => pt(p, p.r)).join(" ");
  const barras = S.map((s, i) => { const p = V.p[i]; if (!s[1]) return ""; const [a, b] = [pt(p, p.r), pt(p, p.r - p.h)].map(q => q.split(",")); return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${cor(s[2])}" stroke-width="${(2 * Math.PI * p.r / 52 * .72).toFixed(1)}"/>`; }).join("");
  const y0 = +S[0][0].slice(0, 4), anos = Array.from({ length: voltas }, (_, i) => `<text class="ano" x="${V.c}" y="${(V.c - (V.fora - esp * i) + 13).toFixed(1)}" text-anchor="middle" stroke="#151217" stroke-width="4" paint-order="stroke">${y0 + i}</text>`).join("");
  const ms = [[0, "jan"], [3, "abr"], [6, "jul"], [9, "out"]].map(([m, t]) => { const a = (m + .5) / 12 * 2 * Math.PI; return `<text class="mes" x="${V.c + Math.sin(a) * 193}" y="${V.c - Math.cos(a) * 193 + 4 + (m === 6 ? 7 : 0)}" text-anchor="${m === 3 ? "start" : m === 9 ? "end" : "middle"}">${t}</text>`; }).join("");
  return `<svg class="vinil" viewBox="0 0 420 420" role="img" aria-label="Scrobbles por semana em espiral. Use o controle abaixo para percorrer as semanas."><circle cx="210" cy="210" r="186" fill="#151217"/><polyline points="${sulco}" fill="none" stroke="#3d3742"/>${barras}${anos}<circle cx="210" cy="210" r="46" fill="var(--capa)"/><circle cx="210" cy="210" r="5" fill="#151217"/>${ms}<circle id="ponto" r="7" fill="none" stroke="#fff" stroke-width="2.5"/></svg>`;
}
function lerSemana(i) {
  const s = D.semanas[i], p = V.p[i], r = p.r - p.h / 2;
  $("#ponto").setAttribute("cx", V.c + p.x * r); $("#ponto").setAttribute("cy", V.c + p.y * r);
  const t = `Semana de ${data(s[0])}`;
  $("#leitura").innerHTML = s[1] ? `<b>${t}</b><br>${plural(s[1], "scrobble", "scrobbles")}, com ${esc(s[3])} à frente (${num(s[4])}). A cor é a do gênero: ${esc(nomeFam(s[2]).toLowerCase().replace("mpb", "MPB"))}.` : `<b>${t}</b><br>Nenhum scrobble`;
  $("#agulha").setAttribute("aria-valuetext", $("#leitura").textContent);
}
function inicio() {
  const u = D.ult30, dif = u.n - u.antes, ult = D.meta.last, parado = Math.floor((Date.now() - new Date(ult.replace(" ", "T") + "-03:00")) / 864e5);
  const at = new Date(D.atualizado).toLocaleString("pt-BR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  $("#tela").innerHTML = `<header class="capa"><div class="miolo lado"><div><h1>${num(D.meta.n)} scrobbles</h1><p>Desde ${data(D.meta.first)}. Cada volta do disco é um ano, da borda para o centro, e cada traço é uma semana.</p></div><div>${vinil()}<input class="agulha" id="agulha" type="range" min="0" max="${D.semanas.length - 1}" value="${D.semanas.length - 1}" aria-label="Semana"><p class="leitura" id="leitura"></p></div></div></header>`
    + (parado >= 7 ? `<div class="aviso" role="status"><div class="miolo">Nada novo há ${parado} dias. Se você ouviu música nesse tempo, confira a conexão com o Spotify.</div></div>` : "")
    + secao("Últimos 30 dias", "", `<div class="dupla"><div class="dado"><b class="n">${num(u.n)}</b><span>${dif === 0 ? "scrobbles, igual aos 30 dias anteriores" : `scrobbles, ${num(Math.abs(dif))} a ${dif > 0 ? "mais" : "menos"} que nos 30 dias anteriores`}</span></div><div class="dado"><b class="n">${num(u.novos.length)}</b><span>${u.novos.length === 1 ? "artista estreante" : "artistas estreantes"}, de ${num(u.ua)} ouvidos</span></div></div>`
      + (u.n ? rank(u.artists.slice(0, 5).map(a => [a[0], "", a[1]])) : "")
      + (u.novos.length ? `<h3 style="margin-top:20px">Estreantes que mais tocaram</h3>${lista(u.novos.slice(0, 5).map(a => [a[0], "", plural(a[1], "vez", "vezes")]))}` : ""))
    + secao("Tocou por último", "", lista(D.recentes.slice(0, 8).map(r => [r[1], r[0], (r[3].slice(0, 10) === D.recentes[0][3].slice(0, 10) ? "" : data(r[3]).slice(0, -5) + ", ") + r[3].slice(11)])))
    + `<div class="miolo rodape">Atualizado em ${at}.</div>`;
  const ag = $("#agulha"); ag.oninput = () => lerSemana(+ag.value); lerSemana(+ag.value);
  $(".vinil").onclick = e => {
    const b = $(".vinil").getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 420 - V.c, y = (e.clientY - b.top) / b.height * 420 - V.c;
    let m = 0, best = 1e9; V.p.forEach((p, i) => { const r = p.r - p.h / 2, q = (p.x * r - x) ** 2 + (p.y * r - y) ** 2; if (q < best) { best = q; m = i; } });
    ag.value = m; lerSemana(m);
  };
}

/* ---------- Rankings ---------- */
function rankings() {
  const anos = Object.keys(D.years).filter(y => y !== "all").reverse();
  const d = estado.periodo === "ult30" ? D.ult30 : D.years[estado.periodo], xs = d[estado.tipo];
  const nome = estado.periodo === "ult30" ? "nos últimos 30 dias" : estado.periodo === "all" ? "em todo o histórico" : `em ${estado.periodo}`;
  $("#tela").innerHTML = capa("Rankings", `${num(d.n)} scrobbles ${nome}, de ${num(d.ua)} artistas e ${num(d.ut)} faixas.`, escolha("periodo", [["ult30", "30 dias"], ...anos.map(a => [a, a]), ["all", "Tudo"]], estado.periodo))
    + `<div class="miolo" style="padding-top:12px">${escolha("tipo", [["artists", "Artistas"], ["albums", "Álbuns"], ["tracks", "Faixas"]], estado.tipo)}${xs.length ? rank(xs.map(x => estado.tipo === "artists" ? [x[0], "", x[1]] : [x[1], x[0], x[2]])) : `<p class="apoio">Nada tocou neste período.</p>`}</div>`;
}

/* ---------- História ---------- */
function colunas(rs, W = 16) {
  const H = 210, b = 24, mx = Math.max(...rs.map(r => r.n)), passo = mx > 1000 ? 500 : 200, L = 4, w = L + rs.length * W + 40;
  let s = `<svg id="colunas" viewBox="0 0 ${w} ${H}" style="width:${w}px" role="img" aria-label="Scrobbles por mês, divididos por família de gênero">`;
  const y = v => 8 + (H - b - 8) * (1 - v / mx);
  for (let v = 0; v <= mx; v += passo) s += `<line x1="${L}" x2="${w - 38}" y1="${y(v)}" y2="${y(v)}" stroke="var(--linha)"/><text x="${w}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`;
  rs.forEach((r, i) => {
    let ac = 0; const x = L + i * W + 2;
    s += `<g data-i="${i}">` + D.macro.map(([k]) => { const v = r.g[k]; if (!v) return ""; const y1 = y(ac + v), h = y(ac) - y1; ac += v; return `<rect x="${x}" y="${y1.toFixed(1)}" width="${W - 4}" height="${Math.max(.6, h - (h > 3 ? 1.5 : 0)).toFixed(1)}" fill="${cor(k)}"/>`; }).join("") + `<rect class="alvo" x="${x - 2}" y="0" width="${W}" height="${H - b}" fill="transparent"/></g>`;
    if (r.m.endsWith("-01") || i === 0) s += `<text x="${x}" y="${H - 6}">${r.m.slice(0, 4)}</text>`;
  });
  return s + "</svg>";
}
function tempo() {
  const ms = D.months, pico = ms.reduce((a, b) => b.n > a.n ? b : a);
  return secao("Mês a mês", `O pico foi ${mes(pico.m)}, com ${num(pico.n)} scrobbles. Toque num mês para ver os detalhes.`,
    `${legenda()}<div class="rolagem" data-fim>${colunas(ms)}</div><p class="toque" id="lerMes" aria-live="polite"></p><details><summary>Ver em tabela</summary><table><tr><th>Mês</th><th>Mais ouvido</th><th>Scrobbles</th></tr>${[...ms].reverse().map(m => `<tr><td>${M3[+m.m.slice(5) - 1]} ${m.m.slice(0, 4)}</td><td>${m.top ? esc(m.top[0]) : ""}</td><td class="n">${num(m.n)}</td></tr>`).join("")}</table></details>`)
    + secao("O artista de cada mês", "A cor indica a família de gênero.", `<ul class="meses">${[...ms].reverse().map(m => `<li style="--c:${cor(m.tm)}"><small>${M3[+m.m.slice(5) - 1]} ${m.m.slice(0, 4)}</small>${m.top ? esc(m.top[0]) : "Silêncio"}</li>`).join("")}</ul>`)
    + secao("Estreias de cada ano", "Os artistas que você conheceu no ano e mais ouviu desde então.", `<div class="fatos">${Object.entries(D.bestDisc).reverse().map(([y, xs]) => `<div><h3>${y}</h3>${lista(xs.map(a => [a[0], "", num(a[1])]))}</div>`).join("")}</div>`)
    + secao("Marcos", "O que tocava em cada número redondo.", lista(D.miles.map(m => [`Nº ${num(m[0])}: ${m[2]}`, m[1], data(m[3])]).reverse()));
}
const nivel = (v, mx) => v ? [.08, .2, .4, .65].filter(c => v > c * mx).length + 1 : 0;
function relogio() {
  const mx = Math.max(...D.heat.flat()), h = D.heat[0].map((_, i) => D.heat.reduce((a, r) => a + r[i], 0)), d = D.heat.map(r => r.reduce((a, b) => a + b, 0));
  const ph = h.indexOf(Math.max(...h)), pd = d.indexOf(Math.max(...d));
  return secao("Dia e hora", `Você ouve mais por volta das ${ph}h, e ${DIAS[pd]} é o dia mais cheio. Toque numa célula para ver o número.`,
    `<div class="calor"><span></span>${h.map((_, i) => `<span>${i % 6 ? "" : i + "h"}</span>`).join("")}${D.heat.map((r, w) => `<span>${DIAS[w].slice(0, 3)}</span>${r.map((v, i) => `<button type="button" aria-pressed="false" style="background:var(--q${nivel(v, mx)})" data-n="${v}" data-dica="${maiusc(DIAS[w])}, ${i}h: ${plural(v, "scrobble", "scrobbles")}" aria-label="${DIAS[w]}, ${i}h, ${v}"></button>`).join("")}`).join("")}</div><div class="rampa">menos ${[0, 1, 2, 3, 4, 5].map(i => `<i style="background:var(--q${i})"></i>`).join("")} mais</div><p class="toque" id="lerHora" aria-live="polite"></p>`)
    + secao("Turnos", "Artistas que aparecem num turno muito mais do que na sua média.", `<div class="fatos">${D.dayparts.map(p => `<div><h3>${p.name}, ${p.range}</h3><b class="g n">${num(p.share, 1)}%</b><p>dos scrobbles</p>${lista(p.artists.slice(0, 3).map(a => [a[0], "", num(a[1], 1) + " vezes a média"]))}</div>`).join("")}</div>`)
    + secao("Cada dia da semana", "O artista mais característico de cada dia.", lista(D.weekdays.map((w, i) => w.lift[0] ? [w.lift[0][0], maiusc(DIAS[i]), num(w.lift[0][1], 1) + " vezes a média"] : null).filter(Boolean)));
}
function recordes() {
  const R = D.rec, f = (t, g, p) => `<div><h3>${t}</h3><b class="g n">${g}</b><p>${p}</p></div>`, q = xs => xs.map(a => `${esc(a[0])} (${num(a[1])})`).join(", ");
  const [bd, ad, td, ls] = [R.bestDay[0], R.artistDay[0], R.trackDay[0], R.longSess];
  return secao("Recordes", "", `<div class="fatos">${[
    f("Dia mais cheio", `${num(bd[1])} scrobbles`, `${data(bd[0])}: ${q(bd[2])}`),
    f("Maratona de um artista", `${num(ad[2])} de ${esc(ad[1])}`, `Tudo em ${data(ad[0])}`),
    f("Faixa mais repetida num dia", `${num(td[3])} vezes`, `${esc(td[2])}, de ${esc(td[1])}, em ${data(td[0])}`),
    f("Sequência mais longa", `${num(R.streak[0])} dias seguidos`, `De ${data(R.streak[1])} a ${data(R.streak[2])}`),
    f("Maior silêncio", `${num(R.gap[0])} dias`, `Entre ${data(R.gap[1])} e ${data(R.gap[2])}`),
    f("Sessão mais longa", `${num(ls[3], 1)} horas`, `${num(ls[2])} faixas em ${data(ls[0])}: ${q(ls[4])}`)].join("")}</div>`)
    + secao("Álbuns ouvidos inteiros", `Dias em que tocaram pelo menos 80% das faixas conhecidas de um álbum: ${num(D.fullAlb.total)} vezes.`, lista(D.fullAlb.top.slice(0, 10).map(a => [a[1], a[0], plural(a[2], "vez", "vezes")])))
    + secao("Companhias constantes", `Artistas presentes em mais meses, de ${D.nMonths} possíveis.`, lista(D.loyal.slice(0, 10).map(a => [a[0], "", `${a[1]} meses`])))
    + secao("Paixões relâmpago", "Quase tudo o que você ouviu deles coube em 30 dias.", lista(D.flash.map(a => [a[0], `a partir de ${data(a[3])}`, `${a[1]}% de ${num(a[2])}`])))
    + secao("Sumidos há mais de um ano", "", lista(D.forgot.map(a => [a[0], `última vez em ${data(a[2])}`, num(a[1])])))
    + secao("Artistas de uma música só", "Pelo menos para você.", lista(D.oneSong.map(a => [a[1], a[0], `${a[2]} de ${a[3]}`])));
}
function numeros() {
  const m = D.math, W = 340, H = 300, L = 40, B = 28, w = W - L - 8, h = H - B - 8;
  const X = v => L + w * v, Y = v => 8 + h * (1 - v), grade = [0, .25, .5, .75, 1].map(v => `<line x1="${L}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--linha)"/><text x="${L - 5}" y="${Y(v) + 4}" text-anchor="end">${v * 100}%</text>${v % .5 ? "" : `<text x="${X(v)}" y="${H - 8}" text-anchor="${v === 1 ? "end" : "middle"}">${v * 100}%</text>`}`).join("");
  const cam = [[0, 0], ...m.lorenz].map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("");
  const xm = Math.log10(Math.max(1000, m.n)), ym = Math.log10(m.rank[0][1] * 1.3), lx = v => X(Math.log10(v) / xm), ly = v => Y(Math.log10(v) / ym), reta = k => Math.exp(m.ic + m.slope * Math.log(k));
  const eixo = [1, 10, 100, 1000].map(v => `${Math.log10(v) <= ym ? `<line x1="${L}" x2="${W - 8}" y1="${ly(v)}" y2="${ly(v)}" stroke="var(--linha)"/><text x="${L - 5}" y="${ly(v) + 4}" text-anchor="end">${num(v)}</text>` : ""}<text x="${lx(v)}" y="${H - 8}" text-anchor="middle">${num(v)}º</text>`).join("");
  const f = (t, g, p) => `<div><h3>${t}</h3><b class="g n">${g}</b><p>${p}</p></div>`, k300 = Math.min(300, m.n), k0 = Math.max(1, Math.exp((m.ic - ym * Math.LN10) / -m.slope)); // a reta entra no gráfico em k0
  return secao("Curva de Lorenz", `Artistas do menos ao mais ouvido na horizontal; fatia acumulada dos scrobbles na vertical. O coeficiente de Gini é ${num(m.gini, 2)}.`, `<svg viewBox="0 0 ${W} ${H}" style="max-width:480px;margin-top:12px" role="img" aria-label="Curva de Lorenz, Gini ${num(m.gini, 2)}">${grade}<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="var(--tinta2)" stroke-dasharray="4 4"/><path d="${cam}" fill="none" stroke="var(--mpb)" stroke-width="2.5"/><text x="${X(.42)}" y="${Y(.58)}" text-anchor="end">igualdade perfeita</text></svg>`)
    + secao("Lei de Zipf", `Posição no ranking contra scrobbles, em escala log-log. A reta ajustada aos ${k300} primeiros tem expoente ${num(m.slope, 2)} e R² de ${num(m.r2, 3)}; na lei de Zipf o expoente é −1.`, `<svg viewBox="0 0 ${W} ${H}" style="max-width:480px;margin-top:12px" role="img" aria-label="Scrobbles por posição, em escala logarítmica">${eixo}<line x1="${lx(k0)}" y1="${ly(reta(k0))}" x2="${lx(k300)}" y2="${ly(reta(k300))}" stroke="var(--metal)" stroke-width="2"/>${m.rank.map(p => `<circle cx="${lx(p[0]).toFixed(1)}" cy="${ly(p[1]).toFixed(1)}" r="4" fill="var(--mpb)" stroke="var(--fundo)"/>`).join("")}<text x="${lx(1) + 9}" y="${ly(m.rank[0][1]) + 4}">${esc(m.rank[0][2])}</text></svg>`)
    + secao("Outras medidas", "", `<div class="fatos">${[
      f("Índice h", num(m.h), `${m.h} artistas têm pelo menos ${m.h} scrobbles cada. O das faixas é ${m.htr}.`),
      f("Metade de tudo", `${num(m.half)} artistas`, `São ${pct(m.half, m.n)} dos artistas. Os dez primeiros somam ${num(m.top10, 1)}%.`),
      f("Artistas efetivos", num(m.effN), `Exponencial da entropia de Shannon, de ${num(m.H, 2)} nats: a diversidade de quem ouvisse ${num(m.effN)} artistas em partes iguais.`),
      f("Ouvidos uma só vez", num(m.once), `${pct(m.once, m.n)} dos artistas, a cauda longa da curva.`)].join("")}</div>`)
    + secao("Diversidade por ano", "Artistas efetivos em cada ano.", lista(m.years.map(y => [String(y[0]), `${num(y[2])} artistas; o líder tem ${num(y[3], 1)}%`, num(y[1])]).reverse()));
}
function historia() {
  $("#tela").innerHTML = capa("História", `${num(D.meta.activeDays)} dias com música, de ${num(D.meta.span)} possíveis.`, escolha("parte", [["tempo", "Tempo"], ["relogio", "Relógio"], ["recordes", "Recordes"], ["numeros", "Números"]], estado.parte)) + { tempo, relogio, recordes, numeros }[estado.parte]();
  $$("[data-fim]").forEach(e => { e.scrollLeft = e.scrollWidth; });
  const col = $("#colunas");
  if (col) {
    const ler = i => {
      const m = D.months[i]; $$("g[data-i]", col).forEach((g, j) => $(".alvo", g).setAttribute("fill", j === i ? "color-mix(in srgb,var(--tinta) 14%,transparent)" : "transparent"));
      $("#lerMes").innerHTML = `<b>${maiusc(mes(m.m))}</b>: ${plural(m.n, "scrobble", "scrobbles")}${m.top3.length ? `<br>${m.top3.map(a => `${esc(a[0])} (${num(a[1])})`).join(", ")}` : ""}`;
    };
    col.onclick = e => { const g = e.target.closest("g[data-i]"); if (g) ler(+g.dataset.i); }; col.onpointermove = e => { if (e.pointerType === "mouse") col.onclick(e); };
    ler(D.months.length - 1);
  }
  const calor = $(".calor");
  if (calor) {
    const cheia = $$("button", calor).reduce((a, b) => +b.dataset.n > +a.dataset.n ? b : a);
    cheia.setAttribute("aria-pressed", true); $("#lerHora").textContent = cheia.dataset.dica;
  }
  if (calor) calor.onclick = e => { const b = e.target.closest("button"); if (!b) return; $$("[aria-pressed=true]", calor).forEach(x => x.setAttribute("aria-pressed", false)); b.setAttribute("aria-pressed", true); $("#lerHora").textContent = b.dataset.dica; };
}

/* ---------- Gêneros ---------- */
function generos() {
  const fino = D.fine.filter(f => f[0] !== "no"), ord = D.macro.filter(m => m[0] !== "other").sort((a, b) => b[2] - a[2]);
  $("#tela").innerHTML = capa("Gêneros", `${esc(ord[0][1])} lidera, com ${pct(ord[0][2], D.meta.n)}. Depois vêm ${ord.slice(1, 3).map(m => `${esc(m[1])} (${pct(m[2], D.meta.n)})`).join(" e ")}.`)
    + secao("Todos os gêneros", "A cor indica a família.", legenda() + rank(fino.map(f => [f[1], `${plural(f[4], "artista", "artistas")}`, f[3]]), i => cor(fino[i][2])))
    + secao("De que década", `Cada artista conta na década em que se firmou. ${num(D.pre90, 1)}% do que você ouve vem de antes de 1990.`, rank(D.decades.map(d => [`Anos ${d[0]}`, d[2].map(a => a[0]).join(", "), d[1]]).sort((a, b) => b[2] - a[2])))
    + secao("De onde vem", `A música brasileira foi ${D.brYear.map(b => `${num(b[1])}% em ${b[0]}`).join(", ")}.`, rank(D.countries.map(d => [d[0], d[2].map(a => a[0]).join(", "), d[1]])))
    + `<div class="miolo rodape">Gênero, década e país foram atribuídos artista por artista e cobrem ${num(D.meta.coverage, 1)}% dos scrobbles.</div>`;
}

/* ---------- Descobrir ---------- */
const semAcento = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function indicacao(r, genero) {
  const q = quero.has(r[0]);
  return `<article class="ind"><h3>${esc(r[0])}</h3><p class="disco">${r[1].startsWith("comece por") ? esc(maiusc(r[1])) : "Comece por " + esc(r[1])}</p><p>${esc(maiusc(r[2]))}. Se você gosta de ${esc(r[3])}.${genero ? ` <span>${esc(genero)}.</span>` : ""}</p><div class="acoes"><a class="bt cheio" target="_blank" rel="noopener" href="https://open.spotify.com/search/${encodeURIComponent(r[0])}">Ouvir no Spotify</a><button type="button" class="bt" data-quero="${esc(r[0])}" aria-pressed="${q}">${q ? "Na minha lista" : "Guardar"}</button><button type="button" class="bt" data-dispenso="${esc(r[0])}">Dispensar</button></div></article>`;
}
function catalogo() {
  const t = semAcento($("#busca")?.value.trim() || ""), livre = r => !dispenso.has(r[0]);
  const gs = D.genres.filter(g => g.recs.some(livre));
  if (t) {
    const xs = gs.flatMap(g => g.recs.filter(r => livre(r) && semAcento([r[0], r[3], g.name].join(" ")).includes(t)).map(r => [r, g.name]));
    $("#catalogo").innerHTML = xs.length ? xs.slice(0, 30).map(x => indicacao(...x)).join("") : `<p class="apoio">Nada com “${esc(t)}”. Tente um gênero ou um artista que você já ouve.</p>`;
    return;
  }
  const g = gs.find(x => x.k === estado.genero) || gs[0];
  $("#catalogo").innerHTML = g ? escolha("genero", gs.map(x => [x.k, esc(x.name)]), g.k) + `<p class="apoio" style="margin-top:10px">Você já ouve ${g.top.slice(0, 4).map(a => esc(a[0])).join(", ")}.</p>` + g.recs.filter(livre).map(r => indicacao(r)).join("") : "";
}
function descobrir() {
  const todas = D.genres.flatMap(g => g.recs.map(r => [r, g.name])), sem = D.semana.itens.filter(r => !dispenso.has(r[0])), minha = todas.filter(([r]) => quero.has(r[0]));
  $("#tela").innerHTML = capa("Descobrir", `${num(todas.length)} artistas que você ainda não ouviu.`)
    + secao("Para esta semana", `Escolhidos em ${data(D.semana.desde)}, com peso no que você ouviu nos últimos 90 dias.`, sem.map(r => indicacao(r, r[4])).join("") || `<p class="apoio">Você já resolveu todas. Na segunda-feira chegam outras.</p>`)
    + (minha.length ? secao("Minha lista", "Sai daqui quando você ouvir. Fica guardada só neste aparelho.", minha.map(x => indicacao(...x)).join("")) : "")
    + (D.adotadas.length ? secao("Indicações que você já ouviu", "", lista(D.adotadas.map(a => [a[0], `desde ${data(a[2])}`, plural(a[1], "vez", "vezes")]))) : "")
    + secao("Procurar por gênero", "", `<input class="campo" id="busca" type="search" placeholder="Doom, bossa, Camel…" aria-label="Buscar gênero ou artista"><div id="catalogo" style="margin-top:12px"></div>`)
    + (dispenso.size ? `<div class="miolo rodape"><button type="button" class="bt" id="volta">Trazer de volta os ${dispenso.size} dispensados</button></div>` : "");
  $("#busca").oninput = catalogo; catalogo();
}

/* ---------- Navegação ---------- */
const telas = { inicio, rankings, historia, generos, descobrir };
function mostrar(topo) {
  const k = telas[location.hash.slice(1)] ? location.hash.slice(1) : "inicio";
  telas[k]();
  $$("nav a").forEach(a => a.hash === "#" + k ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (topo) scrollTo(0, 0);
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-escolha] button"), q = e.target.closest("[data-quero]"), x = e.target.closest("[data-dispenso]");
  if (b) {
    const g = b.parentElement, nome = g.dataset.escolha, rol = g.scrollLeft; estado[nome] = b.dataset.v;
    nome === "genero" ? catalogo() : mostrar();
    const n = $(`[data-escolha="${nome}"]`); n.scrollLeft = rol; $(`[data-v="${b.dataset.v}"]`, n).focus({ preventScroll: true });
  } else if (q || x) {
    const a = q ? q.dataset.quero : x.dataset.dispenso, y = scrollY, busca = $("#busca").value;
    if (q) quero.has(a) ? quero.delete(a) : quero.add(a); else { dispenso.add(a); quero.delete(a); }
    guarda.por("quero", [...quero]); guarda.por("dispenso", [...dispenso]);
    descobrir(); $("#busca").value = busca; catalogo(); scrollTo(0, y);
  } else if (e.target.id === "volta") { dispenso.clear(); guarda.por("dispenso", []); mostrar(); }
});
addEventListener("hashchange", () => D && mostrar(true));
async function carregar() {
  const r = await fetch("dados.json"); if (!r.ok) throw new Error(r.status);
  const novo = await r.json(), mudou = !D || novo.atualizado !== D.atualizado; D = novo; return mudou;
}
carregar().then(() => mostrar()).catch(() => { $("#tela").innerHTML = `<p class="carregando">Não consegui carregar os dados. Confira a internet e abra o app de novo.</p>`; });
// O app fica aberto em segundo plano: ao voltar, busca o que mudou.
document.addEventListener("visibilitychange", () => { if (!document.hidden && D) carregar().then(m => m && mostrar()).catch(() => {}); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
