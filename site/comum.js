"use strict";
/* O que todas as telas usam: textos, memória do aparelho, o diário, peças de tela e janelas. */
let D = null; // dados.json: as contas prontas
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const larga = () => matchMedia("(min-width:1000px)").matches; // o mesmo limite de estilo.css
const calmo = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
const dorme = ms => new Promise(ok => setTimeout(ok, ms));

/* ---------- textos ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (x, d = 0) => Number(x).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
const pct = (a, b, d = 1) => num(100 * a / b, d) + "%";
const M3 = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ML = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const data = s => `${+s.slice(8, 10)} ${M3[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
const diaMes = s => `${+s.slice(8, 10) === 1 ? "1º" : +s.slice(8, 10)} de ${ML[+s.slice(5, 7) - 1]}`;
const porExtenso = s => `${diaMes(s)} de ${s.slice(0, 4)}`;
const mes = s => `${ML[+s.slice(5, 7) - 1]} de ${s.slice(0, 4)}`;
const maiusc = s => s[0].toUpperCase() + s.slice(1);
const plural = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;
const faixas = n => plural(n, "faixa", "faixas");
const enumera = xs => xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " e " + xs.at(-1);
const semanaDe = s => {
  const a = new Date(s + "T12:00"), b = new Date(a); b.setDate(b.getDate() + 6);
  return `${a.getDate()}${a.getMonth() === b.getMonth() ? "" : ` ${M3[a.getMonth()]}`} a ${b.getDate()} ${M3[b.getMonth()]} ${b.getFullYear()}`;
};
/** Sem acento, caixa nem pontuação, para a busca. Um nome só de sinais, como "!!!", fica como está. */
const plano = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() || s.toLowerCase().trim();
/** O dia em Brasília de um instante qualquer, como 2026-12-23. */
const emBrasilia = q => new Date(q).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const nDia = iso => Date.parse(iso) / 864e5, isoDe = n => new Date(n * 864e5).toISOString().slice(0, 10);
/** Quanto do ano já tinha passado num dia: 0 em janeiro, perto de 1 em dezembro. */
const fracao = iso => { const y = +iso.slice(0, 4), a = nDia(`${y}-01-01`); return (nDia(iso) - a) / (nDia(`${y + 1}-01-01`) - a); };

const guarda = {
  ler(k, v) { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } },
  por(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento, segue sem lembrar */ } },
};
const id = (a, d) => `${a}|${d}`;
const soma = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
/** Do mais frequente ao menos; o empate segue a ordem das tabelas do diário, a mesma dos rankings. */
const emOrdem = m => [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0]);

/* ---------- o diário: o que tocou em cada dia ---------- */
let diario = null, lendo = null; // os dados, quando prontos, e a leitura deles
const abrirDiario = () => lendo ||= fetch("diario.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  d.zero = nDia(d.inicio); const vistos = new Map; // a mesma faixa em dois discos conta como uma só
  d.igual = d.faixas.map(([t, a], i) => { const k = a + "|" + t; if (!vistos.has(k)) vistos.set(k, i); return vistos.get(k); });
  return diario = d;
}).catch(e => { lendo = null; throw e; });
const renovarDiario = () => { lendo = null; return abrirDiario(); }; // até o novo chegar, vale o que já estava aberto
const SEM_DIARIO = "Não consegui abrir o histórico. Confira a internet e tente de novo.";
/** O que se pergunta sempre ao diário, contado de uma vez: vezes, posições, a chegada de cada disco e as semanas em que ele tocou. */
function indice(d) {
  if (d.indice) return d.indice;
  const q = d.indice = { vezesA: new Map, vezesD: new Map, vezesF: new Map, chegou: new Map, ultima: new Map, semanas: new Map, disco: new Map, artista: new Map(d.artistas.map((a, i) => [a, i])) };
  for (const [dia, ...xs] of d.dias) {
    const s = dia + d.zero, segunda = s - (s + 3) % 7;
    for (const f of xs) {
      const [, a, al] = d.faixas[f]; soma(q.vezesA, a); soma(q.vezesF, d.igual[f]);
      if (al < 0) continue;
      if (!q.chegou.has(al)) { q.chegou.set(al, [dia, f]); q.semanas.set(al, new Map); }
      soma(q.vezesD, al); q.ultima.set(al, dia); soma(q.semanas.get(al), segunda);
    }
  }
  for (const [, a, al] of d.faixas) if (al >= 0) q.disco.set(id(d.artistas[a], d.discos[al][0]), al);
  const posicoes = m => new Map(emOrdem(m).map(([k], i) => [k, i + 1])); q.lugarA = posicoes(q.vezesA); q.lugarD = posicoes(q.vezesD);
  return q;
}

