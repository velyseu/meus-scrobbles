"use strict";
let D;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (x, d = 0) => Number(x).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
const pct = (a, b, d = 1) => num(100 * a / b, d) + "%";
const M3 = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ML = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const data = s => `${+s.slice(8, 10)} ${M3[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const diaMes = s => `${+s.slice(8, 10)} de ${ML[+s.slice(5, 7) - 1]}`;
const mes = s => `${ML[+s.slice(5, 7) - 1]} de ${s.slice(0, 4)}`;
const mesCurto = s => `${M3[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const maiusc = s => s[0].toUpperCase() + s.slice(1);
const plural = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;
const enumera = (xs, e = "e") => xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + ` ${e} ` + xs.at(-1);
const cor = f => `var(--${f || "other"})`;
const guarda = {
  ler(k, v) { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } },
  por(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento, segue sem lembrar */ } },
};
const estado = { periodo: "ult30", tipo: "artists", parte: "tempo", lista: "br500" };
let guardados = guarda.ler("guardados", null) || guarda.ler("quero", []).map(a => [a, ""]);
const dispensados = new Set(guarda.ler("dispensados", []));
const id = (a, d) => `${a}|${d}`;

/* ---------- peças ---------- */
const capa = (titulo, sub, extra = "") => `<header class="capa"><div class="miolo">${titulo}${sub ? `<p>${sub}</p>` : ""}${extra}</div></header>`;
const secao = (t, sub, corpo, classe = "") => `<section class="${classe}"><div class="miolo"><h2>${t}</h2>${sub ? `<p class="apoio">${sub}</p>` : ""}${corpo}</div></section>`;
const ficha = (...ps) => `<footer class="miolo ficha">${ps.map(p => `<p>${p}</p>`).join("")}</footer>`;
const escolha = (nome, ops, atual, min) => `<div class="escolha" role="group" style="--min:${min}px" data-escolha="${nome}">${ops.map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${k === atual}">${t}</button>`).join("")}</div>`;
const agulha = (i, max, v, nome) => `<input class="agulha" id="${i}" type="range" min="0" max="${max}" value="${v}" aria-label="${nome}">`;
const corta = (n, k) => n > k + 2 ? k : n;
const verMais = (n, k) => n > corta(n, k) ? `<button type="button" class="bt mais" data-mais>Ver mais ${n - k}</button>` : "";
const lista = (xs, k = 6) => `<ul class="lista">${xs.map(([a, b, c], i) => `<li${i >= corta(xs.length, k) ? " hidden" : ""}><b>${esc(a)}</b><span class="n">${esc(c)}</span>${b ? `<small>${esc(b)}</small>` : ""}</li>`).join("")}</ul>${verMais(xs.length, k)}`;
const legenda = () => `<div class="legenda">${D.macro.map(([k, n]) => `<span><i style="--c:${cor(k)}"></i>${esc(n)}</span>`).join("")}</div>`;
const fato = (t, g, p) => `<div><h3>${t}</h3><b class="g n">${g}</b><p>${p}</p></div>`;
const spotify = (...q) => `https://open.spotify.com/search/${encodeURIComponent(q.filter(Boolean).join(" "))}`;

