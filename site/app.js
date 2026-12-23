"use strict";
let D = null;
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
const maiusc = s => s[0].toUpperCase() + s.slice(1);
const plural = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;
const faixas = n => plural(n, "faixa", "faixas");
const enumera = xs => xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " e " + xs.at(-1);
const semanaDe = s => {
  const a = new Date(s + "T12:00"), b = new Date(a); b.setDate(b.getDate() + 6);
  return `${a.getDate()}${a.getMonth() === b.getMonth() ? "" : ` ${M3[a.getMonth()]}`} a ${b.getDate()} ${M3[b.getMonth()]} ${b.getFullYear()}`;
};
/** O dia em Brasília de um instante qualquer, como 2026-12-23. */
const emBrasilia = q => new Date(q).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const guarda = {
  ler(k, v) { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } },
  por(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento, segue sem lembrar */ } },
};
const estado = { periodo: "ult30", tipo: "albums", parte: "tempo", lista: "br500", familia: 0, semana: "", estacao: "", posicao: {} };
const listaGuardada = k => { const v = guarda.ler(k, null); return Array.isArray(v) ? v : null; };
let guardados = (listaGuardada("guardados") || (listaGuardada("quero") || []).map(a => [a, ""])).filter(g => Array.isArray(g) && typeof g[0] === "string");
const dispensados = new Set(listaGuardada("dispensados") || []);
const id = (a, d) => `${a}|${d}`;
const larga = () => matchMedia("(min-width:1000px)").matches; // o mesmo limite de estilo.css

/* ---------- peças ---------- */
const secao = (t, sub, corpo) => `<section><h2>${t}</h2>${sub ? `<p class="fraca">${sub}</p>` : ""}${corpo}</section>`;
const nota = (...ps) => `<footer class="nota">${ps.filter(Boolean).map(p => `<p>${p}</p>`).join("")}</footer>`;
const seletor = (nome, ops, atual, rotulo) => `<div class="seletor" role="group" aria-label="${rotulo}" data-escolha="${nome}">${ops.map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${k === atual}">${t}</button>`).join("")}</div>`;
const agulha = (i, max, v, nome) => `<input class="agulha" id="${i}" type="range" min="0" max="${max}" value="${v}" aria-label="${nome}">`;
const corta = (n, k) => n > k + 2 ? k : n;
const verMais = (n, k) => n > corta(n, k) ? `<button type="button" class="bt mais" data-mais>Ver mais ${n - k}</button>` : "";
/** Linhas [nome, detalhe, valor]; com `medida`, o traço de baixo cresce com o quarto item. */
const lista = (xs, k = 5, medida = false) => `<ul class="linhas${medida ? " medida" : ""}">${xs.map(([a, b, c, v], i) => `<li${i >= corta(xs.length, k) ? " hidden" : ""}${medida ? ` style="--x:${v}%"` : ""}><span class="um">${esc(a)}</span><span class="n">${esc(c)}</span>${b ? `<small class="um">${esc(b)}</small>` : ""}</li>`).join("")}</ul>${verMais(xs.length, k)}`;
const fato = (t, g, p) => `<div><h3>${t}</h3><b class="n">${g}</b><p>${p}</p></div>`;
const spotify = (...q) => `https://open.spotify.com/search/${encodeURIComponent(q.filter(Boolean).join(" "))}`;
/** Reserva a altura do maior texto possível, para nada em volta se mexer quando ele troca. */
const reservar = (el, textos) => { let m = 0; for (const t of textos) { el.innerHTML = t; m = Math.max(m, el.getBoundingClientRect().height); } el.style.minHeight = Math.ceil(m) + "px"; };
/** Liga um desenho a um controle deslizante: tocar ou arrastar no desenho move o controle, e vice-versa. */
function ligar(desenho, controle, achar, ler) {
  const ir = i => { if (i == null || i < 0) return; controle.value = i; controle.setAttribute("aria-valuetext", ler(+i)); };
  const em = e => { const b = desenho.getBoundingClientRect(), v = desenho.viewBox.baseVal; ir(achar((e.clientX - b.left) / b.width * v.width + v.x, (e.clientY - b.top) / b.height * v.height + v.y)); };
  let preso = false;
  desenho.addEventListener("pointerdown", e => { preso = true; em(e); });
  desenho.addEventListener("pointermove", e => { if (preso || e.pointerType === "mouse") em(e); });
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) desenho.addEventListener(t, () => { preso = false; });
  controle.addEventListener("input", () => ir(+controle.value));
  ir(+controle.value);
}

/** No computador não há dedo: o mouse segura o dial e puxa. */
function arrastar(el) {
  let x0 = null, s0 = 0, andou = false;
  el.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button) return; x0 = e.clientX; s0 = el.scrollLeft; andou = false; });
  el.addEventListener("pointermove", e => {
    if (x0 === null) return; const d = e.clientX - x0;
    if (!andou && Math.abs(d) > 4) { andou = true; el.setPointerCapture(e.pointerId); el.style.scrollSnapType = "none"; el.classList.add("preso"); }
    if (andou) el.scrollLeft = s0 - d;
  });
  const solta = () => { x0 = null; el.style.scrollSnapType = ""; el.classList.remove("preso"); };
  for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, solta);
  el.addEventListener("click", e => { if (andou) { e.stopPropagation(); e.preventDefault(); andou = false; } }, true);
}

/* ---------- vinil e CD ---------- */
const luz = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const tintaSobre = (fundo, ...tenta) => tenta.find(c => contraste(fundo, c) >= 5) || (contraste(fundo, "#ffffff") > contraste(fundo, "#161615") ? "#ffffff" : "#161615");
const ponto = (r, g) => `${(r * Math.sin(g * Math.PI / 180)).toFixed(2)} ${(-r * Math.cos(g * Math.PI / 180)).toFixed(2)}`;
const fatia = (r, a, b, r0 = 0) => `M${ponto(r0, a)}L${ponto(r, a)}A${r} ${r} 0 ${+(b - a > 180)} 1 ${ponto(r, b)}L${ponto(r0, b)}${r0 ? `A${r0} ${r0} 0 ${+(b - a > 180)} 0 ${ponto(r0, a)}` : ""}Z`;
function moldes() {
  // O brilho fica parado, porque a luz não gira com o disco.
  const brilho = [40, 220].map(c => [21, 17, 13, 9, 5].map(m => `<path d="${fatia(98, c - m, c + m, 38)}" fill="#fff" fill-opacity=".028"/>`).join("")).join("");
  const sulcos = [95, 91.5, 88, 84.5, 78, 74.5, 71, 67.500, 61, 57.5, 54, 50.5, 47].map(r => `<circle r="${r}" stroke="var(--sulco)" stroke-width=".8" fill="none"/>`).join("") + [81.2, 64.2, 43].map(r => `<circle r="${r}" stroke="#000" stroke-opacity=".55" stroke-width="1.6" fill="none"/>`).join("");
  const arco = ["#dfe0df", "#f7f7f5", "#d3e6e4", "#dbe3f1", "#ecdfee", "#f7ead9", "#eceedb", "#d6d8d8", "#c9cbcb"], N = 180;
  const mistura = (a, b, t) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
  const prata = Array.from({ length: N }, (_, i) => { const p = (i / N * 2 % 1) * arco.length, k = Math.floor(p); return `<path d="${fatia(98, i * 360 / N - .6, (i + 1) * 360 / N + .6, 12)}" fill="${mistura(arco[k], arco[(k + 1) % arco.length], p - k)}"/>`; }).join("");
  $("#moldes").innerHTML = `<g id="pvc"><circle r="99" fill="var(--pvc)" stroke="var(--sulco)"/>${sulcos}${brilho}</g><g id="prata"><circle r="99" fill="#d4d5d4"/>${prata}<circle r="98.500" fill="none" stroke="#9a9b99" stroke-width="1"/></g>`
    + `<g id="miolo"><circle r="37" fill="#e9eae8" stroke="#a5a6a3" stroke-width=".8"/><circle r="27" fill="var(--prato)" stroke="#a5a6a3" stroke-width=".8"/><circle r="19" fill="none" stroke="#a5a6a3" stroke-width=".8"/><circle r="12.500" fill="var(--vao)"/></g>`;
}
const semCor = ["#f6f6f2", "#dcdcd5", "#8a8a84"];
const selo = c => { c = c || semCor; return `<circle r="36" fill="${c[0]}"/><path d="M-34.980 8.500A36 36 0 0 0 34.980 8.500Z" fill="${c[1]}"/><circle r="32.500" fill="none" stroke="${c[2]}" stroke-width="1.100"/><circle r="2.600" fill="var(--prato)"/>`; };
const impressao = c => { c = c || semCor; return `<path d="M-94.920 20A97 97 0 0 0 94.920 20Z" fill="${c[0]}"/><path d="M-94.920 20H94.920L96.250 12H-96.250Z" fill="${c[1]}"/><path d="M-96.490 10H96.490" stroke="${c[2]}" stroke-width="1.400"/><use href="#miolo"/>`; };
const vinil = c => `<use href="#pvc"/>${selo(c)}`, cd = c => `<use href="#prata"/>${impressao(c)}`;
const disquinho = (ehCd, c) => `<svg viewBox="-100 -100 200 200" aria-hidden="true">${ehCd ? `<g transform="scale(.76)">${cd(c)}</g>` : vinil(c)}</svg>`;