/* ---------- peças de tela ---------- */
const secao = (t, sub, corpo) => `<section><h2>${t}</h2>${sub ? `<p class="fraca">${sub}</p>` : ""}${corpo}</section>`;
const seletor = (nome, ops, atual, rotulo) => `<div class="seletor" role="group" aria-label="${rotulo}" data-escolha="${nome}">${ops.map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${k === atual}">${t}</button>`).join("")}</div>`;
const agulha = (i, max, v, nome) => `<input class="agulha" id="${i}" type="range" min="0" max="${max}" value="${v}" aria-label="${nome}">`;
const icone = d => `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const corta = (n, k) => n > k + 2 ? k : n;
const verMais = (n, k) => n > corta(n, k) ? `<button type="button" class="bt mais" data-mais>Ver mais ${n - k}</button>` : "";
/** O atributo do botão que abre o encarte. tipo: "disco", "artista" ou "faixa", que leva ao disco dela. */
const abre = (tipo, artista, nome = "") => ` data-abre="${esc(JSON.stringify([tipo, artista, nome]))}"`;
/** Um nome numa linha. Com `liga`, os atributos, ele vira botão, ou link se trouxer endereço, e a área de toque cobre a linha inteira. */
function tocavel(t, liga) {
  const texto = `<span class="um">${esc(t)}</span>`; if (!liga) return texto;
  return liga.startsWith(" href=") ? `<a class="toque"${liga}>${texto}</a>` : `<button type="button" class="toque"${liga}>${texto}</button>`;
}
/** Linhas [nome, detalhe, valor, liga, medida]; com `medida`, o traço de baixo cresce com o quinto item. */
const lista = (xs, k = 5, medida = false) => `<ul class="linhas${medida ? " medida" : ""}">${xs.map(([a, b, c, liga, v], i) => `<li${i >= corta(xs.length, k) ? " hidden" : ""}${medida ? ` style="--x:${v}%"` : ""}>${tocavel(a, liga)}<span class="n">${esc(c)}</span>${b ? `<small class="um">${esc(b)}</small>` : ""}</li>`).join("")}</ul>${verMais(xs.length, k)}`;
/** Índice de contracapa: nome, pontinhos e número. Linhas [nome, número, liga, o que vem antes do nome]. */
const pontilhado = (xs, k) => `<ol class="indice">${xs.map(([a, n, liga, antes = ""], i) => `<li${i >= corta(xs.length, k) ? " hidden" : ""}>${antes}${tocavel(a, liga)}<i></i><span class="n">${n}</span></li>`).join("")}</ol>${verMais(xs.length, k)}`;
/** As linhas de altura fixa que acompanham um aparelho: preenche com [nome, número, liga] e esvazia as que sobram. */
const fixar = (lis, xs) => lis.forEach((l, i) => { l.innerHTML = xs[i] ? `${tocavel(xs[i][0], xs[i][2])}<span class="n">${num(xs[i][1])}</span>` : ""; });
const fato = (t, g, p) => `<div><h3>${t}</h3><b class="n">${g}</b><p>${p}</p></div>`;
const spotify = (...q) => `https://open.spotify.com/search/${encodeURIComponent(q.filter(Boolean).join(" "))}`;
/** Reserva a altura do maior texto possível, para nada em volta se mexer quando ele troca. */
const reservar = (el, textos) => { let m = 0; for (const t of textos) { el.innerHTML = t; m = Math.max(m, el.getBoundingClientRect().height); } el.style.minHeight = Math.ceil(m) + "px"; };
/** Liga um desenho a um controle deslizante: tocar ou arrastar no desenho move o controle, e vice-versa. O mouse move só de passar
 *  por cima, e um clique prende o lugar até ele sair do desenho; sem isso não daria para levar o mouse até os nomes ao lado. */
function ligar(desenho, controle, achar, ler) {
  const ir = i => { if (i == null || i < 0) return; controle.value = i; controle.setAttribute("aria-valuetext", ler(+i)); };
  const em = e => { const b = desenho.getBoundingClientRect(), v = desenho.viewBox.baseVal; ir(achar((e.clientX - b.left) / b.width * v.width + v.x, (e.clientY - b.top) / b.height * v.height + v.y)); };
  let puxa = false, preso = false;
  desenho.addEventListener("pointerdown", e => { puxa = true; em(e); });
  desenho.addEventListener("pointermove", e => { if (puxa || e.pointerType === "mouse" && !preso) em(e); });
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) desenho.addEventListener(t, () => { puxa = false; preso = t === "pointerup"; });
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

/* ---------- o que vem por cima da tela: encarte, busca, bilhete e o disco de perto ---------- */
/* Enquanto há algo aberto, o histórico do navegador tem um passo a mais: o voltar do celular fecha isso em vez de sair da tela. */
const subir = () => { if (!history.state?.janela) history.pushState({ janela: true }, ""); };
const descer = () => { if (history.state?.janela && !$("dialog[open], .lupa")) history.back(); };
let foco = null; // quem abriu a primeira janela recebe o teclado de volta
function abrirJanela(cx) {
  if (cx.open) return;
  if (!$("dialog[open]")) foco = document.activeElement;
  subir(); const h = document.documentElement; if (!h.classList.contains("travada")) h.style.setProperty("--barra", `${innerWidth - h.clientWidth}px`); h.classList.add("travada"); // sem a barra de rolagem, a tela não se alarga
  cx.showModal();
}
function fecharJanela(cx) {
  if (!cx.open || cx.classList.contains("indo")) return;
  if (cx.matches(".encarte")) som.toca("guarda");
  if (calmo() || !cx.matches(".encarte")) return cx.close();
  cx.classList.add("indo"); setTimeout(() => { cx.classList.remove("indo"); cx.close(); }, 220);
}
for (const cx of $$("dialog")) {
  cx.addEventListener("cancel", e => { if (e.target === cx) { e.preventDefault(); fecharJanela(cx); } });
  let desceu = null; cx.addEventListener("pointerdown", e => { desceu = e.target; }); // arrastar de dentro para fora não fecha
  cx.addEventListener("click", e => { if (e.target === cx && desceu === cx || e.target.closest("[data-fecha]")) fecharJanela(cx); });
  cx.addEventListener("close", () => { if ($("dialog[open]")) return; document.documentElement.classList.remove("travada"); if (foco?.isConnected) foco.focus({ preventScroll: true }); descer(); });
}
addEventListener("popstate", () => { if (!history.state?.janela) $$("dialog[open]").forEach(fecharJanela); });
if (history.state?.janela) history.replaceState(null, ""); // a página foi recarregada com algo aberto