function acaso(texto) { // gerador pequeno com semente: o mesmo nome dá sempre o mesmo desenho
  let h = 2166136261; for (const c of texto) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => { h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
/** Capa inventada: um desenho geométrico sorteado pelo nome, em três cores. */
function capinha(nome, [f, a, b]) {
  const r = acaso(nome), n = k => Math.floor(r() * k), giro = n(4) * 90;
  const D8 = [
    () => { const x = 20 + n(60), y = 20 + n(60), k = 5 + n(4); return Array.from({ length: k }, (_, i) => `<circle cx="${x}" cy="${y}" r="${(k - i) * 78 / k}" fill="${[a, f, b, f][i % 4]}"/>`).join(""); },
    () => { const k = 4 + n(5), w = 200 / k; return `<g transform="rotate(${[30, 45, 60, 135][n(4)]} 50 50)">${Array.from({ length: k }, (_, i) => `<rect x="${-50 + i * w}" y="-60" width="${w * (.3 + r() * .4)}" height="220" fill="${i % 3 ? a : b}"/>`).join("")}</g>`; },
    () => { const k = 2 + n(3), s = 100 / k; let o = ""; for (let i = 0; i < k * k; i++) { const x = i % k * s, y = Math.floor(i / k) * s; o += `<path d="M${x} ${y}h${s}a${s / 2} ${s / 2} 0 0 1 ${-s} 0z" fill="${r() > .35 ? a : b}" transform="rotate(${n(4) * 90} ${x + s / 2} ${y + s / 2})"/>`; } return o; },
    () => { const y = 44 + n(24), k = 6; return `<circle cx="50" cy="${y}" r="${24 + n(12)}" fill="${a}"/>${Array.from({ length: k }, (_, i) => `<rect y="${y + 2 + i * i * 1.5 + i * 5}" width="100" height="${2 + i * 1.3}" fill="${f}"/>`).join("")}<rect y="92" width="100" height="8" fill="${b}"/>`; },
    () => { let o = ""; const k = 5 + n(3), cx = r() * k, cy = r() * k; for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { const d = Math.hypot(i - cx, j - cy) / k; o += `<circle cx="${(i + .5) * 100 / k}" cy="${(j + .5) * 100 / k}" r="${Math.max(1.2, (1 - d) * 58 / k).toFixed(1)}" fill="${i === j ? b : a}"/>`; } return o; },
    () => { const k = 5 + n(3), h = 100 / k, w = 25; return Array.from({ length: k }, (_, i) => `<path d="M-10 ${i * h + h / 2}q${w / 2} ${-h} ${w} 0t${w} 0t${w} 0t${w} 0t${w} 0" fill="none" stroke="${i % 3 === 1 ? b : a}" stroke-width="${h * .42}"/>`).join(""); },
    () => `<path d="M50 ${12 + n(10)}L92 84H8z" fill="${a}"/><path d="M50 40L74 84H26z" fill="${f}"/><rect y="${50 + n(12)}" width="100" height="${3 + n(5)}" fill="${b}" transform="rotate(${-14 + n(28)} 50 55)"/>`,
    () => { const k = 5; return Array.from({ length: k }, (_, i) => `<circle r="${100 - i * 18}" cy="100" cx="${n(2) ? 0 : 0}" fill="${[a, f, b, f, a][i]}"/>`).join(""); },
  ];
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${f}"/><g transform="rotate(${giro} 50 50)">${D8[n(D8.length)]()}</g></svg>`;
}
/** Curva suave (Catmull-Rom) por uma lista de pontos. */
function curva(P, fechada) {
  const n = P.length, p = i => fechada ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))], f = v => v.toFixed(1);
  let s = `M${f(P[0][0])} ${f(P[0][1])}`;
  for (let i = 0; i < (fechada ? n : n - 1); i++) {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    s += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (d[0] - b[0]) / 6)} ${f(c[1] - (d[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return s + (fechada ? "Z" : "");
}
/** Liga um desenho a um controle deslizante: tocar ou arrastar no desenho move o controle, e vice-versa. */
function ligar(desenho, controle, achar, ler) {
  const ir = i => { if (i == null || i < 0) return; controle.value = i; ler(+i); controle.setAttribute("aria-valuetext", controle.dataset.texto || ""); };
  const em = e => { const b = desenho.getBoundingClientRect(), v = desenho.viewBox.baseVal; ir(achar((e.clientX - b.left) / b.width * v.width, (e.clientY - b.top) / b.height * v.height)); };
  let preso = false;
  desenho.addEventListener("pointerdown", e => { preso = true; em(e); });
  desenho.addEventListener("pointermove", e => { if (preso || e.pointerType === "mouse") em(e); });
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) desenho.addEventListener(t, () => { preso = false; });
  controle.addEventListener("input", () => ir(+controle.value));
  ir(+controle.value);
}
const dizer = (el, controle, html) => { el.innerHTML = html; controle.dataset.texto = el.textContent; };

/* ---------- Início: psicodelia. Cada pétala é uma semana; cada anel, um ano. ---------- */
const CORES_ANO = ["var(--a1)", "var(--a2)", "var(--a3)", "var(--a4)", "var(--a5)", "#fff"];
function posicao(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return { ano: y, f: ((Date.UTC(y, m - 1, d + 3) - Date.UTC(y, 0, 1)) / 864e5 / 365.25) % 1 };
}
function mandala() {
  const anos = [...new Set(D.semanas.map(s => posicao(s[0]).ano))], N = anos.length, mx = Math.max(...D.semanas.map(s => s[1]));
  const passo = N > 1 ? 68 / (N - 1) : 0, K = 53;
  const aneis = anos.map((a, i) => {
    const v = Array(K).fill(0), c = Array(K).fill(0);
    for (const s of D.semanas) { const p = posicao(s[0]); if (p.ano === a) { const k = Math.floor(p.f * K); v[k] += s[1]; c[k]++; } }
    const base = 54 + passo * (N - 1 - i);
    return v.map((x, k) => base + 60 * Math.sqrt((c[k] ? x / c[k] : (v[(k + K - 1) % K] + v[(k + 1) % K]) / 2) / mx));
  });
  aneis.push(Array(K).fill(40));
  const forma = R => curva(R.map((r, k) => { const t = (k + .5) / K * 2 * Math.PI; return [200 + r * Math.sin(t), 200 - r * Math.cos(t)]; }), true);
  let s = "";
  anos.forEach((a, i) => {
    const mistura = t => aneis[i].map((r, k) => r + (aneis[i + 1][k] - r) * t), c = CORES_ANO[i % CORES_ANO.length];
    s += `<path d="${forma(aneis[i])}" fill="${c}"/>` + [[.3, "#2b0a52"], [.5, c], [.74, "#2b0a52"]].map(([t, q]) => `<path d="${forma(mistura(t))}" fill="${q}"/>`).join("");
  });
  const ms = [["jan", 200, 10, "middle"], ["abr", 396, 204, "end"], ["jul", 200, 398, "middle"], ["out", 4, 204, "start"]].map(([t, x, y, a]) => `<text class="mes" x="${x}" y="${y}" text-anchor="${a}">${t}</text>`).join("");
  mandala.pos = D.semanas.map(w => { const p = posicao(w[0]), i = anos.indexOf(p.ano), r = aneis[i][Math.floor(p.f * K)], t = p.f * 2 * Math.PI; return [200 + r * Math.sin(t), 200 - r * Math.cos(t)]; });
  return `<svg class="mandala" viewBox="0 0 400 404" role="img" aria-label="Quatro anos de scrobbles em anéis: quanto maior a pétala, mais música naquela semana"><g class="giro">${s}<circle cx="200" cy="200" r="34" fill="var(--na-capa)"/><circle cx="200" cy="200" r="5" fill="#2b0a52"/></g>${ms}<path id="raio" stroke="#fff" stroke-width="2"/><circle id="ponto" r="7" fill="#fff" stroke="#2b0a52" stroke-width="3"/></svg>
    <div class="legenda" style="color:inherit;justify-content:center;margin:0">${anos.map((a, i) => `<span><i style="--c:${CORES_ANO[i % CORES_ANO.length]}"></i>${a}</span>`).join("")}</div>`;
}
function inicio() {
  const u = D.ult30, dif = u.n - u.antes, parado = Math.floor((Date.now() - new Date(D.meta.last.replace(" ", "T") + "-03:00")) / 864e5);
  const quando = new Date(D.atualizado).toLocaleString("pt-BR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }), fim = D.semanas.length - 1;
  $("#tela").innerHTML = capa(`<h1>${num(D.meta.n)}</h1>`, `scrobbles desde ${diaMes(D.meta.first)} de ${D.meta.first.slice(0, 4)}. De fora para dentro, um anel por ano.`, `${mandala()}${agulha("ag", fim, fim, "Semana")}<p class="leitura" id="leitura"></p>`)
    + (parado >= 7 ? `<div class="aviso" role="status"><div class="miolo">Nada novo há ${parado} dias. Se você ouviu música nesse tempo, confira a conexão com o Spotify.</div></div>` : "")
    + secao("Últimos 30 dias", "", `<div class="dupla"><b class="n">${num(u.n)}</b><span>${dif === 0 ? "scrobbles, igual aos 30 dias anteriores" : `scrobbles, ${num(Math.abs(dif))} a ${dif > 0 ? "mais" : "menos"} que nos 30 dias anteriores`}</span><b class="n">${num(u.novos.length)}</b><span>${u.novos.length === 1 ? "artista que você nunca tinha ouvido" : "artistas que você nunca tinha ouvido"}</span></div>`
      + `<ol class="petalas">${u.artists.slice(0, 5).map((a, i) => `<li><b>${esc(a[0])}</b><span class="n">${num(a[1])}</span><i style="--c:${["var(--a2)", "var(--a3)", "var(--a4)", "var(--a5)", "#fff"][i]};--w:${100 * a[1] / u.artists[0][1]}%"></i></li>`).join("")}</ol>`)
    + secao("Tocou por último", "", lista(D.recentes.map(r => [r[1], r[0], (r[3].slice(0, 10) === D.recentes[0][3].slice(0, 10) ? "" : data(r[3]).slice(0, -5) + ", ") + r[3].slice(11)]), 7), "outra")
    + (u.novos.length ? secao("Estreantes do mês", "Os que mais tocaram entre os que você conheceu agora.", lista(u.novos.map(a => [a[0], "", plural(a[1], "vez", "vezes")]), 5)) : "")
    + ficha(`Atualizado em ${quando}.`, "Esta capa segue os cartazes psicodélicos dos anos 60. O raio de cada pétala cresce com a raiz quadrada do número de scrobbles da semana.");
  const ag = $("#ag"), pos = mandala.pos;
  ligar($(".mandala"), ag, (x, y) => { let m = 0, b = 1e9; pos.forEach((p, i) => { const q = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (q < b) { b = q; m = i; } }); return m; }, i => {
    const s = D.semanas[i], [x, y] = pos[i], d = Math.hypot(x - 200, y - 200);
    $("#ponto").setAttribute("cx", x); $("#ponto").setAttribute("cy", y); $("#raio").setAttribute("d", `M${200 + (x - 200) * 34 / d} ${200 + (y - 200) * 34 / d}L${x} ${y}`);
    dizer($("#leitura"), ag, `<b>Semana de ${diaMes(s[0])} de ${s[0].slice(0, 4)}</b><br>${s[1] ? `${plural(s[1], "scrobble", "scrobbles")}. Quem mais tocou foi ${esc(s[3])}, com ${num(s[4])}.` : "Nenhum scrobble."}`);
  });
}

/* ---------- Rankings: selo Elenco. Preto, branco e um vermelho. ---------- */
function discos(xs) {
  const P = []; const R = xs.map(x => Math.sqrt(x.at(-1)));
  R.forEach((r, i) => { // cada círculo entra no lugar livre mais perto do centro, numa espiral achatada
    if (!i) return P.push([0, 0, r]);
    for (let t = 0; ; t += .12) { const x = Math.cos(t + i) * t * .42 * R[0] / 3, y = Math.sin(t + i) * t * .22 * R[0] / 3; if (P.every(p => Math.hypot(p[0] - x, p[1] - y) >= p[2] + r + R[0] * .06)) return P.push([x, y, r]); }
  });
  const a = Math.min(...P.map(p => p[0] - p[2])), b = Math.max(...P.map(p => p[0] + p[2])), c = Math.min(...P.map(p => p[1] - p[2])), d = Math.max(...P.map(p => p[1] + p[2])), k = Math.min(360 / (b - a), 270 / (d - c));
  return `<svg class="discos" viewBox="0 0 360 ${Math.ceil((d - c) * k) + 4}" role="img" aria-label="Os dez primeiros em círculos com área proporcional aos scrobbles">${P.map(([x, y, r], i) => { const X = (x - (a + b) / 2) * k + 180, Y = (y - c) * k + 2, q = r * k; return `<circle cx="${X.toFixed(1)}" cy="${Y.toFixed(1)}" r="${q.toFixed(1)}" fill="${i ? "var(--tinta)" : "var(--acao)"}"/>${q > 9 ? `<text x="${X.toFixed(1)}" y="${(Y + q * .28).toFixed(1)}" style="font-size:${(q * .8).toFixed(0)}px">${i + 1}</text>` : ""}`; }).join("")}</svg>`;
}
/** Quebra um nome em linhas equilibradas; cada linha depois é esticada até a largura da tela. */
function linhas(nome) {
  const p = nome.replace(/\s*[(\[].*$/, "").split(/\s+/), alvo = Math.max(9, Math.sqrt(p.join(" ").length * 7)), o = [""];
  for (const x of p) { if (o.at(-1) && (o.at(-1) + " " + x).length > alvo) o.push(x); else o[o.length - 1] = (o.at(-1) + " " + x).trim(); }
  return o.slice(0, 5);
}
function esticar() {
  $$(".primeiro .nome span").forEach(s => { s.style.fontSize = "100px"; const w = s.parentElement.clientWidth; s.style.fontSize = Math.min(150, 100 * w / s.offsetWidth * .995) + "px"; });
}
function rankings() {
  const anos = Object.keys(D.years).filter(y => y !== "all").reverse(), t = estado.tipo;
  const d = estado.periodo === "ult30" ? D.ult30 : D.years[estado.periodo], xs = d[t].map(x => t === "artists" ? [x[0], "", x[1]] : [x[1], x[0], x[2]]);
  const nome = estado.periodo === "ult30" ? "nos últimos 30 dias" : estado.periodo === "all" ? "em todo o histórico" : `em ${estado.periodo}`;
  const cab = capa("<h1>Rankings</h1>", `${num(d.n)} scrobbles ${nome}, de ${num(d.ua)} artistas e ${num(d.ut)} faixas.`, escolha("periodo", [["ult30", "30 dias"], ...anos.map(a => [a, a]), ["all", "Tudo"]], estado.periodo, 48) + escolha("tipo", [["artists", "Artistas"], ["albums", "Álbuns"], ["tracks", "Faixas"]], t, 90));
  if (!xs.length) return void ($("#tela").innerHTML = cab + `<div class="miolo"><p class="apoio">Nada tocou neste período.</p></div>`);
  const [a, b, n] = xs[0];
  $("#tela").innerHTML = cab + `<div class="miolo">${discos(xs.slice(0, 10))}<div class="primeiro"><b class="nome">${linhas(a).map(l => `<span>${esc(l)}</span>`).join("")}</b><p><span>${b ? `${esc(b)}, ` : ""}<b class="n">${plural(n, "vez", "vezes")}</b></span></p></div>`
    + `<ol class="elenco" start="2">${xs.slice(1).map((x, i) => `<li style="--t:${(1.2 + 1.35 * x[2] / n).toFixed(2)}rem;--w:${100 * x[2] / n}%"><span class="p n">${i + 2}</span><b>${esc(x[0])}${x[1] ? `<small>${esc(x[1])}</small>` : ""}</b><span class="q n">${num(x[2])}</span><i></i></li>`).join("")}</ol></div>`
    + ficha("Esta capa segue as que Cesar Villela desenhou para o selo Elenco nos anos 60: alto contraste, muito branco e um pouco de vermelho. A área de cada círculo é proporcional aos scrobbles.");
  document.fonts.load("900 40px Archivo").then(esticar, esticar); esticar();
}

/* ---------- História: linhas brancas no preto ---------- */
function relevo() {
  const ms = D.months, dy = 8.4, y0 = 58, K = 97;
  const linha = (m, i) => {
    const y = y0 + i * dy, mx = Math.max(1, ...m.h), P = Array.from({ length: K }, (_, k) => { // média gaussiana das horas vizinhas, com a noite emendando na madrugada
      const h = k / (K - 1) * 24 - .5; let a = 0, b = 0;
      for (let j = -3; j < 27; j++) { const w = Math.exp(-((h - j) ** 2) / .42); a += w * m.h[(j + 24) % 24]; b += w; }
      return [4 + k * 326 / (K - 1), y - 46 * a / b / mx];
    });
    return `<path data-i="${i}" d="${curva(P)}"/>`;
  };
  const H = y0 + ms.length * dy;
  return `<svg class="relevo" viewBox="0 0 360 ${H + 20}" role="img" aria-label="Uma linha por mês; a altura mostra em que horas do dia houve mais scrobbles">${ms.map(linha).join("")}${ms.map((m, i) => m.m.endsWith("-01") || !i ? `<text x="336" y="${y0 + i * dy + 4}">${m.m.slice(0, 4)}</text>` : "").join("")}${[0, 6, 12, 18, 24].map(h => `<text x="${4 + h * 326 / 24}" y="${H + 14}" text-anchor="${h === 0 ? "start" : h === 24 ? "end" : "middle"}">${h}h</text>`).join("")}</svg>`;
}
function colunas() {
  const ms = D.months, mx = Math.max(...ms.map(m => m.n)), L = 34, w = (360 - L) / ms.length, H = 200, y = v => 6 + 172 * (1 - v / mx), passo = mx > 1000 ? 500 : 200;
  let s = `<svg class="esfrega" id="colunas" viewBox="0 0 360 ${H}" role="img" aria-label="Scrobbles por mês, divididos por família de gênero"><rect id="faixa" y="0" width="${w}" height="178" fill="#fff" opacity=".2"/>`;
  for (let v = 0; v <= mx; v += passo) s += `<path d="M${L} ${y(v)}H360" stroke="var(--linha)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`;
  ms.forEach((m, i) => {
    let ac = 0; const x = L + i * w + .8;
    for (const [k] of D.macro) { const v = m.g[k]; if (!v) continue; const h = y(ac) - y(ac + v); ac += v; s += `<rect x="${x.toFixed(1)}" y="${y(ac).toFixed(1)}" width="${(w - 1.6).toFixed(1)}" height="${Math.max(.5, h - (h > 2.4 ? 1 : 0)).toFixed(1)}" fill="${cor(k)}"/>`; }
    if (m.m.endsWith("-01")) s += `<text x="${x}" y="${H - 4}">${m.m.slice(0, 4)}</text>`;
  });
  return s + "</svg>";
}
const PARES = { mpb: ["#2a78d6", "#ffd23e", "#fff"], metal: ["#c8431a", "#0b0b0b", "#ffd9b8"], prog: ["#0f7d57", "#ffcf6b", "#0b2b3a"], punk: ["#f0b400", "#0b0b0b", "#e2261c"], post: ["#d55181", "#1b0f2b", "#ffd6e6"], alt: ["#0a7a0a", "#e9f2c8", "#12210f"], brock: ["#6250d6", "#ffb3c7", "#1a1240"], classic: ["#d63a39", "#ffe3a1", "#33120f"], other: ["#77727c", "#efe9f5", "#1f1c22"] };
function tempo() {
  const ms = [...D.months].reverse();
  return secao("A que horas, mês a mês", "Uma linha por mês, da meia-noite à meia-noite. Toque numa linha ou arraste o controle.", `${relevo()}${agulha("agR", D.months.length - 1, D.months.length - 1, "Mês")}<p class="leitura" id="lerR"></p>`)
    + secao("Quanto e de quê", "", `${colunas()}${agulha("agC", D.months.length - 1, D.months.length - 1, "Mês")}<p class="leitura" id="lerC"></p>${legenda()}<details><summary>Ver em tabela</summary><table><tr><th>Mês</th><th>Mais ouvido</th><th>Scrobbles</th></tr>${ms.map(m => `<tr><td>${mesCurto(m.m)}</td><td>${m.top ? esc(m.top[0]) : ""}</td><td class="n">${num(m.n)}</td></tr>`).join("")}</table></details>`)
    + secao("Se cada mês fosse um disco", "O artista mais ouvido de cada mês. As capas são inventadas: o nome sorteia o desenho e o gênero dá a cor.", `<ul class="parede">${ms.map((m, i) => `<li${i >= 12 ? " hidden" : ""}>${m.top ? capinha(m.top[0] + m.m, PARES[m.tm] || PARES.other) : capinha("silêncio", ["#111", "#222", "#333"])}<b>${m.top ? esc(m.top[0]) : "Silêncio"}</b><small>${mesCurto(m.m)}</small></li>`).join("")}</ul>${verMais(ms.length, 12)}`)
    + secao("Estreias de cada ano", "Quem você conheceu em cada ano e mais ouviu desde então.", `<div class="fatos">${Object.entries(D.bestDisc).reverse().map(([y, xs]) => `<div><b class="g">${y}</b>${lista(xs.map(a => [a[0], "", num(a[1])]), 4)}</div>`).join("")}</div>`)
    + secao("Marcos", "O que tocava em cada número redondo.", lista(D.miles.map(m => [m[2], `${m[1]}, em ${data(m[3])}`, `nº ${num(m[0])}`]).reverse()));
}
function relogio() {
  const mx = Math.max(...D.heat.flat()), h = D.heat[0].map((_, i) => D.heat.reduce((a, r) => a + r[i], 0)), d = D.heat.map(r => r.reduce((a, b) => a + b, 0));
  const ph = h.indexOf(Math.max(...h)), pd = d.indexOf(Math.max(...d)), L = 30, w = (360 - L) / 24, a = 30;
  const cel = D.heat.map((r, i) => `<text x="0" y="${i * a + 19}">${DIAS[i].slice(0, 3)}</text>` + r.map((v, j) => `<rect x="${(L + j * w + .6).toFixed(1)}" y="${i * a + 1}" width="${(w - 1.2).toFixed(1)}" height="${a - 2}" fill="#fff" fill-opacity="${(.06 + .94 * (v / mx) ** .8).toFixed(2)}"/>`).join("")).join("");
  const cheia = D.heat.flat().indexOf(mx);
  return secao("Dia e hora", `Você ouve mais por volta das ${ph}h, e ${DIAS[pd]} é o dia mais cheio.`, `<svg class="esfrega" id="calor" viewBox="0 0 360 ${7 * a + 20}" role="img" aria-label="Scrobbles por dia da semana e hora">${cel}${[0, 6, 12, 18].map(x => `<text x="${L + x * w}" y="${7 * a + 15}">${x}h</text>`).join("")}<rect id="mira" width="${w}" height="${a}" fill="none" stroke="#fff" stroke-width="3"/></svg>${agulha("agH", 167, cheia, "Dia e hora")}<p class="leitura" id="lerH"></p>`)
    + secao("Turnos", "Quem aparece num turno bem mais do que na média.", `<div class="fatos">${D.dayparts.map(p => `<div><h3>${p.name}, ${p.range}</h3><b class="g n">${num(p.share, 1)}%</b>${lista(p.artists.slice(0, 3).map(a => [a[0], "", num(a[1], 1) + " vezes a média"]))}</div>`).join("")}</div>`)
    + secao("A cara de cada dia", "O artista mais característico de cada dia da semana.", lista(D.weekdays.map((w, i) => w.lift[0] ? [w.lift[0][0], maiusc(DIAS[i]), num(w.lift[0][1], 1) + " vezes a média"] : null).filter(Boolean), 7));
}
function recordes() {
  const R = D.rec, q = xs => enumera(xs.map(a => `${esc(a[0])} (${num(a[1])})`)), [bd, ad, td, ls] = [R.bestDay[0], R.artistDay[0], R.trackDay[0], R.longSess];
  return secao("Recordes", "", `<div class="fatos">${[
    fato("Dia mais cheio", `${num(bd[1])} scrobbles`, `Em ${data(bd[0])}: ${q(bd[2])}`),
    fato("Maratona de um artista", `${num(ad[2])} de ${esc(ad[1])}`, `Tudo em ${data(ad[0])}`),
    fato("Faixa mais repetida num dia", `${num(td[3])} vezes`, `${esc(td[2])}, de ${esc(td[1])}, em ${data(td[0])}`),
    fato("Sequência mais longa", `${num(R.streak[0])} dias seguidos`, `De ${data(R.streak[1])} a ${data(R.streak[2])}`),
    fato("Maior silêncio", `${num(R.gap[0])} dias`, `Entre ${data(R.gap[1])} e ${data(R.gap[2])}`),
    fato("Sessão mais longa", `${num(ls[3], 1)} horas`, `${num(ls[2])} faixas em ${data(ls[0])}: ${q(ls[4])}`)].join("")}</div>`)
    + secao("Álbuns ouvidos inteiros", `Dias em que tocaram pelo menos 80% das faixas conhecidas de um álbum. Aconteceu ${num(D.fullAlb.total)} vezes.`, lista(D.fullAlb.top.map(a => [a[1], a[0], plural(a[2], "vez", "vezes")])))
    + secao("Companhias constantes", `Artistas presentes em mais meses, de ${D.nMonths} possíveis.`, lista(D.loyal.map(a => [a[0], "", `${a[1]} meses`])))
    + secao("Paixões relâmpago", "Quase tudo o que você ouviu deles coube em 30 dias.", lista(D.flash.map(a => [a[0], `a partir de ${data(a[3])}`, `${a[1]}% de ${num(a[2])}`])))
    + secao("Sumidos há mais de um ano", "", lista(D.forgot.map(a => [a[0], `última vez em ${data(a[2])}`, num(a[1])])))
    + secao("Artistas de uma música só", "Pelo menos para você.", lista(D.oneSong.map(a => [a[1], a[0], `${a[2]} de ${a[3]}`])));
}
function numeros() {
  const m = D.math, W = 360, H = 320, L = 42, w = W - L - 6, h = H - 36, X = v => L + w * v, Y = v => 8 + h * (1 - v);
  const grade = [0, .25, .5, .75, 1].map(v => `<path d="M${L} ${Y(v)}H${W - 6}" stroke="var(--linha)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v * 100}%</text>${v % .5 ? "" : `<text x="${X(v)}" y="${H - 8}" text-anchor="${v === 1 ? "end" : v ? "middle" : "start"}">${v * 100}%</text>`}`).join("");
  const cam = [[0, 0], ...m.lorenz].map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("");
  const xm = Math.log10(Math.max(1000, m.n)), ym = Math.log10(m.rank[0][1] * 1.3), lx = v => X(Math.log10(v) / xm), ly = v => Y(Math.log10(v) / ym), reta = k => Math.exp(m.ic + m.slope * Math.log(k));
  const eixo = [1, 10, 100, 1000].map(v => `${Math.log10(v) <= ym ? `<path d="M${L} ${ly(v)}H${W - 6}" stroke="var(--linha)"/><text x="${L - 6}" y="${ly(v) + 4}" text-anchor="end">${num(v)}</text>` : ""}<text x="${lx(v)}" y="${H - 8}" text-anchor="${v === 1 ? "start" : v === 1000 ? "end" : "middle"}">${num(v)}º</text>`).join("");
  const k300 = Math.min(300, m.n), k0 = Math.max(1, Math.exp((m.ic - ym * Math.LN10) / -m.slope)), lider = m.rank[0]; // a reta entra no gráfico em k0
  return secao("Curva de Lorenz", `Artistas do menos ao mais ouvido na horizontal; fatia acumulada dos scrobbles na vertical. A área entre a curva e a diagonal dá o coeficiente de Gini: ${num(m.gini, 2)}.`, `<svg viewBox="0 0 ${W} ${H}" style="max-width:520px;margin-top:14px" role="img" aria-label="Curva de Lorenz, Gini ${num(m.gini, 2)}">${grade}<path d="${cam}L${X(1)} ${Y(1)}L${X(0)} ${Y(0)}" fill="#fff" fill-opacity=".09"/><path d="M${X(0)} ${Y(0)}L${X(1)} ${Y(1)}" stroke="#ababab" stroke-dasharray="4 4"/><path d="${cam}" fill="none" stroke="#fff" stroke-width="2.5"/><text x="${X(.44)}" y="${Y(.58)}" text-anchor="end">igualdade perfeita</text></svg>`)
    + secao("Lei de Zipf", `Posição no ranking contra scrobbles, em escala log-log. A reta ajustada aos ${k300} primeiros tem expoente ${num(m.slope, 2)} e R² de ${num(m.r2, 3)}; na lei de Zipf o expoente é −1.`, `<svg viewBox="0 0 ${W} ${H}" style="max-width:520px;margin-top:14px" role="img" aria-label="Scrobbles por posição, em escala logarítmica">${eixo}<path d="M${lx(k0)} ${ly(reta(k0))}L${lx(k300)} ${ly(reta(k300))}" stroke="var(--metal)" stroke-width="2.5"/>${m.rank.map(p => `<circle cx="${lx(p[0]).toFixed(1)}" cy="${ly(p[1]).toFixed(1)}" r="3.6" fill="#fff" stroke="#000"/>`).join("")}<text x="${lx(1) + 4}" y="${ly(lider[1]) + 22}" style="paint-order:stroke;stroke:#000;stroke-width:5px;fill:#fff">${esc(lider[2])}</text></svg>`)
    + secao("Outras medidas", "", `<div class="fatos">${[
      fato("Índice h", num(m.h), `${m.h} artistas têm pelo menos ${m.h} scrobbles cada. O das faixas é ${m.htr}.`),
      fato("Metade de tudo", `${num(m.half)} artistas`, `São ${pct(m.half, m.n)} dos artistas. Os dez primeiros somam ${num(m.top10, 1)}%.`),
      fato("Artistas efetivos", num(m.effN), `Exponencial da entropia de Shannon, de ${num(m.H, 2)} nats: a diversidade de quem ouvisse ${num(m.effN)} artistas em partes iguais.`),
      fato("Ouvidos uma só vez", num(m.once), `${pct(m.once, m.n)} dos artistas, a cauda longa da curva.`)].join("")}</div>`)
    + secao("Diversidade por ano", "Artistas efetivos em cada ano.", lista(m.years.map(y => [String(y[0]), `${num(y[2])} artistas; o líder tem ${num(y[3], 1)}%`, num(y[1])]).reverse()));
}
function historia() {
  $("#tela").innerHTML = capa("<h1>História</h1>", `${num(D.meta.activeDays)} dias com música, de ${num(D.meta.span)} possíveis.`, escolha("parte", [["tempo", "Tempo"], ["relogio", "Relógio"], ["recordes", "Recordes"], ["numeros", "Números"]], estado.parte, 70)) + { tempo, relogio, recordes, numeros }[estado.parte]()
    + ficha("Esta capa segue a de <i>Unknown Pleasures</i>, do Joy Division, em que Peter Saville usou o gráfico das ondas de rádio de um pulsar." + (estado.parte === "tempo" ? " Aqui cada linha usa a própria escala: mostra a forma do mês, e a quantidade está no gráfico seguinte." : ""));
  const ms = D.months, top3 = m => m.top3.length ? `<br>${enumera(m.top3.map(a => `${esc(a[0])} (${num(a[1])})`))}` : "";
  if ($(".relevo")) {
    const ps = $$(".relevo path"), ag = $("#agR");
    ligar($(".relevo"), ag, (x, y) => Math.max(0, Math.min(ms.length - 1, Math.round((y - 50) / 8.4))), i => {
      ps.forEach((p, j) => p.setAttribute("class", j === i ? "forte" : ""));
      const m = ms[i], p = m.h.indexOf(Math.max(...m.h));
      dizer($("#lerR"), ag, `<b>${maiusc(mes(m.m))}</b><br>${m.n ? `${plural(m.n, "scrobble", "scrobbles")}, mais por volta das ${p}h` : "Nenhum scrobble"}`);
    });
    const ac = $("#agC"), w = 326 / ms.length;
    ligar($("#colunas"), ac, x => Math.max(0, Math.min(ms.length - 1, Math.floor((x - 34) / w))), i => { $("#faixa").setAttribute("x", 34 + i * w); dizer($("#lerC"), ac, `<b>${maiusc(mes(ms[i].m))}</b>: ${plural(ms[i].n, "scrobble", "scrobbles")}${top3(ms[i])}`); });
  }
  if ($("#calor")) {
    const w = 330 / 24, ag = $("#agH");
    ligar($("#calor"), ag, (x, y) => { const j = Math.floor((x - 30) / w), i = Math.floor(y / 30); return j < 0 || j > 23 || i < 0 || i > 6 ? null : i * 24 + j; }, k => { const i = Math.floor(k / 24), j = k % 24; $("#mira").setAttribute("x", 30 + j * w); $("#mira").setAttribute("y", i * 30); dizer($("#lerH"), ag, `<b>${maiusc(DIAS[i])}, das ${j}h às ${j + 1}h</b><br>${plural(D.heat[i][j], "scrobble", "scrobbles")}`); });
  }
}

/* ---------- Gêneros: supergráfica dos anos 70 ---------- */
const CURTO = { mpb: "MPB", metal: "Metal", prog: "Prog", punk: "Punk", post: "Pós-punk", alt: "Alternativo", brock: "Rock BR", classic: "Clássico", other: "Outros" };
const sobre = k => `var(--s-${k})`;
function faixas(W) {
  const Q = D.quarters.filter(q => q.n), H = 300, T = 276, x = i => i * W / (Q.length - 1);
  const ac = Q.map(q => { let s = 0; return [0, ...D.macro.map(([k]) => (s += q.g[k] / q.n) * T)]; });
  const borda = (j, volta) => { const P = ac.map((a, i) => [x(i), a[j]]); if (volta) P.reverse(); return P.map((p, i) => { if (!i) return `${volta ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const m = (P[i - 1][0] + p[0]) / 2; return `C${m.toFixed(1)} ${P[i - 1][1].toFixed(1)} ${m.toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }).join(""); };
  const em = (j, v) => { const q = v / W * (Q.length - 1), i = Math.min(Q.length - 2, Math.floor(q)), f = q - i; return ac[i][j] + (ac[i + 1][j] - ac[i][j]) * f * f * (3 - 2 * f); };
  let s = "", t = "";
  D.macro.forEach(([k], j) => {
    s += `<path d="${borda(j)}${borda(j + 1, true)}Z" fill="${cor(k)}" stroke="var(--capa)" stroke-width="2.5"/>`;
    const meia = CURTO[k].length * 4.6 + 4; let b = 0, lx = 0, ly = 0;
    for (let c = meia + 4; c < W - meia - 4; c += 4) { let s0 = 0, s1 = T; for (let d = -meia; d <= meia; d += meia / 4) { s0 = Math.max(s0, em(j, c + d)); s1 = Math.min(s1, em(j + 1, c + d)); } if (s1 - s0 > b) { b = s1 - s0; lx = c; ly = (s0 + s1) / 2; } }
    if (b > 15) t += `<text x="${lx}" y="${ly + 5}" text-anchor="middle" style="fill:${sobre(k)}">${CURTO[k]}</text>`;
  });
  const anos = Q.map((q, i) => q.q.endsWith("T1") && i ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" style="fill:var(--na-capa);font-size:13px">${q.q.slice(0, 4)}</text>` : "").join("");
  return `<svg class="faixas" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fatia de cada família de gênero, trimestre a trimestre">${s}${t}${anos}<path id="corte" stroke="#fff" stroke-width="3" d="M0 0V${T}"/></svg>`;
}
function generos() {
  const Q = D.quarters.filter(q => q.n), fams = D.macro.filter(m => m[2]).sort((a, b) => (a[0] === "other") - (b[0] === "other") || b[2] - a[2]), mxf = Math.max(...fams.map(f => f[2])), W = document.documentElement.clientWidth;
  const mxd = Math.max(...D.decades.map(d => d[1])), dtot = D.decades.reduce((a, d) => a + d[1], 0), topo = D.decades.findIndex(d => d[1] === mxd), ptot = D.countries.reduce((a, c) => a + c[1], 0);
  $("#tela").innerHTML = `<header class="capa"><div class="miolo"><h1>Gêneros</h1></div>${faixas(W)}<div class="miolo">${agulha("agG", Q.length - 1, Q.length - 1, "Trimestre")}<p class="leitura" id="lerG"></p></div></header>`
    + secao("As famílias", "A altura da faixa acompanha quanto você ouviu. Toque para abrir os gêneros.", `<div style="margin-top:14px">${fams.map(([k, n, v]) => `<details class="fam" style="--c:${cor(k)};--nc:${sobre(k)};--altura:${Math.round(46 + 60 * v / mxf)}px;--w:calc(100% - 14px)"><summary><span>${esc(n)}</span><span class="n">${pct(v, D.meta.n)}</span></summary>${lista(D.genres.filter(g => g.macro === k).map(g => [g.name, enumera(g.top.slice(0, 4).map(a => a[0])), num(g.n)]), 12)}</details>`).join("")}</div>`)
    + secao("De que década", `Cada artista conta na década em que se firmou. ${num(D.pre90, 1)}% do que você ouve vem de antes de 1990.`, `<div class="arcos" style="--k:${D.decades.length}">${D.decades.map((d, i) => `<button type="button" data-dec="${i}" aria-pressed="${i === topo}" aria-label="Anos ${d[0]}: ${num(d[1])} scrobbles"><span>${pct(d[1], dtot, 0)}</span><i style="--h:${(82 * d[1] / mxd).toFixed(1)}%"></i><span>${String(d[0]).slice(2)}</span></button>`).join("")}</div><p class="leitura" id="lerD" aria-live="polite"></p>`)
    + secao("Quanto é brasileiro", "", `<ol class="br">${D.brYear.map(b => `<li><span>${b[0]}</span><i style="--w:${b[1]}%"></i><span class="n">${num(b[1], 0)}%</span></li>`).join("")}</ol>`)
    + secao("De onde vem", "", lista(D.countries.map(c => [c[0], enumera(c[2].map(a => a[0])), pct(c[1], ptot)])))
    + ficha("Esta capa segue as faixas coloridas que cobriam paredes, vans e discos nos anos 70.", `Gênero, década e país foram atribuídos artista por artista e cobrem ${num(D.meta.coverage, 1)}% dos scrobbles.`);
  const ag = $("#agG");
  ligar($(".faixas"), ag, x => Math.round(x / W * (Q.length - 1)), i => {
    const q = Q[i], o = D.macro.map(([k]) => [k, q.g[k]]).sort((a, b) => b[1] - a[1]).slice(0, 3), x = Math.max(1.5, Math.min(W - 1.5, i * W / (Q.length - 1)));
    $("#corte").setAttribute("d", `M${x} 0V276`); const [a, t] = q.q.split(" T");
    dizer($("#lerG"), ag, `<b>${["Janeiro a março", "Abril a junho", "Julho a setembro", "Outubro a dezembro"][t - 1]} de ${a}</b><br>${enumera(o.map(([k, v]) => `${CURTO[k]} ${pct(v, q.n, 0)}`))}`);
  });
  const dec = i => { const d = D.decades[i]; $$("[data-dec]").forEach((b, j) => b.setAttribute("aria-pressed", i === j)); $("#lerD").innerHTML = `<b>Anos ${d[0]}</b>: ${plural(d[1], "scrobble", "scrobbles")}<br>${enumera(d[2].map(a => esc(a[0])))}`; };
  $(".arcos").onclick = e => { const b = e.target.closest("[data-dec]"); if (b) dec(+b.dataset.dec); }; dec(topo);
}

/* ---------- Descobrir: fanzine com recortes de verdade ---------- */
const ESTRELA = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.400 20.300l1.200-6.300L3 9.600l6.300-.8z"/></svg>`, XIS = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg>`;
function recortadas(t) {
  const r = acaso(t), F = ["400 1em Ultra", "900 1em Archivo", "400 1.05em Caprasimo", "700 1.1em 'Courier Prime'", "400 .92em Climate"], C = [["#111", "#fff"], ["#fff", "#111"], ["#ff2e88", "#111"], ["#fff", "#c4005a"], ["#111", "#ffe100"], ["#12b5a6", "#111"]];
  let f = -1, c = -1;
  return `<h1 class="recortadas" aria-label="${t}">${[...t].map((l, i) => { f = (f + 1 + Math.floor(r() * 4)) % 5; c = (c + 1 + Math.floor(r() * 5)) % 6; return `<span aria-hidden="true" style="font:${F[f]};line-height:1;background:${C[c][0]};color:${C[c][1]};transform:rotate(${(r() * 12 - 6).toFixed(1)}deg) translateY(${(r() * 8 - 4).toFixed(0)}px)">${r() > .5 ? l.toUpperCase() : l}</span>`; }).join("")}</h1>`;
}
function papel(semente) { // bordas rasgadas em cima e embaixo, sempre as mesmas para o mesmo texto
  const r = acaso(semente), b = (y, s) => Array.from({ length: 23 }, (_, i) => `${(i / 22 * 100).toFixed(1)}% ${y ? `calc(100% - ${(r() * 7).toFixed(1)}px)` : (r() * 4).toFixed(1) + "px"}`);
  return `--r:${(r() * 1.4 - .7).toFixed(2)}deg;--rasgo:polygon(${[...b(0), ...b(1).reverse()].join(",")})`;
}
const temGuardado = (a, d) => guardados.some(g => id(...g) === id(a, d));
const botoes = (a, d, link, descarta = true) => `<div class="acoes">${link ? `<a class="bt cheio" target="_blank" rel="noopener" href="${esc(link[1])}">${link[0]}</a>` : ""}<a class="bt${link ? "" : " cheio"}" target="_blank" rel="noopener" href="${spotify(a, d)}">Ouvir</a><button type="button" class="bt icone" data-guarda="${esc(JSON.stringify([a, d]))}" aria-pressed="${temGuardado(a, d)}" aria-label="Guardar ${esc(a)} na minha lista">${ESTRELA}</button>${descarta ? `<button type="button" class="bt icone" data-dispensa="${esc(id(a, d))}" aria-label="Dispensar ${esc(a)}">${XIS}</button>` : ""}</div>`;
const marcas = xs => enumera(xs.map(a => `<mark>${esc(a)}</mark>`));
const posto = ([l, p]) => { const L = D.listas.find(x => x.id === l); return `${p ? `${p}º entre ${L.nome[0].toLowerCase() + L.nome.slice(1)}` : `um dos ${L.nome}`} (${L.de}${L.ano ? ", " + L.ano : ""})`; };
const recorteBanca = x => `<article class="recorte" style="${papel(x.u)}"><div class="de"><span>${esc(x.f)}</span><span>${data(x.d).slice(0, -5)}</span></div><h3>${esc(x.a)}</h3><p class="disco">${esc(x.al)}</p><p class="porque">${x.q ? esc(x.q) : "A resenha"} cita ${marcas(x.c)}.${x.l === "en" ? " O texto é em inglês." : ""}</p>${botoes(x.a, x.al, ["Ler", x.u])}</article>`;
const recorteLista = ([a, d, ano, onde, k]) => `<article class="recorte" style="${papel(a + d)}"><div class="comcapa">${capinha(a + d, [["#ff2e88", "#111", "#fff"], ["#111", "#ffe100", "#ff2e88"], ["#12b5a6", "#111", "#ffe100"], ["#fff", "#111", "#ff2e88"]][Math.floor(acaso(d)() * 4)])}<div><h3>${esc(a)}</h3><p class="disco">${esc(d)}, ${ano}</p></div></div><p class="porque">${maiusc(enumera(onde.slice(0, 3).map(posto)))}. ${k ? `Você ouviu o artista ${plural(k, "vez", "vezes")}, mas nada deste disco.` : "Você nunca ouviu."}</p>${botoes(a, d)}</article>`;
const soltas = (xs, k) => `<ul class="solta">${xs.map((x, i) => `<li${i >= corta(xs.length, k) ? " hidden" : ""}><a target="_blank" rel="noopener" href="${esc(x.u)}">${esc(x.t.replace(/\s*\|\s*Alta Fidelidade$/, ""))}</a><small>${esc(x.f)}${x.k === "video" ? ", em vídeo" : ""}, ${diaMes(x.d)}. ${x.c.length ? `Fala de ${enumera(x.c.slice(0, 4).map(esc))}.` : ""}</small></li>`).join("")}</ul>${verMais(xs.length, k)}`;

function muro() {
  const L = D.listas.find(l => l.id === estado.lista) || D.listas[0], n = L.n, C = n <= 100 ? 20 : n <= 210 ? 21 : n <= 500 ? 25 : 36, c = 360 / C, faltam = L.itens.filter(i => i[4] === 0 && !dispensados.has(id(i[1], i[2])));
  $("#muro").innerHTML = `<p class="placar n">${num(L.ouvidos)} <small>de ${num(n)} ouvidos</small></p><p class="apoio">${esc(L.de)}${L.ano ? ", " + L.ano : ""}: ${esc(L.sobre)}. <a href="${esc(L.url)}" target="_blank" rel="noopener">Ver a lista</a></p>
    <svg class="muro" viewBox="0 0 360 ${Math.ceil(n / C) * c}" role="img" aria-label="Um quadrado por disco da lista">${L.itens.map((i, k) => `<rect class="s${i[4]}" x="${(k % C * c + 1).toFixed(1)}" y="${(Math.floor(k / C) * c + 1).toFixed(1)}" width="${(c - 2).toFixed(1)}" height="${(c - 2).toFixed(1)}"/>`).join("")}<rect class="mira" width="${c}" height="${c}"/></svg>
    ${agulha("agL", n - 1, Math.max(0, L.itens.indexOf(faltam[0])), "Disco da lista")}<div id="lerL" style="min-height:10.5em"></div>
    <div class="legenda"><span><i class="q2"></i>ouvido</span><span><i class="q1"></i>uma ou duas faixas</span><span><i class="q0"></i>falta ouvir</span></div>
    ${L.itens[0][0] ? `<h3 style="margin-top:22px">Os mais bem colocados que faltam</h3>${lista(faltam.slice(0, 20).map(i => [i[2], `${i[1]}, ${i[3]}`, `${i[0]}º`]), 5)}` : ""}`;
  const ag = $("#agL"), diz = i => ["Este disco ainda não apareceu no seu histórico.", "Você ouviu uma ou duas faixas.", "Você já ouviu.", "Há mais de um disco com este nome, então não dá para saber qual você ouviu."][i[4]] + (i[4] === 0 && i[5] > 2 ? ` Do artista, ouviu ${num(i[5])} vezes, em outros discos ou coletâneas.` : "");
  ligar($(".muro"), ag, (x, y) => { const k = Math.floor(y / c) * C + Math.floor(x / c); return x >= 0 && x < 360 && k < n ? k : null; }, k => {
    const i = L.itens[k], m = $(".mira"); m.setAttribute("x", k % C * c); m.setAttribute("y", Math.floor(k / C) * c);
    dizer($("#lerL"), ag, `<p class="leitura"><b>${i[0] ? i[0] + "º. " : ""}${esc(i[2])}</b>, de ${esc(i[1])} (${i[3]}).<br>${diz(i)}</p>${botoes(i[1], i[2], null, false)}`);
  });
}
function descobrir() {
  const B = D.banca, discosB = B.discos.filter(x => !dispensados.has(id(x.a, x.al))), sem = D.semana.itens.filter(x => !dispensados.has(id(x[0], x[1]))), revistas = B.fontes.length;
  $("#tela").innerHTML = capa(recortadas("Descobrir"), `Quem recomenda aqui é gente: ${revistas} revistas, blogs e canais, e ${D.listas.length} listas de críticos.`)
    + (guardados.length ? secao("Minha lista", "Fica guardada só neste aparelho.", `<ul class="lista">${guardados.map(([a, d]) => `<li><b>${esc(a)}</b><span></span>${d ? `<small>${esc(d)}</small>` : ""}<div style="grid-column:1/-1">${botoes(a, d, null, false)}</div></li>`).join("")}</ul>`) : "")
    + secao("Direto da banca", "Discos de artistas que você não ouve, em resenhas que citam artistas que você ouve. Quem fez a comparação foi o crítico.", discosB.slice(0, 5).map(recorteBanca).join("") + (discosB.length > 5 ? `<div id="resto" hidden>${discosB.slice(5).map(recorteBanca).join("")}</div><button type="button" class="bt mais" data-resto>Ver mais ${discosB.length - 5}</button>` : "") || `<p class="apoio">Nenhuma resenha nova por enquanto. Os sites são lidos uma vez por dia.</p>`)
    + secao("Cinco para a semana", `Sorteados na segunda, ${diaMes(D.semana.desde)}, entre os discos mais bem colocados nas listas que você ainda não ouviu. Pesa o que você ouviu nos últimos 90 dias.`, sem.map(recorteLista).join("") || `<p class="apoio">Você já resolveu todos. Na segunda-feira chegam outros.</p>`)
    + secao("Os muros", "Cada quadrado é um disco. Preencha ouvindo.", `<select class="campo" id="qual" aria-label="Lista">${D.listas.map(l => `<option value="${l.id}"${l.id === estado.lista ? " selected" : ""}>${esc(l.nome)}</option>`).join("")}</select><div id="muro"></div>`)
    + (B.leituras.length ? secao("Para ler e ver", "Listas, entrevistas e vídeos que passam por artistas que você ouve.", soltas(B.leituras, 5)) : "")
    + (B.sobre.length ? secao("Sobre quem você já ouve", "", soltas(B.sobre, 5)) : "")
    + ficha("Esta capa segue os fanzines punk, feitos de recorte, cola e fotocópia.", `Fontes lidas todo dia: ${enumera(B.fontes.map(esc))}. O app conta as citações e leva você ao texto original.`, dispensados.size ? `<button type="button" class="bt" id="volta">Trazer de volta ${plural(dispensados.size, "dispensado", "dispensados")}</button>` : "");
  $("#qual").onchange = e => { estado.lista = e.target.value; muro(); }; muro();
}

/* ---------- navegação ---------- */
const telas = { inicio, rankings, historia, generos, descobrir };
const atual = () => telas[location.hash.slice(1)] ? location.hash.slice(1) : "inicio";
function mostrar(topo) {
  const k = atual(), troca = () => {
    document.body.dataset.tela = k; telas[k]();
    $$("nav a").forEach(a => a.hash === "#" + k ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    const c = getComputedStyle(document.body).getPropertyValue("--capa").trim(); $("#cor").content = c;
    if (topo) scrollTo(0, 0);
  };
  if (topo && document.startViewTransition && !matchMedia("(prefers-reduced-motion:reduce)").matches) document.startViewTransition(troca); else troca();
}
function manter(f) { const y = scrollY; f(); scrollTo(0, y); }
document.addEventListener("click", e => {
  const p = s => e.target.closest(s), b = p("[data-escolha] button"), g = p("[data-guarda]"), x = p("[data-dispensa]"), m = p("[data-mais]"), r = p("[data-resto]");
  if (b) { const nome = b.parentElement.dataset.escolha; estado[nome] = b.dataset.v; manter(() => mostrar()); $(`[data-escolha="${nome}"] [data-v="${b.dataset.v}"]`).focus({ preventScroll: true }); }
  else if (m) { $$("[hidden]", m.previousElementSibling).forEach(l => { l.hidden = false; }); m.remove(); }
  else if (r) { $("#resto").hidden = false; r.remove(); }
  else if (g) {
    const [a, d] = JSON.parse(g.dataset.guarda), tem = temGuardado(a, d);
    guardados = tem ? guardados.filter(q => id(...q) !== id(a, d)) : [...guardados, [a, d]]; guarda.por("guardados", guardados);
    $$("[data-guarda]").filter(q => q.dataset.guarda === g.dataset.guarda).forEach(q => q.setAttribute("aria-pressed", !tem)); // a lista se refaz na próxima visita, sem a tela pular
  } else if (x) { dispensados.add(x.dataset.dispensa); guarda.por("dispensados", [...dispensados]); x.closest(".recorte").remove(); }
  else if (e.target.id === "volta") { dispensados.clear(); guarda.por("dispensados", []); mostrar(true); }
});
addEventListener("hashchange", () => D && mostrar(true));
let largura = innerWidth; addEventListener("resize", () => { if (D && innerWidth !== largura) { largura = innerWidth; manter(() => mostrar()); } });
async function carregar() {
  const r = await fetch("dados.json"); if (!r.ok) throw new Error(r.status);
  const novo = await r.json(), mudou = !D || novo.atualizado !== D.atualizado; D = novo; return mudou;
}
carregar().then(() => mostrar()).catch(e => { console.error(e); $("#tela").innerHTML = `<p class="carregando">Não consegui carregar os dados. Confira a internet e abra o app de novo.</p>`; });
// O app fica aberto em segundo plano: ao voltar, busca o que mudou.
document.addEventListener("visibilitychange", () => { if (!document.hidden && D) carregar().then(m => m && manter(() => mostrar())).catch(() => {}); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