/* ---------- Início: o toca-discos ---------- */
const BRACO = 203, EIXO = [316, 44], PRATO = [132, 132];
function anguloDoBraco(f) { // f vai de 0, em janeiro e na borda, a 1, em dezembro e junto ao selo
  const dx = EIXO[0] - PRATO[0], dy = PRATO[1] - EIXO[1], d = Math.hypot(dx, dy), r = 101 - 58 * f;
  return Math.atan2(dx, dy) * 180 / Math.PI - Math.acos((d * d + BRACO * BRACO - r * r) / (2 * d * BRACO)) * 180 / Math.PI;
}
const fracao = iso => { const y = +iso.slice(0, 4), a = Date.UTC(y, 0, 1); return (Date.parse(iso + "T00:00Z") - a) / (Date.UTC(y + 1, 0, 1) - a); };
function inicio() {
  const S = D.semanas, U = S.length - 1, mx = Math.max(...S.map(s => s[1])), u = D.ult30, dif = u.n - u.antes;
  const parado = Math.floor((Date.now() - new Date(D.meta.last.replace(" ", "T") + "-03:00")) / 864e5);
  const velho = Math.floor((Date.now() - Date.parse(D.atualizado)) / 864e5), hoje = emBrasilia(Date.now());
  const quando = new Date(D.atualizado).toLocaleString("pt-BR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  let antes = "";
  const marcas = S.map(s => { const m = s[0].slice(0, 7), r = m !== antes && +m.slice(5) % 3 === 1 ? (m.endsWith("01") ? m.slice(0, 4) : M3[+m.slice(5) - 1]) : ""; antes = m; return `<i style="--h:${(3 + 88 * s[1] / mx).toFixed(1)}px"${r ? ` data-m="${r}"` : ""}></i>`; }).join("");
  $("#tela").innerHTML = "<h1>Início</h1>" + (velho >= 2 ? `<p class="aviso" role="status">Estes dados são de ${velho} dias atrás. Se você está com internet, a importação parou.</p>` : parado >= 7 ? `<p class="aviso" role="status">Nada novo há ${parado} dias. Se você ouviu música nesse tempo, confira a conexão com o Spotify.</p>` : "")
    + `<div class="apar"><div class="movel deck${guarda.ler("parado", false) ? " parado" : ""}" id="deck"><svg viewBox="0 0 354 264" aria-hidden="true">
      <circle cx="132" cy="132" r="118" fill="var(--prato)"/><circle cx="132" cy="132" r="113.500" fill="none" stroke="var(--metal)" stroke-width="2.200" stroke-dasharray="1.500 5.630"/>
      <g fill="none" stroke="var(--vao)" stroke-opacity=".55"><circle cx="132" cy="132" r="96"/><circle cx="132" cy="132" r="84"/></g><circle cx="132" cy="132" r="3" fill="var(--metal)"/>
      <g id="corpo"></g></svg>
      <div class="roda"><div class="gira"><svg viewBox="-100 -100 200 200" aria-hidden="true"></svg></div></div>
      <svg class="cima" viewBox="0 0 354 264" aria-hidden="true">
      <circle cx="316" cy="44" r="19" fill="var(--prato)"/>
      <g transform="translate(316 44)"><g class="braco"><path d="M0 -16V188" stroke="var(--metal)" stroke-width="5" stroke-linecap="round"/><rect x="-7.500" y="-27" width="15" height="17" rx="2" fill="var(--tinta)"/><rect x="-6" y="183" width="12" height="24" rx="2" fill="#d9d9d3" stroke="#6d6d68"/></g><circle r="7" fill="var(--painel)" stroke="var(--metal)" stroke-width="2"/></g>
      </svg><button type="button" class="toca" aria-label="Disco girando" aria-pressed="${!guarda.ler("parado", false)}"></button></div>
      <div class="placa"><p class="fraca um" id="q"></p><h2 class="um" id="a"></h2><p class="um" id="d"></p><p class="fraca um" id="c"></p></div>
      <div class="dial"><div class="fita" tabindex="0" role="slider" aria-label="Semana" aria-valuemin="0" aria-valuemax="${U}">${marcas}</div></div>
      <div class="par"><button type="button" class="bt" data-passo="-1">Anterior</button><button type="button" class="bt" data-passo="1">Seguinte</button></div>
      <ol class="fixas"><li></li><li></li></ol></div><div class="resto">`
    + secao("Últimos 30 dias", `${faixas(u.n)}, ${dif ? `${num(Math.abs(dif))} a ${dif > 0 ? "mais" : "menos"} que` : "o mesmo que"} nos 30 dias anteriores`, lista(u.artists.slice(0, 5).map(a => [a[0], "", num(a[1]), 100 * a[1] / u.artists[0][1]]), 5, true))
    + secao("Tocou por último", "", lista(D.recentes.map(r => [r[1], r[0], (r[3].slice(0, 10) === hoje ? "" : data(r[3]).slice(0, -5) + ", ") + r[3].slice(11)]), 5))
    + (u.novos.length ? secao("Estreantes dos últimos 30 dias", `${plural(u.novos.length, "artista que você nunca tinha ouvido", "artistas que você nunca tinha ouvido")}`, lista(u.novos.map(a => [a[0], "", plural(a[1], "vez", "vezes")]), 5)) : "")
    + nota("Toque no disco para parar ou voltar a girar.", "O braço do toca-discos anda da borda ao selo de janeiro a dezembro. Quando o disco é de 1990 em diante, entra um CD e o braço descansa. As cores do selo lembram a capa; os brancos ainda estão sem cor.", `${faixas(D.meta.n)} desde ${diaMes(D.meta.first)} de ${D.meta.first.slice(0, 4)}. Atualizado em ${quando}.`) + "</div>";
  const f = $(".fita"), braco = $(".braco"), [volta, vai] = $$("[data-passo]");
  const achada = S.findIndex(s => s[0] === estado.semana);
  let i = achada < 0 ? U : achada, disco = null;
  const diz = () => {
    estado.semana = i === U ? "" : S[i][0];
    const s = S[i], t = s[2][0], d = s[3];
    $("#q").textContent = semanaDe(s[0]); $("#a").textContent = t ? t[0] : "Silêncio";
    $("#d").textContent = d ? d[0] + (d[1] && !d[0].includes(d[1]) ? `, ${d[1]}` : "") : "\u00a0"; $("#c").textContent = t ? `${num(t[1])} de ${faixas(s[1])}` : "Nenhuma faixa";
    const chave = d ? id(t[0], d[0]) : "";
    if (chave !== disco) { disco = chave; 
      $("#corpo").innerHTML = d ? `<use href="#${d[2] ? "prata" : "pvc"}" transform="translate(132 132) scale(${d[2] ? .76 : 1.08})"/>` : "";
      $(".gira svg").innerHTML = d ? d[2] ? `<g transform="scale(${.76 / 1.08})">${impressao(d[3])}</g>` : selo(d[3]) : "";
    }
    braco.style.transform = `rotate(${(d && !d[2] ? anguloDoBraco(fracao(s[0])) : 5).toFixed(2)}deg)`;
    $$(".fixas li").forEach((l, j) => { const x = s[2][j + 1]; l.innerHTML = x ? `<span class="um">${esc(x[0])}</span><span class="n">${num(x[1])}</span>` : ""; });
    volta.disabled = i === 0; vai.disabled = i === U; f.setAttribute("aria-valuenow", i); f.setAttribute("aria-valuetext", `${$("#q").textContent}: ${$("#a").textContent}`);
  };
  const gira = () => { $(".roda").style.transform = `rotate(${(f.scrollLeft - U * 12 - 6) * 2 % 360}deg)`; }; // o dial empurra o disco com a mão
  $(".toca").onclick = e => { const p = $("#deck").classList.toggle("parado"); guarda.por("parado", p); e.currentTarget.setAttribute("aria-pressed", !p); };
  const por = () => { f.scrollLeft = i * 12 + 6; };
  f.onscroll = () => { const k = Math.max(0, Math.min(U, Math.round((f.scrollLeft - 6) / 12))); if (k !== i) { i = k; diz(); } gira(); };
  arrastar(f);
  const passo = p => { i = Math.max(0, Math.min(U, i + p)); por(); diz(); gira(); };
  volta.onclick = () => passo(-1); vai.onclick = () => passo(1);
  f.onkeydown = e => { const p = { ArrowLeft: -1, ArrowRight: 1, Home: -U, End: U }[e.key]; if (p) { e.preventDefault(); passo(p); } };
  por(); diz(); gira();
}

/* ---------- Rankings: a prateleira ---------- */
const lombada = ([a, al, n, ano, ehCd, c]) => {
  const f = c ? c[0] : "#fdfdfb";
  return `<li title="${esc(`${al}, ${a}`)}"><div class="lomba${ehCd ? " cd" : ""}" style="--c:${c ? f : "var(--branco)"};--k:${tintaSobre(f, ...(c ? [c[2], c[1]] : []))};--f:${c ? c[1] : "#d8d8d1"}"><b class="um">${esc(al)}</b><span class="um">${esc(a)}${ano && !al.includes(ano) ? `, ${ano}` : ""}</span></div><span class="n">${num(n)}</span></li>`;
};
function rankings() {
  const anos = Object.keys(D.years).filter(y => y !== "all").sort().reverse(), t = estado.tipo, p = estado.periodo, d = p === "ult30" ? D.ult30 : D.years[p];
  const xs = t === "albums" && p === "all" ? D.estante : d[t], quantos = t === "albums" && !larga() ? 12 : 15;
  let corpo;
  if (!xs.length) corpo = `<p class="fraca" style="margin-top:18px">Nada tocou neste período.</p>`;
  else if (t === "albums") { const k = corta(xs.length, quantos); corpo = `<ol class="pilha">${xs.map((x, i) => i < k ? lombada(x) : lombada(x).replace("<li", "<li hidden")).join("")}</ol>${verMais(xs.length, quantos)}`; }
  else corpo = lista(xs.map(x => t === "artists" ? [x[0], "", num(x[1]), 100 * x[1] / xs[0][1]] : [x[1], x[0], num(x[2]), 100 * x[2] / xs[0][2]]), quantos, true);
  $("#tela").innerHTML = "<h1>Rankings</h1><div class=\"apar\">" + seletor("tipo", [["albums", "Discos"], ["artists", "Artistas"], ["tracks", "Faixas"]], t, "O que contar") + seletor("periodo", [["ult30", "30 dias"], ["all", "Tudo"], ...anos.map(a => [a, a])], p, "Período") + `</div><div class="resto">${corpo}`
    + nota(t === "albums" ? "Lombadas com pontas transparentes são de CD, para os discos de 1990 em diante. As cores lembram a capa de cada disco; os brancos ainda estão sem cor." : "", `${faixas(d.n)} de ${plural(d.ua, "artista", "artistas")} no período.`) + "</div>";
}

/* ---------- História: o sulco ---------- */
const SULCO = { R: 156, r: 44 };
function tempo() {
  const y0 = +D.months[0].m.slice(0, 4), nAnos = +D.months.at(-1).m.slice(0, 4) - y0 + 1, P = (SULCO.R - 8 - SULCO.r) / (nAnos + .5), mx = Math.max(...D.semanas.map(s => s[1]));
  const raio = t => SULCO.R - 2 - P * (t + .5), W = D.semanas.filter(s => s[1]).map(s => { const f = fracao(s[0]), y = +s[0].slice(0, 4) - y0, t = Math.max(0, y + f), r = raio(t), h = Math.max(.8, (P - 3) * s[1] / mx / 2); return `<path data-m="${s[0].slice(0, 7)}" d="M${ponto(r - h, f * 360)}L${ponto(r + h, f * 360)}"/>`; }).join("");
  tempo.achar = (x, y) => { const g = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1, k = Math.max(0, Math.min(nAnos - 1, Math.round((SULCO.R - 2 - Math.hypot(x, y)) / P - .5 - g))), a = Date.UTC(y0 + k, 0, 1), m = new Date(a + g * (Date.UTC(y0 + k + 1, 0, 1) - a) + 432e5).toISOString().slice(0, 7); const i = D.months.findIndex(q => q.m === m); return i < 0 ? null : i; };
  let esp = ""; for (let t = 0; t <= nAnos; t += 1 / 60) esp += (esp ? "L" : "M") + ponto(raio(t), t * 360);
  const fim = D.months.length - 1;
  return `<div class="apar"><svg class="esfrega" id="sulco" viewBox="-177 -177 354 354" role="img" aria-label="Faixas por semana, numa espiral em que cada volta é um ano"><circle r="${SULCO.R}" fill="var(--pvc)"/><path d="${esp}" fill="none" stroke="var(--sulco)"/><g stroke="var(--risco)" stroke-width="3.2">${W}</g><circle r="${SULCO.r - 4}" id="selo"/><text id="ano" text-anchor="middle" y="-9" style="font-size:22px;font-weight:650"></text><circle r="3" fill="var(--chao)"/>`
    + [["jan", 0, -163, 0], ["abr", 0, -163, 90], ["jul", 0, 173, 0], ["out", 0, -163, -90]].map(([m, x, y, g]) => `<text x="${x}" y="${y}" text-anchor="middle" transform="rotate(${g})">${m}</text>`).join("")
    + `</svg>${agulha("agM", fim, fim, "Mês")}</div><div class="resto"><div class="leitura"><h2 class="um" id="mq"></h2><p class="fraca um" id="mn"></p></div><ol class="fixas"><li></li><li></li><li></li></ol>`
    + nota("A agulha começa na borda, em janeiro, e cada volta é um ano. Quanto mais comprido o risco, mais você ouviu naquela semana. O selo tem as cores do disco mais ouvido do ano.",
      D.meta.noise ? `Aqui e no Relógio entram ${num(D.meta.noise)} faixas de chuva e ruído para concentração, que ficam fora dos rankings.` : "",
      D.meta.dobras ? `O Last.fm marcou ${num(D.meta.dobras)} faixas em dobro, quase todas em 2023 e no começo de 2024. Cada uma conta uma vez só, por isso o total é menor que o de lá.` : "") + "</div>";
}
function relogio() {
  const mx = Math.max(...D.heat.flat()), h = D.heat[0].map((_, i) => D.heat.reduce((a, r) => a + r[i], 0)), d = D.heat.map(r => r.reduce((a, b) => a + b, 0));
  const ph = h.indexOf(Math.max(...h)), pd = d.indexOf(Math.max(...d)), L = 34, w = (354 - L) / 24, a = 28, cheia = D.heat.flat().indexOf(mx);
  const cel = D.heat.map((r, i) => `<text x="0" y="${i * a + 19}">${DIAS[i].slice(0, 3)}</text>` + r.map((v, j) => `<rect x="${(L + j * w + .7).toFixed(1)}" y="${i * a + 1}" width="${(w - 1.4).toFixed(1)}" height="${a - 2}" fill="var(--tinta)" fill-opacity="${(.05 + .95 * (v / mx) ** .8).toFixed(2)}"/>`).join("")).join("");
  return `<div class="apar"><section style="margin-top:26px"><h2>Dia e hora</h2><p class="fraca">Você ouve mais por volta das ${ph}h, e ${DIAS[pd]} é o dia mais cheio.</p><svg class="esfrega" id="calor" style="margin-top:14px" viewBox="0 0 354 ${7 * a + 20}" role="img" aria-label="Faixas por dia da semana e hora">${cel}${[0, 6, 12, 18].map(x => `<text x="${L + x * w}" y="${7 * a + 15}">${x}h</text>`).join("")}<rect id="mira" width="${w}" height="${a}" fill="none" stroke="var(--agulha)" stroke-width="3"/></svg>${agulha("agH", 167, cheia, "Dia e hora")}<div class="leitura"><h2 class="um" id="hq"></h2><p class="fraca um" id="hn"></p></div></section></div><div class="resto">`
    + D.dayparts.map(p => secao(`${p.name}, ${num(p.share, 0)}%`, `Das ${p.range.replace("h às", " às")}, quem aparece bem mais do que na média`, lista(p.artists.slice(0, 3).map(a => [a[0], "", `${num(a[1], 1)}×`])))).join("")
    + secao("A cara de cada dia", "Quem aparece naquele dia bem mais do que na média", lista(D.weekdays.map((w, i) => w.lift[0] ? [w.lift[0][0], maiusc(DIAS[i]), `${num(w.lift[0][1], 1)}×`] : null).filter(Boolean), 7)) + "</div>";
}
function recordes() {
  const R = D.rec, q = xs => enumera(xs.map(a => `${esc(a[0])} (${num(a[1])})`)), [bd, ad, td, ls] = [R.bestDay[0], R.artistDay[0], R.trackDay[0], R.longSess];
  return `<div class="apar"><div class="fatos" style="margin-top:14px">${[
    fato("Dia mais cheio", faixas(bd[1]), `Em ${data(bd[0])}: ${q(bd[2])}`),
    fato("Maratona de um artista", `${num(ad[2])} de ${esc(ad[1])}`, `Tudo em ${data(ad[0])}`),
    fato("Faixa mais repetida num dia", `${num(td[3])} vezes`, `${esc(td[2])}, de ${esc(td[1])}, em ${data(td[0])}`),
    fato("Sequência mais longa", `${num(R.streak[0])} dias seguidos`, `De ${data(R.streak[1])} a ${data(R.streak[2])}`),
    fato("Maior silêncio", `${num(R.gap[0])} dias`, `Entre ${data(R.gap[1])} e ${data(R.gap[2])}`),
    fato("Sessão mais longa", `${num(ls[3], 1)} horas`, `${faixas(ls[2])} em ${data(ls[0])}: ${q(ls[4])}`)].join("")}</div></div>`
    + `<div class="resto">` + secao("Discos ouvidos inteiros", `Dias em que tocaram pelo menos 80% das faixas conhecidas de um disco. Aconteceu ${num(D.fullAlb.total)} vezes.`, lista(D.fullAlb.top.map(a => [a[1], a[0], plural(a[2], "vez", "vezes")])))
    + secao("Companhias constantes", `Artistas presentes em mais meses, de ${D.nMonths} possíveis`, lista(D.loyal.map(a => [a[0], "", `${a[1]} meses`])))
    + secao("Paixões relâmpago", "A maior parte do que você ouviu deles coube em 30 dias", lista(D.flash.map(a => [a[0], `a partir de ${data(a[3])}`, `${a[1]}% de ${num(a[2])}`])))
    + secao("Sumidos há mais de um ano", "", lista(D.forgot.map(a => [a[0], `última vez em ${data(a[2])}`, num(a[1])])))
    + secao("Artistas de uma música só", "Pelo menos para você", lista(D.oneSong.map(a => [a[1], a[0], `${a[2]} de ${a[3]}`]))) + "</div>";
}
function numeros() {
  const m = D.math, W = 354, H = 310, L = 42, w = W - L - 6, h = H - 36, X = v => L + w * v, Y = v => 8 + h * (1 - v);
  const grade = [0, .25, .5, .75, 1].map(v => `<path d="M${L} ${Y(v)}H${W - 6}" stroke="var(--linha)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v * 100}%</text>${v % .5 ? "" : `<text x="${X(v)}" y="${H - 8}" text-anchor="${v === 1 ? "end" : v ? "middle" : "start"}">${v * 100}%</text>`}`).join("");
  const cam = [[0, 0], ...m.lorenz].map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("");
  const xm = Math.log10(Math.max(1000, m.n)), ym = Math.log10(m.rank[0][1] * 1.3), lx = v => X(Math.log10(v) / xm), ly = v => Y(Math.log10(v) / ym), reta = k => Math.exp(m.ic + m.slope * Math.log(k));
  const eixo = [1, 10, 100, 1000].map(v => `${Math.log10(v) <= ym ? `<path d="M${L} ${ly(v)}H${W - 6}" stroke="var(--linha)"/><text x="${L - 6}" y="${ly(v) + 4}" text-anchor="end">${num(v)}</text>` : ""}<text x="${lx(v)}" y="${H - 8}" text-anchor="${v === 1 ? "start" : v === 1000 ? "end" : "middle"}">${num(v)}º</text>`).join("");
  const k300 = Math.min(300, m.n), k0 = Math.max(1, Math.exp((m.ic - ym * Math.LN10) / -m.slope)), lider = m.rank[0]; // a reta entra no gráfico em k0
  return `<div class="apar"><section style="margin-top:26px"><h2>Curva de Lorenz</h2><p class="fraca">Artistas do menos ao mais ouvido na horizontal; fatia acumulada das faixas na vertical. A área entre a curva e a diagonal dá o coeficiente de Gini: ${num(m.gini, 2)}.</p><svg viewBox="0 0 ${W} ${H}" style="margin-top:14px" role="img" aria-label="Curva de Lorenz, Gini ${num(m.gini, 2)}">${grade}<path d="M${X(0)} ${Y(0)}L${X(1)} ${Y(1)}" stroke="var(--metal)" stroke-dasharray="4 4"/><path d="${cam}" fill="none" stroke="var(--tinta)" stroke-width="2.5"/><text x="${X(.44)}" y="${Y(.58)}" text-anchor="end">igualdade perfeita</text></svg></section>`
    + secao("Lei de Zipf", `Posição no ranking contra número de faixas, em escala log-log. A reta ajustada aos ${k300} primeiros tem expoente ${num(m.slope, 2)} e R² de ${num(m.r2, 3)}; na lei de Zipf o expoente é −1.`, `<svg viewBox="0 0 ${W} ${H}" style="margin-top:14px" role="img" aria-label="Faixas por posição, em escala logarítmica">${eixo}<path d="M${lx(k0)} ${ly(reta(k0))}L${lx(k300)} ${ly(reta(k300))}" stroke="var(--agulha)" stroke-width="2.5"/>${m.rank.map(p => `<circle cx="${lx(p[0]).toFixed(1)}" cy="${ly(p[1]).toFixed(1)}" r="3.4" fill="var(--tinta)" stroke="var(--chao)"/>`).join("")}<text x="${lx(1) + 4}" y="${ly(lider[1]) + 22}">${esc(lider[2])}</text></svg>`)
    + `</div><div class="resto">` + secao("Outras medidas", "", `<div class="fatos">${[
      fato("Índice h", num(m.h), `${m.h} artistas têm pelo menos ${m.h} faixas ouvidas cada. O das faixas é ${m.htr}.`),
      fato("Metade de tudo", `${num(m.half)} artistas`, `São ${pct(m.half, m.n)} dos artistas. Os dez primeiros somam ${num(m.top10, 1)}%.`),
      fato("Artistas efetivos", num(m.effN), `Exponencial da entropia de Shannon, de ${num(m.H, 2)} nats: a diversidade de quem ouvisse ${num(m.effN)} artistas em partes iguais.`),
      fato("Ouvidos uma só vez", num(m.once), `${pct(m.once, m.n)} dos artistas, a cauda longa da curva.`)].join("")}</div>`)
    + secao("Diversidade por ano", "Artistas efetivos em cada ano", lista(m.years.map(y => [String(y[0]), `${num(y[2])} artistas; o líder tem ${num(y[3], 1)}%`, num(y[1])]).reverse())) + "</div>";
}
function historia() {
  $("#tela").innerHTML = "<h1>História</h1>" + seletor("parte", [["tempo", "Tempo"], ["relogio", "Relógio"], ["recordes", "Recordes"], ["numeros", "Números"]], estado.parte, "Parte") + { tempo, relogio, recordes, numeros }[estado.parte]();
  if ($("#sulco")) {
    const ms = D.months, riscos = $$("#sulco [data-m]");
    ligar($("#sulco"), $("#agM"), tempo.achar, i => {
      const m = ms[i], y = m.m.slice(0, 4), c = (D.years[y]?.albums[0] || [])[5] || semCor, ano = $("#ano");
      riscos.forEach(r => { const on = r.dataset.m === m.m; r.style.stroke = on ? "var(--agulha)" : ""; });
      $("#selo").setAttribute("fill", c[0]); $("#selo").setAttribute("stroke", c[1]); ano.textContent = y; ano.style.fill = tintaSobre(c[0], c[2], c[1]);
      const n = D.disc.find(x => x[0] === m.m);
      $("#mq").textContent = maiusc(mes(m.m)); $("#mn").textContent = m.n ? `${faixas(m.n)}${n && n[1] ? `, ${plural(n[1], "artista novo", "artistas novos")}` : ""}` : "Nenhuma faixa";
      $$(".fixas li").forEach((l, j) => { const x = m.top3[j]; l.innerHTML = x ? `<span class="um">${esc(x[0])}</span><span class="n">${num(x[1])}</span>` : ""; });
      return `${mes(m.m)}: ${faixas(m.n)}`;
    });
  }
  if ($("#calor")) {
    const w = 320 / 24, a = 28;
    ligar($("#calor"), $("#agH"), (x, y) => { const j = Math.floor((x - 34) / w), i = Math.floor(y / a); return j < 0 || j > 23 || i < 0 || i > 6 ? null : i * 24 + j; }, k => {
      const i = Math.floor(k / 24), j = k % 24; $("#mira").setAttribute("x", 34 + j * w); $("#mira").setAttribute("y", i * a);
      $("#hq").textContent = `${maiusc(DIAS[i])}, das ${j}h às ${j + 1}h`; $("#hn").textContent = faixas(D.heat[i][j]); return $("#hq").textContent + ": " + $("#hn").textContent;
    });
  }
}

/* ---------- Gêneros: o tocador de CD ---------- */
function generos() {
  const fams = D.macro.filter(m => m[2]).sort((a, b) => (a[0] === "other") - (b[0] === "other") || b[2] - a[2]), tot = fams.reduce((a, f) => a + f[2], 0), Q = D.quarters.filter(q => q.n);
  const mxq = Math.max(...Q.flatMap(q => fams.map(f => q.g[f[0]] / q.n))), dtot = D.decades.reduce((a, d) => a + d[1], 0), mxd = Math.max(...D.decades.map(d => d[1])), ptot = D.countries.reduce((a, c) => a + c[1], 0);
  let ac = 0; const cortes = fams.map(f => { const a = ac; ac += 360 * f[2] / tot; return [a, ac]; });
  $("#tela").innerHTML = `<h1>Gêneros</h1><div class="apar"><div class="movel cdp"><div id="cdg" role="img" aria-label="Fatia de cada família de gêneros"><svg viewBox="-100 -100 200 200"><use href="#prata"/></svg><svg class="fatias" viewBox="-100 -100 200 200"><g id="setor"></g><g stroke="#8b8c89" stroke-width=".9">${cortes.map(([a]) => `<path d="M${ponto(38, a)}L${ponto(98, a)}"/>`).join("")}</g><use href="#miolo"/></svg></div>
      <div class="visor"><h2 class="um" id="gn"></h2><span class="n" id="gp"></span><p class="fraca um" id="ga"></p></div>
      <div class="par"><button type="button" class="bt" data-salto="-1">Anterior</button><button type="button" class="bt" data-salto="1">Seguinte</button></div></div>
      <div class="barras" id="gq"></div><div class="eixo"><span>${Q[0].q.slice(0, 4)}</span><span>parte de cada trimestre</span><span>${Q.at(-1).q.slice(0, 4)}</span></div></div>
      <div id="gs"></div><div class="resto">`
    + secao("De que década", `Cada artista conta na década em que se firmou. ${num(D.pre90, 0)}% do que você ouve vem de antes de 1990.`, lista(D.decades.map(d => [`Anos ${d[0]}`, enumera(d[2].map(a => a[0])), pct(d[1], dtot, d[1] / dtot < .01 ? 1 : 0), 100 * d[1] / mxd]), 12, true))
    + secao("De onde vem", "", lista(D.countries.map(c => [c[0], enumera(c[2].map(a => a[0])), pct(c[1], ptot, 0), 100 * c[1] / D.countries[0][1]]), 8, true))
    + secao("Quanto é brasileiro", "Por ano", lista(D.brYear.map(b => [String(b[0]), "", `${num(b[1], 0)}%`, b[1]]), 12, true))
    + nota(`Gênero, década e país foram atribuídos artista por artista e cobrem ${num(D.meta.coverage, 0)}% das faixas.`) + "</div>";
  const de = k => D.genres.filter(g => g.macro === fams[k][0]), sub = k => {
    const gs = de(k).map(g => [g.name, enumera(g.top.slice(0, 4).map(a => a[0])), num(g.n)]), ruido = fams[k][0] === "other" ? D.meta.noise : 0, sem = fams[k][2] - de(k).reduce((a, g) => a + g.n, 0) - ruido;
    return lista([...gs, ...(sem > 0 ? [["Sem gênero anotado", "Artistas que você ouviu poucas vezes", num(sem)]] : []), ...(ruido ? [["Chuva e ruído", "Para dormir ou se concentrar", num(ruido)]] : [])], larga() ? 4 : 12);
  };
  reservar($("#gs"), fams.map((_, k) => sub(k)));
  let volta = 0;
  const diz = k => {
    estado.familia = k = (k + fams.length) % fams.length; const f = fams[k];
    $("#setor").innerHTML = `<path class="setor" d="${fatia(98, ...cortes[k], 36)}"/>`; $("#gn").textContent = f[1];
    volta += ((-(cortes[k][0] + cortes[k][1]) / 2 - volta) % 360 + 540) % 360 - 180; $(".fatias").style.transform = `rotate(${volta.toFixed(2)}deg)`; // pelo caminho mais curto
    $("#gp").textContent = pct(f[2], tot);
    $("#ga").textContent = faixas(f[2]); $("#gs").innerHTML = sub(k);
    $("#gq").innerHTML = Q.map(q => `<i style="--h:${(100 * q.g[f[0]] / q.n / mxq).toFixed(1)}%" title="${q.q}: ${pct(q.g[f[0]], q.n, 0)}"></i>`).join("");
  };
  $$("[data-salto]").forEach(b => { b.onclick = () => diz(estado.familia + +b.dataset.salto); });
  $("#cdg").onclick = e => { const b = $("#cdg").getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, g = ((Math.atan2(x, -y) * 180 / Math.PI - volta) % 360 + 360) % 360; diz(cortes.findIndex(([a, z]) => g >= a && g < z)); };
  diz(Math.min(estado.familia, fams.length - 1)); requestAnimationFrame(() => requestAnimationFrame(() => $(".fatias")?.classList.add("anda")));
}

/* ---------- Descobrir: o rádio ---------- */
const temGuardado = (a, d) => guardados.some(g => id(...g) === id(a, d));
const botGuarda = (a, d, classe = "guardar") => `<button type="button" class="${classe}" data-guarda="${esc(JSON.stringify([a, d]))}" aria-pressed="${temGuardado(a, d)}">${temGuardado(a, d) ? "Guardado" : "Guardar"}</button>`;
const posto = ([l, p]) => { const L = D.listas.find(x => x.id === l); return `${p ? `${p}º entre ${L.nome[0].toLowerCase() + L.nome.slice(1)}` : `um dos ${L.nome.replace(/^Os /, "")}`} (${L.de})`; };
const solto = (xs, k) => `<ul class="solta">${xs.map((x, i) => `<li${i >= corta(xs.length, k) ? " hidden" : ""}><a target="_blank" rel="noopener" href="${esc(x.u)}">${esc(x.t.replace(/\s*\|\s*Alta Fidelidade$/, ""))}</a><small>${esc(x.f)}, ${data(emBrasilia(x.d)).slice(0, -5)}</small></li>`).join("")}</ul>${verMais(xs.length, k)}`;
function estacoes(discos) {
  const F = [...new Set(discos.map(x => x.f))], c = $(".est"), bs = $$("button", c), pos = estado.posicao, cen = b => b.offsetLeft + b.offsetWidth / 2 - c.clientWidth / 2;
  const conta = x => x.n === null ? "Série do canal" : x.n ? `Você já ouviu ${plural(x.n, "vez", "vezes")}` : "Ainda não está no seu histórico";
  // Quem tem estação própria não precisa citar ninguém. Se o vídeo não é sobre um disco, a frase do título fica no texto, inteira.
  const cita = x => "n" in x ? x.disco ? conta(x) + "." : `“${esc(x.al)}”` : `A resenha cita ${enumera(x.c.slice(0, 4).map(a => `<b>${esc(a)}</b>`))}, que você ouve.`;
  let at = -1;
  const [ler, ouvir] = $$(".radio .par a"), outra = $("#outra");
  reservar($("#rt"), discos.map(cita));
  const pinta = () => {
    const xs = discos.filter(x => x.f === F[at]), k = (pos[F[at]] || 0) % xs.length, x = xs[k];
    $("#rq").textContent = `${data(emBrasilia(x.d)).slice(0, -5)}${x.q ? `, por ${x.q}` : ""}`; $("#ra").textContent = x.a; $("#rd").textContent = x.disco === false ? conta(x) : x.al; $("#rt").innerHTML = cita(x);
    ler.href = x.u; ler.textContent = x.k === "video" ? "Ver" : "Ler"; const al = x.disco === false ? "" : x.al; ouvir.href = spotify(x.a, al); $("#rg").innerHTML = botGuarda(x.a, al, "bt"); ouvir.style.visibility = $("#rg").style.visibility = x.n === null ? "hidden" : "";
    outra.textContent = xs.length > 1 ? `Próxima (${k + 1} de ${xs.length})` : "Só esta"; outra.disabled = xs.length < 2;
  };
  const diz = k => { if (k === at) return; at = k; estado.estacao = F[k]; bs.forEach((b, j) => b.setAttribute("aria-pressed", j === k)); pinta(); };
  outra.onclick = () => { pos[F[at]] = (pos[F[at]] || 0) + 1; pinta(); };
  c.onscroll = () => { let m = 0; bs.forEach((b, j) => { if (Math.abs(cen(b) - c.scrollLeft) < Math.abs(cen(bs[m]) - c.scrollLeft)) m = j; }); diz(m); };
  bs.forEach(b => { b.onclick = () => c.scrollTo({ left: cen(b), behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); });
  arrastar(c);
  const inicio = Math.max(0, discos.findIndex(x => !("n" in x))), k0 = F.includes(estado.estacao) ? F.indexOf(estado.estacao) : F.indexOf(discos[inicio].f);
  c.scrollLeft = cen(bs[k0]); diz(k0);
}
function quadro() {
  const L = D.listas.find(l => l.id === estado.lista) || D.listas[0], faltam = L.itens.filter(i => i[4] === 0 && !dispensados.has(id(i[1], i[2])));
  $("#quadro").innerHTML = `<div class="progresso" style="--x:${100 * L.ouvidos / L.n}%"></div><p><b class="n">${num(L.ouvidos)}</b> de ${num(L.n)} ouvidos</p><p class="fraca">${esc(L.de)}${L.ano ? ", " + L.ano : ""}: ${esc(L.sobre)}. <a href="${esc(L.url)}" target="_blank" rel="noopener">Ver a lista</a></p><h3 style="margin-top:20px">${L.itens[0][0] ? "Os mais bem colocados que faltam" : "Alguns que faltam"}</h3>${lista(faltam.slice(0, 20).map(i => [i[2], i[1], i[0] ? `${i[0]}º` : String(i[3])]), 5)}`;
}
function descobrir() {
  const B = D.banca, discos = [...(B.cativos || []), ...B.discos].filter(x => !dispensados.has(id(x.a, x.al))), F = [...new Set(discos.map(x => x.f))], sem = D.semana.itens.filter(x => !dispensados.has(id(x[0], x[1])));
  $("#tela").innerHTML = "<h1>Descobrir</h1><div class=\"apar\">" + (F.length ? `<p class="fraca">Gire para trocar de revista ou canal</p><div class="dial e"><div class="est">${F.map(f => `<button type="button">${esc(f)}</button>`).join("")}</div></div>
      <div class="movel radio"><p class="fraca um" id="rq"></p><h2 class="um" id="ra"></h2><p class="um" id="rd"></p><p class="txt" id="rt"></p>
      <div class="par"><a class="bt cheio" target="_blank" rel="noopener">Ler</a><a class="bt" target="_blank" rel="noopener">Ouvir</a></div><div class="par"><div id="rg" style="display:grid"></div><button type="button" class="bt" id="outra"></button></div></div>` : `<p class="fraca">Nenhuma resenha nova por enquanto. Os sites são lidos uma vez por dia.</p>`) + `</div><div class="resto">`
    + (guardados.length ? secao("Minha lista", "Fica guardada só neste aparelho", `<ul class="sorteio">${guardados.map(([a, d]) => `<li style="grid-template-columns:minmax(0,1fr)"><div><h3 class="um">${esc(d || a)}</h3><p class="fraca um">${d ? esc(a) : ""}</p><div class="acoes"><a target="_blank" rel="noopener" href="${spotify(a, d)}">Ouvir</a>${botGuarda(a, d)}</div></div></li>`).join("")}</ul>`) : "")
    + secao("Cinco para a semana", `Sorteados na segunda, ${diaMes(D.semana.desde)}, entre os que você ainda não ouviu nas listas de críticos. Pesa o que você ouviu nos últimos 90 dias.`, sem.length ? `<ul class="sorteio">${sem.map(([a, d, ano, onde]) => `<li>${disquinho(ano >= 1990)}<div><h3 class="um">${esc(d)}</h3><p class="um">${esc(a)}, ${ano}</p><p class="fraca">${esc(maiusc(posto(onde[0])))}</p><div class="acoes"><a target="_blank" rel="noopener" href="${spotify(a, d)}">Ouvir</a>${botGuarda(a, d)}<button type="button" data-dispensa="${esc(id(a, d))}">Dispensar</button></div></div></li>`).join("")}</ul>` : `<p class="fraca">Você já resolveu todos. Na segunda-feira chegam outros.</p>`)
    + secao("Quanto falta ouvir", "", `<select class="campo" id="qual" aria-label="Lista">${D.listas.map(l => `<option value="${l.id}"${l.id === estado.lista ? " selected" : ""}>${esc(l.nome)}</option>`).join("")}</select><div id="quadro"></div>`)
    + (B.leituras.length ? secao("Para ler e ver", "Listas, entrevistas e vídeos que passam por artistas que você ouve", solto(B.leituras, 5)) : "")
    + (B.sobre.length ? secao("Sobre quem você já ouve", "", solto(B.sobre, 5)) : "")
    + nota(`Quem recomenda aqui é gente: revistas, blogs, canais e listas de críticos. O app conta as citações e leva você ao texto. Fontes lidas todo dia: ${enumera(B.fontes.map(esc))}.`)
    + (dispensados.size ? `<button type="button" class="bt mais" id="volta">Trazer de volta ${plural(dispensados.size, "dispensado", "dispensados")}</button>` : "") + "</div>";
  if (F.length) estacoes(discos);
  $("#qual").onchange = e => { estado.lista = e.target.value; quadro(); }; quadro();
}

/* ---------- Relatórios: CDs empilhados, vistos de cima ---------- */
const rel = { tipo: "albums", n: 20, modo: "mes", k: { semana: 0, mes: 0, ano: 0, tudo: 0 }, de: "", ate: "" };
let diario = null; // o que tocou em cada dia; só é buscado quando a aba abre
const abrirDiario = () => diario ||= fetch("diario.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  d.zero = Date.parse(d.inicio) / 864e5; const vistos = new Map(); // a mesma faixa em dois discos conta como uma só
  d.igual = d.faixas.map(([t, a], i) => { const k = a + "|" + t; if (!vistos.has(k)) vistos.set(k, i); return vistos.get(k); }); return d;
}).catch(e => { diario = null; throw e; });
const nDia = iso => Date.parse(iso) / 864e5, isoDe = n => new Date(n * 864e5).toISOString().slice(0, 10);
const dataCurta = iso => data(iso);
/** Os períodos possíveis de cada modo, do mais novo ao mais antigo: [texto, primeiro dia, último dia]. */
function periodos(modo) {
  if (modo === "semana") return D.semanas.map(s => [semanaDe(s[0]), nDia(s[0]), nDia(s[0]) + 6]).reverse();
  if (modo === "mes") return D.months.map(({ m }) => [mes(m), nDia(m + "-01"), Date.UTC(+m.slice(0, 4), +m.slice(5), 0) / 864e5]).reverse();
  if (modo === "ano") return Object.keys(D.years).filter(y => y !== "all").sort().reverse().map(y => [y, nDia(y + "-01-01"), nDia(y + "-12-31")]);
  if (modo === "tudo") return [[`desde ${data(D.meta.first).replace(/^\d+ /, "")}`, nDia(D.meta.first.slice(0, 10)), nDia(D.meta.last.slice(0, 10))]];
  const [a, b] = [rel.de, rel.ate].sort(); return [[a === b ? dataCurta(a) : `${dataCurta(a)} a ${dataCurta(b)}`, nDia(a), nDia(b)]];
}
/** Conta um período. Devolve as primeiras linhas [título, artista, vezes, ano, cd, cores], já em ordem.
 *  As cores são de um disco: o próprio, o da faixa ou o mais ouvido do artista no período. */
function contar(d, tipo, ini, fim, quantas = Infinity) {
  const n = new Map(), doArtista = new Map(); let total = 0;
  const soma = (m, k) => m.set(k, (m.get(k) || 0) + 1), ordem = m => [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  for (const [dia, ...xs] of d.dias) if (dia + d.zero >= ini && dia + d.zero <= fim) for (const f of xs) {
    const [, a, al] = d.faixas[f], k = tipo === "albums" ? al : tipo === "artists" ? a : d.igual[f]; total++;
    if (k >= 0) soma(n, k);
    if (al >= 0 && tipo === "artists") { if (!doArtista.has(a)) doArtista.set(a, new Map()); soma(doArtista.get(a), al); }
  }
  const cor = al => al >= 0 ? d.discos[al][4] : 0;
  const linhas = ordem(n).slice(0, quantas).map(([k, v]) => {
    if (tipo === "artists") return [d.artistas[k], "", v, 0, 0, doArtista.has(k) ? cor(ordem(doArtista.get(k))[0][0]) : 0];
    if (tipo === "tracks") { const [nome, a, al] = d.faixas[k]; return [nome, d.artistas[a], v, 0, 0, cor(al)]; }
    const [nome, a, ...ficha] = d.discos[k]; return [nome, d.artistas[a], v, ...ficha];
  });
  return { linhas, total };
}
const NOMES = { albums: ["disco", "discos", "ouvidos", "Meu"], artists: ["artista", "artistas", "ouvidos", "Meu"], tracks: ["faixa", "faixas", "ouvidas", "Minha"] };
const titulo = (tipo, n) => { const [um, muitos, ouvidos, meu] = NOMES[tipo]; return n === 0 ? "Silêncio" : n === 1 ? `${meu} ${um} mais ${ouvidos.slice(0, -1)}` : `${meu}s ${n} ${muitos} mais ${ouvidos}`; };
const CDS = { L: 354, A: 128, r: 62, passo: 57.5 };
/** Os cinco primeiros como CDs lisos, o primeiro por cima. Sem nenhum, fica só o contorno de um CD. */
const cds = (xs, chao, branco) => {
  const em = i => `cx="${CDS.r + i * CDS.passo}" cy="64"`;
  if (!xs.length) return [CDS.r - 1, 20, 8].map(r => `<circle ${em(0)} r="${r}" fill="none" stroke="#8d8d87" stroke-opacity=".6" stroke-width="1.500"/>`).join("");
  return xs.slice(0, 5).map((x, i) => { const [a, b] = x[5] || [branco, "#d8d8d1"]; return `<circle ${em(i)} r="64.500" fill="${chao}"/><circle ${em(i)} r="${CDS.r}" fill="${a}"/><circle ${em(i)} r="61.500" fill="none" stroke="#fff" stroke-opacity=".18"/><circle ${em(i)} r="20" fill="${b}"/><circle ${em(i)} r="8" fill="${chao}"/>`; }).reverse().join("");
};
const comAno = (x, tipo) => tipo === "albums" && x[3] && !x[0].includes(x[3]) ? `${x[1]}, ${x[3]}` : x[1];
const linhaRel = (x, i, tipo) => `<li><span class="pos n">${i + 1}</span><span class="um">${esc(x[0])}</span><span class="n">${num(x[2])}</span>${x[1] ? `<small class="um">${esc(comAno(x, tipo))}</small>` : ""}</li>`;

/** A imagem para compartilhar: os CDs em cima e a lista embaixo, sempre no tema claro. */
async function fotografar(r) {
  const W = 1080, N = r.linhas.length, col = N > 20 ? 2 : 1, porCol = Math.ceil(N / col), a = N <= 5 ? 118 : N <= 10 ? 102 : N <= 20 ? 82 : 78, cena = Math.round(960 * CDS.A / CDS.L), topo = cena + 270, H = Math.round(topo + porCol * a + 110);
  const tela = document.createElement("canvas"); tela.width = W; tela.height = H; const c = tela.getContext("2d");
  await Promise.all([400, 650].map(p => document.fonts.load(`${p} 40px Schibsted`)));
  const letra = (peso, t) => { c.font = `${peso} ${t}px Schibsted, system-ui, sans-serif`; }, caixa = (x, y, w, h, q, cor) => { c.fillStyle = cor; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, q) : c.rect(x, y, w, h); c.fill(); };
  const cabe = (t, w) => { if (c.measureText(t).width <= w) return t; let k = t.length; while (k && c.measureText(t.slice(0, k).trimEnd() + "…").width > w) k--; return t.slice(0, k).trimEnd() + "…"; };
  const escreve = (t, x, y, w, cor, lado = "left") => { c.fillStyle = cor; c.textAlign = lado; c.fillText(cabe(t, w), x, y); };
  caixa(0, 0, W, H, 0, "#e3e3df");
  const img = new Image(); await new Promise((ok, erro) => { img.onload = ok; img.onerror = erro; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${cena}" viewBox="0 0 ${CDS.L} ${CDS.A}">${cds(r.linhas, "#e3e3df", "#fdfdfb")}</svg>`); });
  c.drawImage(img, 60, 70, 960, cena);
  letra(650, 60); escreve(r.titulo, 60, cena + 162, W - 120, "#1a1a18"); letra(450, 38); escreve(r.periodo, 60, cena + 216, W - 120, "#55554f");
  const larg = (W - 120 - (col - 1) * 40) / col, pos = col === 2 ? 50 : 66, g = Math.round(a * (a > 100 ? .33 : .37)), p = Math.round(g * .78);
  r.linhas.forEach((x, i) => {
    const X = 60 + Math.floor(i / porCol) * (larg + 40), Y = topo + i % porCol * a, fim = X + larg, T = X + pos, meio = Y + a / 2 + g * .35, sub = comAno(x, r.tipo);
    letra(450, g); escreve(String(i + 1), X, meio, pos, "#55554f"); escreve(num(x[2]), fim, meio, 104, "#1a1a18", "right"); caixa(X, Y + a - 2, larg, 2, 0, "#c6c6bf");
    const w = fim - c.measureText(num(x[2])).width - 24 - T;
    letra(650, g); if (!sub) return escreve(x[0], T, meio, w, "#1a1a18");
    escreve(x[0], T, Y + a / 2 - g * .08, w, "#1a1a18"); letra(450, p); escreve(sub, T, Y + a / 2 + p * 1.12, w, "#55554f");
  });
  letra(450, 28); escreve(r.rodape, 60, H - 48, W - 120, "#55554f");
  return new Promise((ok, erro) => tela.toBlob(b => b ? ok(b) : erro(new Error("imagem vazia")), "image/png"));
}
const emTexto = r => `${r.titulo}, ${r.periodo}\n\n${r.linhas.map((x, i) => `${i + 1}. ${x[0]}${x[1] ? `, ${x[1]}` : ""} (${num(x[2])})`).join("\n")}\n\n${r.rodape}`;
function relatorios() {
  const ultimo = D.meta.last.slice(0, 10), seta = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  rel.ate ||= ultimo; rel.de ||= isoDe(nDia(ultimo) - 29);
  const grupo = (nome, ops, rotulo) => seletor(nome, ops, String(rel[nome]), rotulo).replace("data-escolha", "data-rel");
  $("#tela").innerHTML = `<h1>Relatórios</h1><div class="apar"><svg class="cds" id="kd" viewBox="0 0 ${CDS.L} ${CDS.A}" aria-hidden="true"></svg><h2 class="um" id="kt">\u00a0</h2>`
    + grupo("tipo", [["albums", "Discos"], ["artists", "Artistas"], ["tracks", "Faixas"]], "O que contar") + grupo("n", [["5", "5"], ["10", "10"], ["20", "20"], ["50", "50"]], "Quantos") + grupo("modo", [["semana", "Semana"], ["mes", "Mês"], ["ano", "Ano"], ["tudo", "Tudo"], ["datas", "Datas"]], "Período")
    + `<div class="quando" id="rq"></div><div class="par"><button type="button" class="bt cheio" id="manda" disabled>Compartilhar</button><button type="button" class="bt" id="copia" disabled>Copiar texto</button></div></div><div id="rl"><p class="fraca">Abrindo o histórico…</p></div>`
    + nota("Os CDs são os cinco primeiros da lista. As cores lembram a capa de cada disco; artistas e faixas usam as do disco correspondente, e os brancos ainda estão sem cor.");
  const manda = $("#manda"), copia = $("#copia"), q = $("#rq"), teste = new File([""], "a.png", { type: "image/png" }), envia = !!navigator.canShare?.({ files: [teste] });
  let d = null, r = null, foto = null, espera = 0;
  if (!envia) manda.textContent = "Baixar imagem";
  const conta = () => {
    if (!d) return;
    const ps = periodos(rel.modo), [periodo, ini, fim] = ps[rel.k[rel.modo] || 0], ult = d.zero + d.dias.at(-1)[0]; // sem internet, pode ser de antes do resto
    const { linhas: xs, total } = contar(d, rel.tipo, ini, fim, rel.n);
    r = { tipo: rel.tipo, linhas: xs, titulo: titulo(rel.tipo, xs.length), periodo, rodape: `${faixas(total)} no período${fim >= ult && ini <= ult ? `, até ${data(isoDe(ult))}` : ""}` };
    $("#kt").textContent = r.titulo; $("#kd").innerHTML = cds(xs, "var(--chao)", "var(--branco)");
    $("#rl").innerHTML = xs.length ? `<ol class="linhas num">${xs.map((x, i) => linhaRel(x, i, rel.tipo)).join("")}</ol><p class="fraca" style="margin-top:14px">${r.rodape}</p>` : `<p class="fraca">Nada tocou neste período.</p>`;
    manda.disabled = copia.disabled = !xs.length; copia.textContent = "Copiar texto";
    // A imagem fica pronta antes do toque: o celular só deixa compartilhar logo depois dele.
    clearTimeout(espera); foto = null; const deste = r; if (xs.length) espera = setTimeout(() => { if (r === deste) foto = fotografar(deste); }, 250);
  };
  const quando = () => {
    q.classList.toggle("datas", rel.modo === "datas");
    if (rel.modo === "datas") {
      q.innerHTML = [["de", "Do dia"], ["ate", "Ao dia"]].map(([k, n]) => `<input class="campo" type="date" id="r-${k}" aria-label="${n}" value="${rel[k]}" min="${D.meta.first.slice(0, 10)}" max="${ultimo}">`).join("");
      $$("input", q).forEach(i => { i.onchange = () => { if (!i.value) { i.value = rel[i.id.slice(2)]; return; } rel[i.id.slice(2)] = i.value; conta(); }; });
    } else {
      const ps = periodos(rel.modo), k = () => rel.k[rel.modo];
      q.innerHTML = `<button type="button" class="bt" aria-label="Período anterior">${seta("M15 5l-7 7 7 7")}</button><select class="campo" id="r-periodo" aria-label="Qual período">${ps.map((p, i) => `<option value="${i}">${maiusc(p[0])}</option>`).join("")}</select><button type="button" class="bt" aria-label="Período seguinte">${seta("M9 5l7 7-7 7")}</button>`;
      const [antes, depois] = $$("button", q), s = $("select", q), vai = i => { rel.k[rel.modo] = Math.max(0, Math.min(ps.length - 1, i)); s.value = k(); antes.disabled = k() === ps.length - 1; depois.disabled = k() === 0; conta(); };
      antes.onclick = () => vai(k() + 1); depois.onclick = () => vai(k() - 1); s.onchange = () => vai(+s.value); s.disabled = ps.length === 1; vai(k()); return;
    }
    conta();
  };
  $$("[data-rel]").forEach(g => { g.onclick = e => { const b = e.target.closest("button"); if (!b) return; const nome = g.dataset.rel; rel[nome] = nome === "n" ? +b.dataset.v : b.dataset.v; $$("button", g).forEach(x => x.setAttribute("aria-pressed", x === b)); nome === "modo" ? quando() : conta(); }; });
  copia.onclick = async () => { const t = emTexto(r); try { await navigator.clipboard.writeText(t); copia.textContent = "Copiado"; } catch { copia.textContent = "Não copiou"; } setTimeout(() => { copia.textContent = "Copiar texto"; }, 2000); };
  manda.onclick = async () => {
    const deste = r, nome = `${titulo(deste.tipo, deste.linhas.length)} ${deste.periodo}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".png";
    try {
      const b = await (foto ||= fotografar(deste)), f = new File([b], nome, { type: "image/png" });
      if (envia) await navigator.share({ files: [f] });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    } catch (e) { if (e.name !== "AbortError" && e.name !== "InvalidStateError") { console.error(e); if (e.name !== "NotAllowedError") foto = null; manda.textContent = "Tente de novo"; setTimeout(() => { manda.textContent = envia ? "Compartilhar" : "Baixar imagem"; }, 2000); } }
  };
  quando();
  abrirDiario().then(x => { if (!$("#rl")) return; d = x; conta(); }).catch(e => { console.error(e); if ($("#rl")) $("#rl").innerHTML = `<p class="fraca">Não consegui abrir o histórico. Confira a internet e volte a esta aba.</p>`; });
}

/* ---------- navegação ---------- */
const telas = { inicio, rankings, historia, generos, descobrir, relatorios };
const atual = () => Object.hasOwn(telas, location.hash.slice(1)) ? location.hash.slice(1) : "inicio";
function mostrar(topo) {
  const k = atual(); $("#tela").className = k === "historia" ? `${k} ${estado.parte}` : k; telas[k]();
  $$("nav a").forEach(a => a.hash === "#" + k ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (topo) scrollTo(0, 0);
}
function manter(f) { const y = scrollY; f(); scrollTo(0, y); }
document.addEventListener("click", e => {
  const p = s => e.target.closest(s), b = p("[data-escolha] button"), g = p("[data-guarda]"), x = p("[data-dispensa]"), m = p("[data-mais]");
  if (b) { const nome = b.parentElement.dataset.escolha, x = b.parentElement.scrollLeft; estado[nome] = b.dataset.v; manter(() => mostrar()); const s = $(`[data-escolha="${nome}"]`); s.scrollLeft = x; $(`[data-v="${b.dataset.v}"]`, s).focus({ preventScroll: true }); }
  else if (m) { $$("[hidden]", m.previousElementSibling).forEach(l => { l.hidden = false; }); m.remove(); }
  else if (g) {
    const [a, d] = JSON.parse(g.dataset.guarda), tem = temGuardado(a, d);
    guardados = tem ? guardados.filter(q => id(...q) !== id(a, d)) : [...guardados, [a, d]]; guarda.por("guardados", guardados);
    $$("[data-guarda]").filter(q => q.dataset.guarda === g.dataset.guarda).forEach(q => { q.setAttribute("aria-pressed", !tem); q.textContent = tem ? "Guardar" : "Guardado"; }); // a lista se refaz na próxima visita, sem a tela pular
  } else if (x) { dispensados.add(x.dataset.dispensa); guarda.por("dispensados", [...dispensados]); const ul = x.closest("ul"); x.closest("li").remove(); if (!ul.children.length) manter(() => mostrar()); }
  else if (e.target.id === "volta") { dispensados.clear(); guarda.por("dispensados", []); mostrar(true); }
});
addEventListener("hashchange", () => { estado.semana = ""; if (D) mostrar(true); });
let largura = innerWidth; addEventListener("resize", () => { if (D && innerWidth !== largura) { largura = innerWidth; manter(() => mostrar()); } });
async function carregar() {
  const r = await fetch("dados.json"); if (!r.ok) throw new Error(r.status);
  const novo = await r.json().catch(async e => { const g = await caches.match("dados.json"); if (!g) throw e; return g.json(); }); // veio cortado
  const mudou = !D || novo.atualizado !== D.atualizado; D = novo;
  if (mudou) { diario = null; fetch("diario.json").catch(() => {}); } // deixa os Relatórios em dia também para quando faltar internet
  return mudou;
}
moldes();
carregar().then(() => document.fonts.ready).then(() => mostrar()).catch(e => { console.error(e); $("#tela").innerHTML = `<p class="carregando">Não consegui carregar os dados. Confira a internet e abra o app de novo.</p>`; });
// O app fica aberto em segundo plano: ao voltar, busca o que mudou.
document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar().then(m => m && manter(() => mostrar())).catch(() => {}); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
