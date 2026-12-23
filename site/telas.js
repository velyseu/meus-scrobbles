"use strict";
/* As telas e a navegação entre elas. O que é do disco está em disco.js; o que serve a todas, em comum.js. */
const estado = { periodo: "ult30", tipo: "albums", ordem: "mais", parte: "tempo", aceso: "", lista: "br500", familia: 0, semana: "", estacao: "", posicao: {}, parado: false };
const listaGuardada = k => { const v = guarda.ler(k, null); return Array.isArray(v) ? v : null; };
let guardados = (listaGuardada("guardados") || (listaGuardada("quero") || []).map(a => [a, ""])).filter(g => Array.isArray(g) && typeof g[0] === "string");
const dispensados = new Set(listaGuardada("dispensados") || []);

/* ---------- Início: o toca-discos ---------- */
const BRACO = 203, EIXO = [316, 44], PRATO = [132, 132], DESCANSO = 5;
/** O giro do braço que põe a agulha a `r` do centro do prato. */
function anguloDoBraco(r) {
  const dx = EIXO[0] - PRATO[0], dy = PRATO[1] - EIXO[1], d = Math.hypot(dx, dy);
  return Math.atan2(dx, dy) * 180 / Math.PI - Math.acos((d * d + BRACO * BRACO - r * r) / (2 * d * BRACO)) * 180 / Math.PI;
}
function aviso() {
  const dias = q => Math.floor((Date.now() - q) / 864e5), velho = dias(Date.parse(D.atualizado)), quieto = dias(new Date(D.meta.last.replace(" ", "T") + "-03:00"));
  return velho >= 2 ? `<p class="aviso" role="status">Estes dados são de ${velho} dias atrás. Se você está com internet, a importação parou.</p>`
    : quieto >= 7 ? `<p class="aviso" role="status">Nada novo há ${quieto} dias. Se você ouviu música nesse tempo, confira a conexão com o Spotify.</p>` : "";
}
function inicio() {
  const S = D.semanas, U = S.length - 1, mx = Math.max(...S.map(s => s[1])), u = D.ult30, dif = u.n - u.antes, hoje = emBrasilia(Date.now());
  let antes = "";
  const marcas = S.map(s => { const m = s[0].slice(0, 7), r = m !== antes && +m.slice(5) % 3 === 1 ? (m.endsWith("01") ? m.slice(0, 4) : M3[+m.slice(5) - 1]) : ""; antes = m; return `<i style="--h:${(3 + 88 * s[1] / mx).toFixed(1)}px"${r ? ` data-m="${r}"` : ""}></i>`; }).join("");
  $("#tela").innerHTML = `<h1>Início</h1>${aviso()}<div class="apar"><div class="movel deck" id="deck"><svg viewBox="0 0 354 264" aria-hidden="true">
      <circle cx="132" cy="132" r="118" fill="var(--prato)"/><circle cx="132" cy="132" r="113.5" fill="none" stroke="var(--metal)" stroke-width="2.2" stroke-dasharray="1.5 5.63"/>
      <g fill="none" stroke="var(--vao)" stroke-opacity=".55"><circle cx="132" cy="132" r="96"/><circle cx="132" cy="132" r="84"/></g><circle cx="132" cy="132" r="3" fill="var(--metal)"/>
      <g id="corpo"></g></svg>
      <div class="roda"><div class="gira"><svg viewBox="-100 -100 200 200" aria-hidden="true"></svg></div></div>
      <svg class="cima" viewBox="0 0 354 264" aria-hidden="true"><circle cx="316" cy="44" r="19" fill="var(--prato)"/>
      <text x="28" y="215" text-anchor="middle" style="font-size:12px;fill:var(--fraca)">som</text><g transform="translate(28 236)"><circle r="12.5" fill="var(--prato)" stroke="var(--metal)" stroke-width="1.5"/><path class="ponta" d="M0 -3V-9.5" stroke="var(--tinta)" stroke-width="2.6" stroke-linecap="round"/></g>
      <g transform="translate(316 44)"><g class="braco"><path d="M0 -16V188" stroke="var(--metal)" stroke-width="5" stroke-linecap="round"/><rect x="-7.5" y="-27" width="15" height="17" rx="2" fill="var(--tinta)"/><rect x="-6" y="183" width="12" height="24" rx="2" fill="#d9d9d3" stroke="#6d6d68"/></g><circle r="7" fill="var(--painel)" stroke="var(--metal)" stroke-width="2"/></g></svg>
      <button type="button" class="toca"></button><button type="button" class="para" aria-label="Disco girando"></button><button type="button" class="volume" aria-label="Som"></button></div>
      <div class="placa"><div class="alvo"><p class="fraca um" id="q"></p><h2 id="a"></h2></div><div class="alvo"><p id="d"></p><p class="fraca um" id="c"></p></div></div>
      <div class="dial"><div class="fita" tabindex="0" role="slider" aria-label="Semana" aria-valuemin="0" aria-valuemax="${U}">${marcas}</div></div>
      <div class="par"><button type="button" class="bt" data-passo="-1">Anterior</button><button type="button" class="bt" data-passo="1">Seguinte</button></div>
      <ol class="fixas"><li></li><li></li></ol></div><div class="resto">`
    + secao("Últimos 30 dias", `${faixas(u.n)}, ${dif ? `${num(Math.abs(dif))} a ${dif > 0 ? "mais" : "menos"} que` : "o mesmo que"} nos 30 dias anteriores`, lista(u.artists.slice(0, 5).map(a => [a[0], "", num(a[1]), abre("artista", a[0]), 100 * a[1] / u.artists[0][1]]), 5, true))
    + secao("Tocou por último", "", lista(D.recentes.map(([a, faixa, disco, q]) => [faixa, a, (q.slice(0, 10) === hoje ? "" : data(q).slice(0, -5) + ", ") + q.slice(11), disco ? abre("disco", a, disco) : abre("artista", a)])))
    + (u.novos.length ? secao("Estreantes dos últimos 30 dias", plural(u.novos.length, "artista que você nunca tinha ouvido", "artistas que você nunca tinha ouvido"), lista(u.novos.map(a => [a[0], "", num(a[1]), abre("artista", a[0])]))) : "")
    + `<p class="virar"><a href="#contracapa">Ver a contracapa</a></p></div>`;
  const deck = $("#deck"), f = $(".fita"), braco = $(".braco"), toca = $(".toca"), para = $(".para"), lis = $$(".fixas li"), [volta, vai] = $$("[data-passo]");
  const achada = S.findIndex(s => s[0] === estado.semana), puxado = () => (f.scrollLeft - U * 12 - 6) * 2; // o dial empurra o disco com a mão
  let i = achada < 0 ? U : achada, disco = null, desvio = 0, perto = null, depois = null, aberta = false;
  /** Põe no prato o disco da semana. Os anéis e a cera vêm do diário; se ele ainda não abriu, entram assim que der. */
  const prensar = (artista, [nome, , ehCd, cores], ano) => {
    const al = diario && !ehCd ? indice(diario).disco.get(id(artista, nome)) : undefined, tem = al !== undefined;
    $("#corpo").innerHTML = `<g transform="translate(132 132) scale(${ehCd ? .76 : 1.08})"><use href="#${ehCd ? "prata" : "pvc"}"/>${tem ? sulcosDe(pesosPorSemana(diario, al, ano)) : ""}</g>`;
    $(".gira svg").innerHTML = ehCd ? `<g transform="scale(${.76 / 1.08})">${impressao(cores)}</g>` : selo(cores) + (tem ? ceraDe(diario, al) : "");
  };
  const diz = () => {
    const [segunda, total, top, d] = S[i], [t] = top, ano = segunda.slice(0, 4), chave = d ? `${ano} ${id(t[0], d[0])}` : "";
    estado.semana = i === U ? "" : segunda;
    $("#q").textContent = semanaDe(segunda); $("#a").innerHTML = tocavel(t ? t[0] : "Silêncio", t && abre("artista", t[0]));
    $("#d").innerHTML = d ? tocavel(comAno(d[0], d[1]), abre("disco", t[0], d[0])) : "\u00a0"; $("#c").textContent = t ? `${num(t[1])} de ${faixas(total)}` : "Nenhuma faixa";
    if (chave !== disco) {
      disco = chave; $("#corpo").innerHTML = $(".gira svg").innerHTML = "";
      if (d) { prensar(t[0], d, ano); if (!diario) abrirDiario().then(() => { if (deck.isConnected && disco === chave) prensar(t[0], d, ano); }).catch(() => {}); }
    }
    const pousado = d && !d[2] && !estado.parado; // o CD não usa agulha
    braco.style.transform = `rotate(${(pousado ? anguloDoBraco(raioDoDia(segunda)) : DESCANSO).toFixed(2)}deg)`; som.disco(!!pousado, aberta); aberta = true;
    deck.classList.toggle("parado", estado.parado); para.setAttribute("aria-pressed", !estado.parado);
    toca.disabled = !d; toca.setAttribute("aria-label", d?.[2] ? "Disco girando" : "Ver o disco de perto"); d?.[2] ? toca.setAttribute("aria-pressed", !estado.parado) : toca.removeAttribute("aria-pressed");
    fixar(lis, top.slice(1).map(x => [x[0], x[1], abre("artista", x[0])]));
    volta.disabled = i === 0; vai.disabled = i === U; f.setAttribute("aria-valuenow", i); f.setAttribute("aria-valuetext", `${$("#q").textContent}: ${$("#a").textContent}`);
  };
  const gira = () => { $(".roda").style.transform = `rotate(${(puxado() + desvio) % 360}deg)`; };
  const parar = () => { estado.parado = !estado.parado; diz(); };
  para.onclick = parar;
  const bv = $(".volume"), mostraSom = () => { deck.classList.toggle("mudo", !som.ligado); bv.setAttribute("aria-pressed", som.ligado); };
  bv.onclick = () => { som.ligar(!som.ligado); mostraSom(); }; mostraSom();
  toca.onclick = () => {
    const [, , [t], d] = S[i]; if (d[2]) return parar();
    deck.classList.add("parado"); braco.style.transform = `rotate(${DESCANSO}deg)`; som.disco(false, true);
    perto = lupa(deck, t[0], d[0], d[3], {
      nota: x => { $("#q").textContent = "Riscado na cera, ao lado do selo"; $("#c").textContent = x || "\u00a0"; },
      fim: ang => { // o disco volta a girar do ponto em que a mão o deixou
        perto = disco = null; desvio = ang - anguloDe($(".gira", deck)) - puxado(); diz(); gira(); toca.focus({ preventScroll: true });
        const segue = depois || f.onscroll; depois = null; segue();
      },
    });
  };
  // Com o disco de perto, trocar de semana primeiro devolve a câmera ao lugar. O aviso de que rolou pode chegar depois de a tela já ser outra.
  f.onscroll = () => { if (!f.isConnected) return; if (perto) return perto.sair(); const k = Math.max(0, Math.min(U, Math.round((f.scrollLeft - 6) / 12))); if (k !== i) { i = k; som.dente(!!f.children[i].dataset.m); diz(); } gira(); };
  const por = () => { f.scrollLeft = i * 12 + 6; };
  const passo = p => { if (perto) { depois = () => passo(p); return perto.sair(); } const de = i; i = Math.max(0, Math.min(U, i + p)); if (i !== de) som.dente(!!f.children[i].dataset.m); por(); diz(); gira(); };
  arrastar(f);
  volta.onclick = () => passo(-1); vai.onclick = () => passo(1);
  f.onkeydown = e => { const p = { ArrowLeft: -1, ArrowRight: 1, Home: -U, End: U }[e.key]; if (p) { e.preventDefault(); passo(p); } };
  por(); diz(); gira();
}

/* ---------- Rankings: a estante ---------- */
const lombada = ([artista, disco, , ano, ehCd, c], rotulo, some) => {
  const fundo = c ? c[0] : "#fdfdfb", nome = esc(`${disco}, ${artista}`);
  return `<li title="${nome}"${some ? " hidden" : ""}><button type="button" class="toque" aria-label="${nome}"${abre("disco", artista, disco)}></button><div class="lomba${ehCd ? " cd" : ""}" aria-hidden="true" style="--c:${c ? fundo : "var(--branco)"};--k:${tintaSobre(fundo, ...(c ? [c[2], c[1]] : []))};--f:${c ? c[1] : "#d8d8d1"}"><b class="um">${esc(disco)}</b><span class="um">${esc(artista)}${ano && !disco.includes(ano) ? `<i>, ${ano}</i>` : ""}</span></div><span class="n">${rotulo}</span></li>`;
};
const ORDENS = [["mais", "mais ouvidos"], ["chegada", "chegada"], ["ano", "ano do disco"], ["cor", "cor"]];
/** Matiz, croma e luz no espaço Oklab, em que cores parecidas ao olho têm números parecidos. */
function oklch(h) {
  const [r, g, b] = linear(h), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [(Math.atan2(B, A) * 180 / Math.PI + 360) % 360, Math.hypot(A, B), L];
}
/** Do preto ao branco pelos tons sem cor, depois a roda de cores a partir do vermelho; os discos ainda sem cor ficam no fim. */
const lugarDaCor = c => { if (!c) return 2e3; const [matiz, croma, luz] = oklch(c[0]); return croma < .035 ? luz : 1e3 + (matiz + 345) % 360; };
/** A estante na ordem pedida: [linhas, o que vai escrito embaixo de cada lombada]. A de chegada precisa do diário aberto. */
function arrumar(xs, ordem) {
  const chegada = x => { const q = indice(diario); return q.chegou.get(q.disco.get(id(x[0], x[1])))?.[0] ?? 1e6; };
  const [chave, rotulo] = {
    mais: [null, x => num(x[2])], cor: [x => lugarDaCor(x[5]), x => num(x[2])], ano: [x => x[3] || 1e6, x => x[3] || "s/d"],
    chegada: [chegada, x => { const dia = chegada(x), iso = dia < 1e6 && isoDe(dia + diario.zero); return iso ? `${M3[+iso.slice(5, 7) - 1]} ${iso.slice(2, 4)}` : "agora"; }],
  }[ordem];
  return [chave ? xs.map(x => [chave(x), x]).sort((a, b) => a[0] - b[0] || b[1][2] - a[1][2]).map(x => x[1]) : xs, rotulo];
}
/** Anota onde cada lombada está; a função que devolve leva todas de lá para o lugar novo. */
function deslizar() {
  const vistas = () => $$(".pilha li:not([hidden])").map(l => [l, l.getBoundingClientRect()]), antes = new Map(vistas().map(([l, b]) => [l.title, b]));
  return () => { if (!calmo()) vistas().forEach(([l, b], i) => {
    const a = antes.get(l.title); if (Math.min(b.top, a ? a.top : b.top) > innerHeight * 1.6) return;
    l.animate([{ transform: a ? `translate(${(a.left - b.left).toFixed(1)}px,${(a.top - b.top).toFixed(1)}px)` : larga() ? "translateY(60px)" : "translateX(-60px)", opacity: a ? 1 : 0 }, { transform: "none", opacity: 1 }], { duration: 620, delay: Math.min(i, 30) * 9, easing: "cubic-bezier(.3,.7,.2,1)", fill: "backwards" });
  }); };
}
/** Sorteia um disco da estante que não toca há mais de 30 dias e o puxa para fora. */
let puxando = false;
async function puxar() {
  if (puxando) return; puxando = true;
  try {
    const d = await abrirDiario(), q = indice(d), hoje = d.dias.at(-1)[0], xs = D.estante.filter(([a, al]) => hoje - (q.ultima.get(q.disco.get(id(a, al))) ?? hoje) > 30);
    if (!xs.length) return encarteVazio("Tudo o que está na estante tocou nos últimos 30 dias.");
    const [a, al] = xs[Math.floor(Math.random() * xs.length)], ls = $$(".pilha li"), l = ls.find(l => l.title === `${al}, ${a}`);
    if (l) {
      if (l.hidden) { ls.forEach(x => { x.hidden = false; }); $("[data-mais]")?.remove(); }
      l.scrollIntoView({ block: "center", behavior: calmo() ? "auto" : "smooth" }); await dorme(calmo() ? 0 : 520); l.classList.add("puxado"); await dorme(520);
      if (!l.isConnected) return; // trocou de tela no meio do caminho
    }
    await abrirEncarte("disco", a, al); if (l) setTimeout(() => l.classList.remove("puxado"), 500);
  } catch (e) { console.error(e); encarteVazio(SEM_DIARIO); } finally { puxando = false; }
}
function rankings() {
  const anos = Object.keys(D.years).filter(y => y !== "all").sort().reverse(), { tipo, periodo } = estado, d = periodo === "ult30" ? D.ult30 : D.years[periodo], discos = tipo === "albums";
  const xs = discos && periodo === "all" ? D.estante : d[tipo], ordem = estado.ordem === "chegada" && !diario ? "mais" : estado.ordem;
  let corpo = `<p class="fraca vazio">Nada tocou neste período.</p>`;
  if (xs.length && discos) {
    const [ys, rotulo] = arrumar(xs, ordem), quantos = larga() ? 15 : 12, k = ordem === "mais" ? corta(ys.length, quantos) : ys.length;
    corpo = `<ol class="pilha${ordem === "mais" ? "" : " fina"}">${ys.map((x, i) => lombada(x, rotulo(x), i >= k)).join("")}</ol>${ordem === "mais" ? verMais(ys.length, quantos) : ""}`;
  } else if (xs.length) corpo = lista(xs.map(x => tipo === "artists" ? [x[0], "", num(x[1]), abre("artista", x[0]), 100 * x[1] / xs[0][1]] : [x[1], x[0], num(x[2]), abre("faixa", x[0], x[1]), 100 * x[2] / xs[0][2]]), larga() ? 45 : 15, true);
  $("#tela").innerHTML = "<h1>Rankings</h1><div class=\"apar\">" + seletor("tipo", [["albums", "Discos"], ["artists", "Artistas"], ["tracks", "Faixas"]], tipo, "O que contar") + `<button type="button" class="lupinha" aria-label="Procurar no histórico" data-procura>${icone("M17 10.5A6.5 6.5 0 1 1 4 10.5A6.5 6.5 0 0 1 17 10.5ZM15.5 15.5L21 21")}</button>` + seletor("periodo", [["ult30", "30 dias"], ["all", "Tudo"], ...anos.map(a => [a, a])], periodo, "Período")
    + (discos && xs.length ? `<div class="arruma"><label><span>Arrumar por </span><select id="ordem">${ORDENS.map(([k, n]) => `<option value="${k}"${k === ordem ? " selected" : ""}>${n}</option>`).join("")}</select></label><button type="button" id="puxa" title="Um disco da estante que não toca há mais de 30 dias">Puxar um</button></div>` : "") + `</div><div class="resto">${corpo}</div>`;
  if (!$("#ordem")) return;
  $("#ordem").onchange = async e => {
    if (e.target.value === "chegada") try { await abrirDiario(); } catch (erro) { console.error(erro); e.target.value = ordem; return encarteVazio(SEM_DIARIO); }
    estado.ordem = e.target.value; const vai = deslizar(); manter(mostrar); vai(); $("#ordem").focus({ preventScroll: true });
  };
  $("#puxa").onclick = puxar;
}

/* ---------- História: a espiral, o relógio, os recordes e os números ---------- */
const SULCO = { R: 156, r: 44 };
/** A espiral em que cada volta é um ano, da borda ao selo: do tempo para o ponto e do ponto para o tempo. */
function espiral() {
  const y0 = +D.months[0].m.slice(0, 4), anos = +D.months.at(-1).m.slice(0, 4) - y0 + 1, passo = (SULCO.R - 8 - SULCO.r) / (anos + .5), raio = t => SULCO.R - 2 - passo * (t + .5);
  return {
    fio: Array.from({ length: anos * 60 + 1 }, (_, i) => `${i ? "L" : "M"}${ponto(raio(i / 60), i * 6)}`).join(""),
    /** Um risco por semana. `quantas` dá as faixas que contam nela, e a semana mais cheia tem o risco mais comprido. */
    riscos(quantas, menor) {
      const mx = Math.max(...D.semanas.map(quantas));
      return D.semanas.filter(quantas).map(s => { const f = fracao(s[0]), r = raio(Math.max(0, +s[0].slice(0, 4) - y0 + f)), h = Math.max(menor, (passo - 3) * quantas(s) / mx / 2); return `<path data-m="${s[0].slice(0, 7)}" d="M${ponto(r - h, f * 360)}L${ponto(r + h, f * 360)}"/>`; }).join("");
    },
    /** O mês que está debaixo do dedo. */
    mes(x, y) {
      const g = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1, k = Math.max(0, Math.min(anos - 1, Math.round((SULCO.R - 2 - Math.hypot(x, y)) / passo - .5 - g))), a = nDia(`${y0 + k}-01-01`), m = isoDe(a + g * (nDia(`${y0 + k + 1}-01-01`) - a) + .5).slice(0, 7);
      return D.months.findIndex(q => q.m === m);
    },
  };
}
/** Quantas faixas do artista em cada semana e em cada mês. */
function porTempo(d, nome) {
  const k = indice(d).artista.get(nome), semanas = new Map, meses = new Map; let n = 0; if (k === undefined) return null;
  for (const [dia, ...xs] of d.dias) { const v = xs.filter(f => d.faixas[f][1] === k).length; if (v) { const s = dia + d.zero; n += v; soma(semanas, isoDe(s - (s + 3) % 7), v); soma(meses, isoDe(s).slice(0, 7), v); } }
  return { semanas, meses, n };
}
function tempo() {
  const E = espiral(), fim = D.months.length - 1;
  const corpo = `<div class="apar"><svg class="esfrega" id="sulco" viewBox="-177 -177 354 354" role="img" aria-label="Faixas por semana, numa espiral em que cada volta é um ano"><circle r="${SULCO.R}" fill="var(--pvc)"/><path d="${E.fio}" fill="none" stroke="var(--sulco)"/><g class="riscos">${E.riscos(s => s[1], .8)}</g><circle r="${SULCO.r - 4}" id="selo"/><text id="ano" text-anchor="middle" y="-9" style="font-size:22px;font-weight:650"></text><circle r="3" fill="var(--chao)"/>`
    + [["jan", -163, 0], ["abr", -163, 90], ["jul", 173, 0], ["out", -163, -90]].map(([m, y, g]) => `<text y="${y}" text-anchor="middle" transform="rotate(${g})">${m}</text>`).join("")
    + `</svg>${agulha("agM", fim, fim, "Mês")}</div><div class="resto"><div class="leitura"><h2 class="um" id="mq"></h2><p class="fraca um" id="mn"></p></div><ol class="fixas"><li></li><li></li><li></li></ol><p class="lampada" id="lamp"></p></div>`;
  return [corpo, () => {
    const svg = $("#sulco"), ano = $("#ano"), lamp = $("#lamp"), lis = $$(".fixas li"); let aceso = null, erro = "", antes = -1; const cheio = Math.max(...D.months.map(m => m.n));
    const diz = i => {
      if (antes >= 0 && i !== antes) som.toca("sulco", D.months[i].n / cheio); antes = i;
      const m = D.months[i], y = m.m.slice(0, 4), c = D.years[y]?.albums[0]?.[5] || semCor, novos = D.disc.find(x => x[0] === m.m)?.[1];
      $$("[data-m]", svg).forEach(r => r.classList.toggle("agora", r.dataset.m === m.m));
      $("#selo").setAttribute("fill", c[0]); ano.textContent = y; ano.style.fill = tintaSobre(c[0], c[2], c[1]);
      $("#mq").textContent = maiusc(mes(m.m)); $("#mn").textContent = m.n ? `${faixas(m.n)}${novos ? `, ${plural(novos, "artista novo", "artistas novos")}` : ""}` : "Nenhuma faixa";
      fixar(lis, m.top3.map(([a, n]) => [a, n, ` data-luz="${esc(a)}" aria-pressed="${a === estado.aceso}"`]));
      lamp.innerHTML = aceso ? `<span><b class="um">${esc(estado.aceso)}</b><small class="fraca um">${num(aceso.meses.get(m.m) || 0)} neste mês, ${num(aceso.n)} ao todo</small></span><button type="button">Apagar</button>` : `<span class="fraca">${erro || (estado.aceso ? "Abrindo o histórico…" : "Toque num artista para acender só os sulcos dele.")}</span>`;
      return `${mes(m.m)}: ${faixas(m.n)}`;
    };
    const outraVez = () => $("#agM").dispatchEvent(new Event("input"));
    const acender = async nome => {
      estado.aceso = nome; erro = ""; if (nome && !diario) { aceso = null; outraVez(); }
      let achou = null; try { achou = nome && porTempo(await abrirDiario(), nome); } catch (e) { console.error(e); erro = SEM_DIARIO; }
      if (!svg.isConnected || estado.aceso !== nome) return;
      aceso = achou; if (!aceso) estado.aceso = "";
      $("#lit")?.remove(); svg.classList.toggle("aceso", !!aceso);
      if (aceso) $(".riscos", svg).insertAdjacentHTML("afterend", `<g class="riscos" id="lit">${E.riscos(s => aceso.semanas.get(s[0]) || 0, 1.4)}</g>`);
      outraVez();
    };
    lis[0].parentElement.onclick = async e => { const b = e.target.closest("[data-luz]"); if (!b) return; const j = lis.indexOf(b.closest("li")); await acender(estado.aceso === b.dataset.luz ? "" : b.dataset.luz); $("button", lis[j])?.focus({ preventScroll: true }); };
    lamp.onclick = e => { if (e.target.closest("button")) acender(""); };
    ligar(svg, $("#agM"), E.mes, diz); if (estado.aceso) acender(estado.aceso);
  }];
}
function relogio() {
  const mx = Math.max(...D.heat.flat()), h = D.heat[0].map((_, i) => D.heat.reduce((a, r) => a + r[i], 0)), d = D.heat.map(r => r.reduce((a, b) => a + b, 0));
  const ph = h.indexOf(Math.max(...h)), pd = d.indexOf(Math.max(...d)), L = 34, w = (354 - L) / 24, a = 28, cheia = D.heat.flat().indexOf(mx);
  const cel = D.heat.map((r, i) => `<text x="0" y="${i * a + 19}">${DIAS[i].slice(0, 3)}</text>` + r.map((v, j) => `<rect x="${(L + j * w + .7).toFixed(1)}" y="${i * a + 1}" width="${(w - 1.4).toFixed(1)}" height="${a - 2}" fill="var(--tinta)" fill-opacity="${(.05 + .95 * (v / mx) ** .8).toFixed(2)}"/>`).join("")).join("");
  const corpo = `<div class="apar"><section><h2>Dia e hora</h2><p class="fraca">Você ouve mais por volta das ${ph}h, e ${DIAS[pd]} é o dia mais cheio.</p><svg class="esfrega" id="calor" viewBox="0 0 354 ${7 * a + 20}" role="img" aria-label="Faixas por dia da semana e hora">${cel}${[0, 6, 12, 18].map(x => `<text x="${L + x * w}" y="${7 * a + 15}">${x}h</text>`).join("")}<rect id="mira" width="${w}" height="${a}" fill="none" stroke="var(--agulha)" stroke-width="3"/></svg>${agulha("agH", 167, cheia, "Dia e hora")}<div class="leitura"><h2 class="um" id="hq"></h2><p class="fraca um" id="hn"></p></div><ol class="fixas"><li></li><li></li><li></li></ol></section></div><div class="resto">`
    + D.dayparts.map(p => secao(`${p.name}, ${num(p.share, 0)}%`, `Das ${p.range.replace("h às", " às")}, quem aparece bem mais do que na média`, lista(p.artists.slice(0, 3).map(a => [a[0], "", `${num(a[1], 1)}×`, abre("artista", a[0])])))).join("")
    + secao("A cara de cada dia", "Quem aparece naquele dia bem mais do que na média", lista(D.weekdays.map((w, i) => w.lift[0] ? [w.lift[0][0], maiusc(DIAS[i]), `${num(w.lift[0][1], 1)}×`, abre("artista", w.lift[0][0])] : null).filter(Boolean), 7)) + "</div>";
  return [corpo, () => {
    const lis = $$("#calor ~ .fixas li");
    ligar($("#calor"), $("#agH"), (x, y) => { const j = Math.floor((x - L) / w), i = Math.floor(y / a); return j < 0 || j > 23 || i < 0 || i > 6 ? -1 : i * 24 + j; }, k => {
      const i = Math.floor(k / 24), j = k % 24; $("#mira").setAttribute("x", L + j * w); $("#mira").setAttribute("y", i * a);
      $("#hq").textContent = `${maiusc(DIAS[i])}, das ${j}h às ${j + 1}h`; $("#hn").textContent = faixas(D.heat[i][j]);
      fixar(lis, (D.quem?.[k] || []).map(x => [...x, abre("artista", x[0])])); return `${$("#hq").textContent}: ${$("#hn").textContent}`;
    });
  }];
}
function recordes() {
  const R = D.rec, q = xs => enumera(xs.map(a => `${esc(a[0])} (${num(a[1])})`)), [bd, ad, td, ls] = [R.bestDay[0], R.artistDay[0], R.trackDay[0], R.longSess];
  return [`<div class="apar"><div class="fatos">${[
    fato("Dia mais cheio", faixas(bd[1]), `Em ${data(bd[0])}: ${q(bd[2])}`),
    fato("Maratona de um artista", `${num(ad[2])} de ${esc(ad[1])}`, `Tudo em ${data(ad[0])}`),
    fato("Faixa mais repetida num dia", `${num(td[3])} vezes`, `${esc(td[2])}, de ${esc(td[1])}, em ${data(td[0])}`),
    fato("Sequência mais longa", `${num(R.streak[0])} dias seguidos`, `De ${data(R.streak[1])} a ${data(R.streak[2])}`),
    fato("Maior silêncio", `${num(R.gap[0])} dias`, `Entre ${data(R.gap[1])} e ${data(R.gap[2])}`),
    fato("Sessão mais longa", `${num(ls[3], 1)} horas`, `${faixas(ls[2])} em ${data(ls[0])}: ${q(ls[4])}`)].join("")}</div></div><div class="resto">`
    + secao("Discos ouvidos inteiros", `Dias em que tocaram pelo menos 80% das faixas conhecidas de um disco. Aconteceu ${num(D.fullAlb.total)} vezes.`, lista(D.fullAlb.top.map(a => [a[1], a[0], plural(a[2], "vez", "vezes"), abre("disco", a[0], a[1])])))
    + secao("Companhias constantes", `Artistas presentes em mais meses, de ${D.nMonths} possíveis`, lista(D.loyal.map(a => [a[0], "", `${a[1]} meses`, abre("artista", a[0])])))
    + secao("Paixões relâmpago", "A maior parte do que você ouviu deles coube em 30 dias", lista(D.flash.map(a => [a[0], `a partir de ${data(a[3])}`, `${a[1]}% de ${num(a[2])}`, abre("artista", a[0])])))
    + secao("Sumidos há mais de um ano", "", lista(D.forgot.map(a => [a[0], `última vez em ${data(a[2])}`, num(a[1]), abre("artista", a[0])])))
    + secao("Artistas de uma música só", "Pelo menos para você", lista(D.oneSong.map(a => [a[1], a[0], `${a[2]} de ${a[3]}`, abre("artista", a[0])]))) + "</div>"];
}
function numeros() {
  const m = D.math, W = 354, H = 310, L = 42, w = W - L - 6, h = H - 36, X = v => L + w * v, Y = v => 8 + h * (1 - v);
  const grade = [0, .25, .5, .75, 1].map(v => `<path d="M${L} ${Y(v)}H${W - 6}" stroke="var(--linha)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v * 100}%</text>${v % .5 ? "" : `<text x="${X(v)}" y="${H - 8}" text-anchor="${v === 1 ? "end" : v ? "middle" : "start"}">${v * 100}%</text>`}`).join("");
  const cam = [[0, 0], ...m.lorenz].map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("");
  const xm = Math.log10(Math.max(1000, m.n)), ym = Math.log10(m.rank[0][1] * 1.3), lx = v => X(Math.log10(v) / xm), ly = v => Y(Math.log10(v) / ym), reta = k => Math.exp(m.ic + m.slope * Math.log(k));
  const eixo = [1, 10, 100, 1000].map(v => `${Math.log10(v) <= ym ? `<path d="M${L} ${ly(v)}H${W - 6}" stroke="var(--linha)"/><text x="${L - 6}" y="${ly(v) + 4}" text-anchor="end">${num(v)}</text>` : ""}<text x="${lx(v)}" y="${H - 8}" text-anchor="${v === 1 ? "start" : v === 1000 ? "end" : "middle"}">${num(v)}º</text>`).join("");
  const k300 = Math.min(300, m.n), k0 = Math.max(1, Math.exp((m.ic - ym * Math.LN10) / -m.slope)), lider = m.rank[0]; // a reta entra no gráfico em k0
  return [`<div class="apar">` + secao("Curva de Lorenz", `Artistas do menos ao mais ouvido na horizontal; fatia acumulada das faixas na vertical. A área entre a curva e a diagonal dá o coeficiente de Gini: ${num(m.gini, 2)}.`, `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva de Lorenz, Gini ${num(m.gini, 2)}">${grade}<path d="M${X(0)} ${Y(0)}L${X(1)} ${Y(1)}" stroke="var(--metal)" stroke-dasharray="4 4"/><path d="${cam}" fill="none" stroke="var(--tinta)" stroke-width="2.5"/><text x="${X(.44)}" y="${Y(.58)}" text-anchor="end">igualdade perfeita</text></svg>`)
    + secao("Lei de Zipf", `Posição no ranking contra número de faixas, em escala log-log. A reta ajustada aos ${k300} primeiros tem expoente ${num(m.slope, 2)} e R² de ${num(m.r2, 3)}; na lei de Zipf o expoente é −1.`, `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Faixas por posição, em escala logarítmica">${eixo}<path d="M${lx(k0)} ${ly(reta(k0))}L${lx(k300)} ${ly(reta(k300))}" stroke="var(--agulha)" stroke-width="2.5"/>${m.rank.map(p => `<circle cx="${lx(p[0]).toFixed(1)}" cy="${ly(p[1]).toFixed(1)}" r="3.4" fill="var(--tinta)" stroke="var(--chao)"/>`).join("")}<text x="${lx(1) + 4}" y="${ly(lider[1]) + 22}">${esc(lider[2])}</text></svg>`)
    + `</div><div class="resto">` + secao("Outras medidas", "", `<div class="fatos">${[
      fato("Índice h", num(m.h), `${m.h} artistas têm pelo menos ${m.h} faixas ouvidas cada. O das faixas é ${m.htr}.`),
      fato("Metade de tudo", `${num(m.half)} artistas`, `São ${pct(m.half, m.n)} dos artistas. Os dez primeiros somam ${num(m.top10, 1)}%.`),
      fato("Artistas efetivos", num(m.effN), `Exponencial da entropia de Shannon, de ${num(m.H, 2)} nats: a diversidade de quem ouvisse ${num(m.effN)} artistas em partes iguais.`),
      fato("Ouvidos uma só vez", num(m.once), `${pct(m.once, m.n)} dos artistas, a cauda longa da curva.`)].join("")}</div>`)
    + secao("Diversidade por ano", "Artistas efetivos em cada ano", lista(m.years.map(y => [String(y[0]), `${num(y[2])} artistas; o líder tem ${num(y[3], 1)}%`, num(y[1])]).reverse())) + "</div>"];
}
function historia() {
  const [corpo, liga] = { tempo, relogio, recordes, numeros }[estado.parte]();
  $("#tela").innerHTML = "<h1>História</h1>" + seletor("parte", [["tempo", "Tempo"], ["relogio", "Relógio"], ["recordes", "Recordes"], ["numeros", "Números"]], estado.parte, "Parte") + corpo; liga?.();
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
    + secao("De que década", `Cada artista conta na década em que se firmou. ${num(D.pre90, 0)}% do que você ouve vem de antes de 1990.`, lista(D.decades.map(d => [`Anos ${d[0]}`, enumera(d[2].map(a => a[0])), pct(d[1], dtot, d[1] / dtot < .01 ? 1 : 0), "", 100 * d[1] / mxd]), 12, true))
    + secao("De onde vem", "", lista(D.countries.map(c => [c[0], enumera(c[2].map(a => a[0])), pct(c[1], ptot, 0), "", 100 * c[1] / D.countries[0][1]]), 8, true))
    + secao("Quanto é brasileiro", "Por ano", lista(D.brYear.map(b => [String(b[0]), "", `${num(b[1], 0)}%`, "", b[1]]), 12, true)) + "</div>";
  const de = k => D.genres.filter(g => g.macro === fams[k][0]), sub = k => {
    const gs = de(k).map(g => [g.name, enumera(g.top.slice(0, larga() ? 4 : 3).map(a => a[0])), num(g.n)]), ruido = fams[k][0] === "other" ? D.meta.noise : 0, sem = fams[k][2] - de(k).reduce((a, g) => a + g.n, 0) - ruido;
    return lista([...gs, ...(sem > 0 ? [["Sem gênero anotado", "Artistas que você ouviu poucas vezes", num(sem)]] : []), ...(ruido ? [["Chuva e ruído", "Para dormir ou se concentrar", num(ruido)]] : [])], 3);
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
  $$("[data-salto]").forEach(b => { b.onclick = () => { som.toca("cd"); diz(estado.familia + +b.dataset.salto); }; });
  $("#cdg").onclick = e => { const b = $("#cdg").getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2, g = ((Math.atan2(x, -y) * 180 / Math.PI - volta) % 360 + 360) % 360; som.toca("cd"); diz(cortes.findIndex(([a, z]) => g >= a && g < z)); };
  diz(Math.min(estado.familia, fams.length - 1)); requestAnimationFrame(() => requestAnimationFrame(() => $(".fatias")?.classList.add("anda")));
}

/* ---------- Descobrir: o rádio ---------- */
const temGuardado = (a, d) => guardados.some(g => id(...g) === id(a, d));
const botGuarda = (a, d, classe = "guardar") => `<button type="button" class="${classe}" data-guarda="${esc(JSON.stringify([a, d]))}" aria-pressed="${temGuardado(a, d)}">${temGuardado(a, d) ? "Guardado" : "Guardar"}</button>`;
const posto = ([l, p]) => { const L = D.listas.find(x => x.id === l); return `${p ? `${p}º entre ${L.nome[0].toLowerCase() + L.nome.slice(1)}` : `um dos ${L.nome.replace(/^Os /, "")}`} (${L.de})`; };
const solto = (xs, k) => `<ul class="solta">${xs.map((x, i) => `<li${i >= corta(xs.length, k) ? " hidden" : ""}><a target="_blank" rel="noopener" href="${esc(x.u)}">${esc(x.t.replace(/\s*\|\s*Alta Fidelidade$/, ""))}</a><small>${esc(x.f)}, ${data(emBrasilia(x.d)).slice(0, -5)}</small></li>`).join("")}</ul>${verMais(xs.length, k)}`;
/** O nome comprido encolhe até caber na linha, como em etiqueta impressa. A altura da linha não muda. */
const caber = (e, t) => { e.textContent = t; const k = e.clientWidth / e.scrollWidth; if (k < 1) e.innerHTML = `<span style="font-size:${(Math.max(.57, k) * .99).toFixed(3)}em;line-height:0">${esc(t)}</span>`; };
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
    $("#rq").textContent = `${data(emBrasilia(x.d)).slice(0, -5)}${x.q ? `, por ${x.q}` : ""}`; caber($("#ra"), x.a); caber($("#rd"), x.disco === false ? conta(x) : x.al); $("#rt").innerHTML = cita(x);
    ler.href = x.u; ler.textContent = x.k === "video" ? "Ver" : "Ler"; const al = x.disco === false ? "" : x.al; ouvir.href = spotify(x.a, al); $("#rg").innerHTML = botGuarda(x.a, al, "bt"); ouvir.style.visibility = $("#rg").style.visibility = x.n === null ? "hidden" : "";
    outra.textContent = xs.length > 1 ? `Próxima (${k + 1} de ${xs.length})` : "Só esta"; outra.disabled = xs.length < 2;
  };
  const diz = k => { if (k === at) return; at = k; estado.estacao = F[k]; bs.forEach((b, j) => b.setAttribute("aria-pressed", j === k)); pinta(); };
  /** Longe da estação, a voz some; em cima dela, volta inteira. */
  const sintonia = () => {
    const x = c.scrollLeft, daqui = cen(bs[at]), viz = bs[at + (daqui < x ? 1 : -1)], meio = viz ? Math.abs(cen(viz) - daqui) / 2 : 60;
    const chiado = Math.max(0, Math.min(1, (Math.abs(daqui - x) - 3) / (meio - 3))); $(".radio").style.setProperty("--chiado", chiado.toFixed(3)); som.radio(chiado);
  };
  outra.onclick = () => { pos[F[at]] = (pos[F[at]] || 0) + 1; pinta(); };
  c.onscroll = () => { if (!c.isConnected) return; let m = 0; bs.forEach((b, j) => { if (Math.abs(cen(b) - c.scrollLeft) < Math.abs(cen(bs[m]) - c.scrollLeft)) m = j; }); diz(m); sintonia(); };
  bs.forEach(b => { b.onclick = () => c.scrollTo({ left: cen(b), behavior: calmo() ? "auto" : "smooth" }); });
  arrastar(c);
  const primeira = Math.max(0, discos.findIndex(x => !("n" in x))), k0 = F.includes(estado.estacao) ? F.indexOf(estado.estacao) : F.indexOf(discos[primeira].f);
  c.scrollLeft = cen(bs[k0]); diz(k0);
}
function quadro() {
  const L = D.listas.find(l => l.id === estado.lista) || D.listas[0], faltam = L.itens.filter(i => i[4] === 0 && !dispensados.has(id(i[1], i[2])));
  $("#quadro").innerHTML = `<div class="progresso" style="--x:${100 * L.ouvidos / L.n}%"></div><p><b class="n">${num(L.ouvidos)}</b> de ${num(L.n)} ouvidos</p><p class="fraca">${esc(L.de)}${L.ano ? ", " + L.ano : ""}: ${esc(L.sobre)}. <a href="${esc(L.url)}" target="_blank" rel="noopener">Ver a lista</a></p><h3>${L.itens[0][0] ? "Os mais bem colocados que faltam" : "Alguns que faltam"}</h3>${lista(faltam.slice(0, 20).map(i => [i[2], i[1], i[0] ? `${i[0]}º` : String(i[3])]))}`;
}
function descobrir() {
  const B = D.banca, discos = [...(B.cativos || []), ...B.discos].filter(x => !dispensados.has(id(x.a, x.al))), F = [...new Set(discos.map(x => x.f))], sem = D.semana.itens.filter(x => !dispensados.has(id(x[0], x[1])));
  $("#tela").innerHTML = "<h1>Descobrir</h1><div class=\"apar\">" + (F.length ? `<p class="fraca">Gire para trocar de revista ou canal</p><div class="dial e"><div class="est">${F.map(f => `<button type="button">${esc(f)}</button>`).join("")}</div></div>
      <div class="movel radio"><p class="fraca um" id="rq"></p><h2 class="um" id="ra"></h2><p class="um" id="rd"></p><p class="txt" id="rt"></p>
      <div class="par"><a class="bt cheio" target="_blank" rel="noopener">Ler</a><a class="bt" target="_blank" rel="noopener">Ouvir</a></div><div class="par"><div id="rg"></div><button type="button" class="bt" id="outra"></button></div></div>` : `<p class="fraca">Nenhuma resenha nova por enquanto. Os sites são lidos uma vez por dia.</p>`) + `</div><div class="resto">`
    + (guardados.length ? secao("Minha lista", "Fica guardada só neste aparelho", `<ul class="sorteio semDisco">${guardados.map(([a, d]) => `<li><div><h3 class="um">${esc(d || a)}</h3><p class="fraca um">${d ? esc(a) : ""}</p><div class="acoes"><a target="_blank" rel="noopener" href="${spotify(a, d)}">Ouvir</a>${botGuarda(a, d)}</div></div></li>`).join("")}</ul>`) : "")
    + secao("Cinco para a semana", `Sorteados na segunda, ${diaMes(D.semana.desde)}, entre os que você ainda não ouviu nas listas de críticos. Pesa o que você ouviu nos últimos 90 dias.`, sem.length ? `<ul class="sorteio">${sem.map(([a, d, ano, onde]) => `<li>${disquinho(ano >= 1990)}<div><h3 class="um">${esc(d)}</h3><p class="um">${esc(a)}, ${ano}</p><p class="fraca">${esc(maiusc(posto(onde[0])))}</p><div class="acoes"><a target="_blank" rel="noopener" href="${spotify(a, d)}">Ouvir</a>${botGuarda(a, d)}<button type="button" data-dispensa="${esc(id(a, d))}">Dispensar</button></div></div></li>`).join("")}</ul>` : `<p class="fraca">Você já resolveu todos. Na segunda-feira chegam outros.</p>`)
    + secao("Quanto falta ouvir", "", `<select class="campo" id="qual" aria-label="Lista">${D.listas.map(l => `<option value="${l.id}"${l.id === estado.lista ? " selected" : ""}>${esc(l.nome)}</option>`).join("")}</select><div id="quadro"></div>`)
    + (B.leituras.length ? secao("Para ler e ver", "Listas, entrevistas e vídeos que passam por artistas que você ouve", solto(B.leituras, 5)) : "")
    + (B.sobre.length ? secao("Sobre quem você já ouve", "", solto(B.sobre, 5)) : "")
    + (dispensados.size ? `<button type="button" class="bt mais" id="volta">Trazer de volta ${plural(dispensados.size, "dispensado", "dispensados")}</button>` : "") + "</div>";
  if (F.length) estacoes(discos);
  $("#qual").onchange = e => { estado.lista = e.target.value; quadro(); }; quadro();
}

/* ---------- Relatórios: CDs empilhados ou, no do ano, meio vinil ---------- */
const rel = { tipo: "albums", n: 20, modo: "mes", k: { semana: 0, mes: 0, ano: 0, tudo: 0 }, de: "", ate: "" };
/** Os períodos possíveis de cada modo, do mais novo ao mais antigo: [texto, primeiro dia, último dia]. */
function periodos(modo) {
  if (modo === "semana") return D.semanas.map(s => [semanaDe(s[0]), nDia(s[0]), nDia(s[0]) + 6]).reverse();
  if (modo === "mes") return D.months.map(({ m }) => [mes(m), nDia(m + "-01"), Date.UTC(+m.slice(0, 4), +m.slice(5), 0) / 864e5]).reverse();
  if (modo === "ano") return Object.keys(D.years).filter(y => y !== "all").sort().reverse().map(y => [y, nDia(y + "-01-01"), nDia(y + "-12-31")]);
  if (modo === "tudo") return [[`desde ${data(D.meta.first).replace(/^\d+ /, "")}`, nDia(D.meta.first.slice(0, 10)), nDia(D.meta.last.slice(0, 10))]];
  const [a, b] = [rel.de, rel.ate].sort(); return [[a === b ? data(a) : `${data(a)} a ${data(b)}`, nDia(a), nDia(b)]];
}
/** Conta um período. Devolve as primeiras linhas [título, artista, vezes, ano, cd, cores], já em ordem.
 *  As cores são de um disco: o próprio, o da faixa ou o mais ouvido do artista no período. */
function contar(d, tipo, ini, fim, quantas = Infinity) {
  const n = new Map, doArtista = new Map; let total = 0;
  for (const [dia, ...xs] of d.dias) if (dia + d.zero >= ini && dia + d.zero <= fim) for (const f of xs) {
    const [, a, al] = d.faixas[f], k = tipo === "albums" ? al : tipo === "artists" ? a : d.igual[f]; total++;
    if (k >= 0) soma(n, k);
    if (al >= 0 && tipo === "artists") { if (!doArtista.has(a)) doArtista.set(a, new Map); soma(doArtista.get(a), al); }
  }
  const cor = al => al >= 0 ? d.discos[al][4] : 0;
  const linhas = emOrdem(n).slice(0, quantas).map(([k, v]) => {
    if (tipo === "artists") return [d.artistas[k], "", v, 0, 0, doArtista.has(k) ? cor(emOrdem(doArtista.get(k))[0][0]) : 0];
    if (tipo === "tracks") { const [nome, a, al] = d.faixas[k]; return [nome, d.artistas[a], v, 0, 0, cor(al)]; }
    const [nome, a, ...resto] = d.discos[k]; return [nome, d.artistas[a], v, ...resto];
  });
  return { linhas, total };
}
const NOMES = { albums: ["disco", "discos", "ouvidos", "Meu"], artists: ["artista", "artistas", "ouvidos", "Meu"], tracks: ["faixa", "faixas", "ouvidas", "Minha"] };
const titulo = (tipo, n) => { const [um, muitos, ouvidos, meu] = NOMES[tipo]; return n === 0 ? "Silêncio" : n === 1 ? `${meu} ${um} mais ${ouvidos.slice(0, -1)}` : `${meu}s ${n} ${muitos} mais ${ouvidos}`; };
const CDS = { L: 354, A: 128, r: 62, passo: 57.5 };
/** Os cinco primeiros como CDs lisos, o primeiro por cima. Sem nenhum, fica só o contorno de um CD. */
const cds = (xs, chao, branco) => {
  const em = i => `cx="${CDS.r + i * CDS.passo}" cy="64"`;
  if (!xs.length) return [CDS.r - 1, 20, 8].map(r => `<circle ${em(0)} r="${r}" fill="none" stroke="#8d8d87" stroke-opacity=".6" stroke-width="1.5"/>`).join("");
  return xs.slice(0, 5).map((x, i) => { const [a, b] = x[5] || [branco, "#d8d8d1"]; return `<circle ${em(i)} r="64.5" fill="${chao}"/><circle ${em(i)} r="${CDS.r}" fill="${a}"/><circle ${em(i)} r="61.5" fill="none" stroke="#fff" stroke-opacity=".18"/><circle ${em(i)} r="20" fill="${b}"/><circle ${em(i)} r="8" fill="${chao}"/>`; }).reverse().join("");
};
/** Das três cores de um disco, a primeira que aparece sobre o preto. */
const corNoPreto = c => c && c.find(x => contraste("#171716", x) >= 2.6) || "#e6e6e0";
const ANO = { x: 177, y: 118, t: 21 }; // o ano escrito no selo, na escala do desenho
/** Meio vinil com um risco por dia do ano, de janeiro, à esquerda, a dezembro. O comprimento é o tanto que tocou, e a cor, a do disco
 *  do dia. Devolve o desenho, de 354 por 128, e a cor em que se lê o ano escrito no selo. */
function meioVinil(d, ano, branco) {
  const ini = nDia(`${ano}-01-01`), dias = nDia(`${ano}-12-31`) - ini + 1, X = 177, Y = 127, R0 = 47, R1 = 118, porDia = new Map, noAno = new Map;
  const em = (r, g) => `${(X - r * Math.cos(g)).toFixed(2)} ${(Y - r * Math.sin(g)).toFixed(2)}`, meia = r => `M${X - r} ${Y}A${r} ${r} 0 0 1 ${X + r} ${Y}`;
  for (const [dia, ...xs] of d.dias) {
    const k = dia + d.zero - ini; if (k < 0 || k >= dias) continue;
    const m = new Map; for (const f of xs) { const al = d.faixas[f][2]; if (al >= 0) { soma(m, al); soma(noAno, al); } }
    porDia.set(k, [xs.length, m.size ? d.discos[emOrdem(m)[0][0]][4] : 0]);
  }
  const teto = [...porDia.values()].map(x => x[0]).sort((a, b) => a - b)[Math.floor(porDia.size * .97)]; // um dia fora do comum não encolhe os outros
  const c = noAno.size && d.discos[emOrdem(noAno)[0][0]][4] || [branco, "#d8d8d1", "#8a8a84"];
  const riscos = Array.from({ length: dias }, (_, k) => {
    const g = Math.PI * (k + .5) / dias, [n, cor] = porDia.get(k) || [0], h = n ? Math.max(1.2, (R1 - R0) / 2 * Math.min(1, n / teto) ** .7) : .35, meio = (R0 + R1) / 2;
    return `<path d="M${em(meio - h, g)}L${em(meio + h, g)}" stroke="${corNoPreto(cor)}" ${n ? `stroke-width=".82"` : `stroke-width=".5" stroke-opacity=".45"`}/>`;
  }).join("");
  return [`<path d="${meia(124)}Z" fill="#171716"/>${riscos}<path d="${meia(40)}Z" fill="${c[0]}"/><path d="${meia(36)}" fill="none" stroke="${c[2]}" stroke-width="1.1"/>`, tintaSobre(c[0], c[2], c[1])];
}
const autoria = (x, tipo) => tipo === "albums" && x[3] && !x[0].includes(x[3]) ? `${x[1]}, ${x[3]}` : x[1];
const linhaRel = (x, i, tipo) => `<li><span class="pos n">${i + 1}</span>${tocavel(x[0], tipo === "artists" ? abre("artista", x[0]) : abre(tipo === "albums" ? "disco" : "faixa", x[1], x[0]))}<span class="n">${num(x[2])}</span>${x[1] ? `<small class="um">${esc(autoria(x, tipo))}</small>` : ""}</li>`;

/** A imagem para compartilhar: o desenho em cima e a lista embaixo, sempre no tema claro. */
async function fotografar(r) {
  const vinil = r.ano && meioVinil(await abrirDiario(), r.ano, "#fdfdfb"), [x0, larguraV] = vinil ? [48, 258] : [0, CDS.L], escala = 960 / larguraV, cena = Math.round(CDS.A * escala);
  const W = 1080, N = r.linhas.length, col = N > 20 ? 2 : 1, porCol = Math.ceil(N / col), a = N <= 5 ? 118 : N <= 10 ? 102 : N <= 20 ? 82 : 78, topo = cena + 270, H = Math.round(topo + porCol * a + 110);
  const tela = document.createElement("canvas"); tela.width = W; tela.height = H; const c = tela.getContext("2d");
  await Promise.all([400, 650].map(p => document.fonts.load(`${p} 40px Schibsted`)));
  const letra = (peso, t) => { c.font = `${peso} ${t}px Schibsted, system-ui, sans-serif`; }, caixa = (x, y, w, h, q, cor) => { c.fillStyle = cor; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, q) : c.rect(x, y, w, h); c.fill(); };
  const cabe = (t, w) => { if (c.measureText(t).width <= w) return t; let k = t.length; while (k && c.measureText(t.slice(0, k).trimEnd() + "…").width > w) k--; return t.slice(0, k).trimEnd() + "…"; };
  const escreve = (t, x, y, w, cor, lado = "left") => { c.fillStyle = cor; c.textAlign = lado; c.fillText(cabe(t, w), x, y); };
  caixa(0, 0, W, H, 0, "#e3e3df");
  const img = new Image(); await new Promise((ok, erro) => { img.onload = ok; img.onerror = erro; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${cena}" viewBox="${x0} 0 ${larguraV} ${CDS.A}">${vinil ? vinil[0] : cds(r.linhas, "#e3e3df", "#fdfdfb")}</svg>`); });
  c.drawImage(img, 60, 70, 960, cena);
  if (vinil) { letra(650, ANO.t * escala); escreve(r.ano, 60 + (ANO.x - x0) * escala, 70 + ANO.y * escala, W, vinil[1], "center"); } // a letra do app não entra no desenho
  letra(650, 60); escreve(r.titulo, 60, cena + 162, W - 120, "#1a1a18"); letra(450, 38); escreve(r.periodo, 60, cena + 216, W - 120, "#55554f");
  const larg = (W - 120 - (col - 1) * 40) / col, pos = col === 2 ? 50 : 66, g = Math.round(a * (a > 100 ? .33 : .37)), p = Math.round(g * .78);
  r.linhas.forEach((x, i) => {
    const X = 60 + Math.floor(i / porCol) * (larg + 40), Y = topo + i % porCol * a, fim = X + larg, T = X + pos, meio = Y + a / 2 + g * .35, sub = autoria(x, r.tipo);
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
  const ultimo = D.meta.last.slice(0, 10);
  rel.ate ||= ultimo; rel.de ||= isoDe(nDia(ultimo) - 29);
  const grupo = (nome, ops, rotulo) => seletor(nome, ops, String(rel[nome]), rotulo).replace("data-escolha", "data-rel");
  $("#tela").innerHTML = `<h1>Relatórios</h1><div class="apar"><svg class="cds" id="kd" viewBox="0 0 ${CDS.L} ${CDS.A}" aria-hidden="true"></svg><h2 class="um" id="kt">\u00a0</h2>`
    + grupo("tipo", [["albums", "Discos"], ["artists", "Artistas"], ["tracks", "Faixas"]], "O que contar") + grupo("n", [["5", "5"], ["10", "10"], ["20", "20"], ["50", "50"]], "Quantos") + grupo("modo", [["semana", "Semana"], ["mes", "Mês"], ["ano", "Ano"], ["tudo", "Tudo"], ["datas", "Datas"]], "Período")
    + `<div class="quando" id="rq"></div><div class="par"><button type="button" class="bt cheio" id="manda" disabled>Compartilhar</button><button type="button" class="bt" id="copia" disabled>Copiar texto</button></div></div><div id="rl"><p class="fraca">Abrindo o histórico…</p></div>`;
  const manda = $("#manda"), copia = $("#copia"), q = $("#rq"), teste = new File([""], "a.png", { type: "image/png" }), envia = !!navigator.canShare?.({ files: [teste] });
  let d = null, r = null, foto = null, espera = 0;
  if (!envia) manda.textContent = "Baixar imagem";
  const conta = () => {
    if (!d) return;
    const ps = periodos(rel.modo), [periodo, ini, fim] = ps[rel.k[rel.modo] || 0], ult = d.zero + d.dias.at(-1)[0]; // sem internet, pode ser de antes do resto
    const { linhas: xs, total } = contar(d, rel.tipo, ini, fim, rel.n);
    r = { tipo: rel.tipo, linhas: xs, titulo: titulo(rel.tipo, xs.length), periodo, ano: rel.modo === "ano" && xs.length ? periodo : "", rodape: `${faixas(total)} no período${fim >= ult && ini <= ult ? `, até ${data(isoDe(ult))}` : ""}` };
    const [vinil, tinta] = r.ano ? meioVinil(d, r.ano, "#fdfdfb") : [];
    $("#kt").textContent = r.titulo; $("#kd").innerHTML = vinil ? `${vinil}<text x="${ANO.x}" y="${ANO.y}" text-anchor="middle" style="fill:${tinta};font-size:${ANO.t}px;font-weight:650">${r.ano}</text>` : cds(xs, "var(--fundo)", "var(--branco)");
    $("#rl").innerHTML = xs.length ? `<ol class="linhas num">${xs.map((x, i) => linhaRel(x, i, rel.tipo)).join("")}</ol><p class="fraca rodape">${r.rodape}</p>` : `<p class="fraca">Nada tocou neste período.</p>`;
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
      q.innerHTML = `<button type="button" class="bt" aria-label="Período anterior">${icone("M15 5l-7 7 7 7")}</button><select class="campo" id="r-periodo" aria-label="Qual período">${ps.map((p, i) => `<option value="${i}">${maiusc(p[0])}</option>`).join("")}</select><button type="button" class="bt" aria-label="Período seguinte">${icone("M9 5l7 7-7 7")}</button>`;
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
  abrirDiario().then(x => { if (!manda.isConnected) return; d = x; conta(); }).catch(e => { console.error(e); if (manda.isConnected) $("#rl").innerHTML = `<p class="fraca">${SEM_DIARIO}</p>`; });
}

/* ---------- Contracapa: o índice, como se usa e os créditos ---------- */
function contracapa() {
  const M = D.meta, hora = new Date(D.atualizado).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }), dias = nDia(M.last.slice(0, 10)) - nDia(M.first.slice(0, 10)) + 1;
  const lado = (t, xs) => `<h3>${t}</h3>${pontilhado(xs.map(([h, a, n]) => [a, n, ` href="#${h}"`]), 9)}`;
  $("#tela").innerHTML = `<h1>Contracapa</h1><div class="apar"><h2>Meus scrobbles</h2><p class="fraca">${faixas(M.n)} desde ${porExtenso(M.first)}</p>`
    + lado("Lado A", [["inicio", "Início", plural(D.semanas.length, "semana", "semanas")], ["rankings", "Rankings", plural(M.albums, "disco", "discos")], ["historia", "História", plural(D.months.length, "mês", "meses")]])
    + lado("Lado B", [["generos", "Gêneros", plural(D.genres.length, "gênero", "gêneros")], ["descobrir", "Descobrir", plural(D.banca.fontes.length, "fonte", "fontes")], ["relatorios", "Relatórios", "à sua escolha"]])
    + `<p class="fraca selinho">Edição nº ${num(dias)}, prensada em ${porExtenso(emBrasilia(D.atualizado))}, às ${hora}.<br>Disco é cultura.</p></div><div class="resto creditos">`
    + [["O toca-discos", "Toque no vinil para vê-lo de perto. Entre o último sulco e o selo está riscado o dia em que ele chegou aqui e a primeira faixa que tocou, e dá para riscar um recado no lugar. Toque no pé do braço para parar ou soltar o disco. A agulha anda da borda ao selo de janeiro a dezembro, e cada anel claro é uma semana do ano em que o disco tocou. De 1990 em diante os discos são CDs, e aí o braço descansa."],
      ["A estante", "Cada lombada é um disco, e as de pontas transparentes são CDs. A estante pode ser arrumada pela ordem de chegada, pelo ano ou pela cor. “Puxar um” sorteia um disco que não toca há mais de 30 dias."],
      ["Os sons", "O botão no canto do toca-discos liga e desliga os sons, que são feitos na hora, sem gravação nenhuma. O estalo do vinil se repete a cada giro, e na espiral o mês em que você ouviu mais soa mais forte."],
      ["As cores", "Lembram as da capa de cada disco. Nenhuma capa é baixada. O que está branco ainda não tem cor."],
      ["A espiral", "A agulha começa na borda, em janeiro, e cada volta é um ano. Quanto mais comprido o risco, mais faixas naquela semana. O selo tem as cores do disco mais ouvido do ano. Um toque no nome de um artista acende só os riscos dele."],
      ["Os relatórios", "Os CDs são os cinco primeiros da lista. No relatório de um ano, cada risco do meio vinil é um dia, de janeiro, à esquerda, a dezembro, com a cor do disco que mais tocou nele."],
      ...(larga() ? [["No computador", "As teclas de 1 a 6 trocam de tela, e as setas passam as semanas no Início. Na espiral e no relógio, um clique prende o que está debaixo do mouse."]] : []),
      ["O que entra na conta", `Edições do mesmo disco e versões remasterizadas da mesma gravação contam juntas, e um disco de dois artistas, como o Clube da Esquina, é um disco só.${M.dobras ? ` O Last.fm marcou ${num(M.dobras)} faixas em dobro, quase todas em 2023 e no começo de 2024, e cada uma conta uma vez só.` : ""}${M.noise ? ` As ${num(M.noise)} faixas de chuva e ruído para concentração ficam fora dos rankings.` : ""} Gênero, década e país foram anotados artista por artista e cobrem ${num(M.coverage, 0)}% das faixas.`],
      ["Quem recomenda", `Gente: revistas, blogs, canais e listas de críticos. O app só conta as citações e leva ao texto. As fontes lidas todo dia são ${enumera(D.banca.fontes.map(esc))}.`],
      ["Créditos", `Histórico do Last.fm até 2026 e, desde então, do Spotify. Letra Schibsted Grotesk. O rosto do ícone é o Rei Carmesim, que Barry Godber pintou em 1969 para a parte de dentro da capa de In the Court of the Crimson King. Os recados na cera dos Smiths, do Clash e do Led Zeppelin são os das prensagens originais; <a href="https://www.thevinylfactory.com/features/secret-history-messages-etched-runout-groove" target="_blank" rel="noopener">a Vinyl Factory conta a história desse costume</a>.`]].map(([t, p]) => `<section><h3>${t}</h3><p>${p}</p></section>`).join("") + "</div>";
}

/* ---------- navegação ---------- */
const telas = { inicio, rankings, historia, generos, descobrir, relatorios, contracapa };
const atual = () => Object.hasOwn(telas, location.hash.slice(1)) ? location.hash.slice(1) : "inicio";
function mostrar(topo) {
  const k = atual(); $("#tela").className = k === "historia" ? `${k} ${estado.parte}` : k; som.parar(); telas[k]();
  $$("nav a").forEach(a => a.hash === "#" + k ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  ponteiro(); if (topo) scrollTo(0, 0);
}
/** A escala tem uma agulha só, que corre até a aba aberta. A contracapa não tem aba, e nela a agulha sai. */
function ponteiro() {
  const p = $(".ponteiro"), a = $("nav [aria-current]"); p.hidden = !a; if (!a) return p.classList.remove("anda");
  p.style.transform = larga() ? `translateY(${a.offsetTop + a.offsetHeight / 2}px)` : `translateX(${a.offsetLeft + a.offsetWidth / 2}px)`;
  requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add("anda"))); // a primeira vez não corre
}
function manter(f) { const y = scrollY; f(); scrollTo(0, y); }
/** O botão seco, em tudo o que se aperta e não tem som próprio. */
document.addEventListener("click", e => { const b = e.target.closest("button, a[href^='#'], a.bt"); if (b && !b.disabled && !b.matches(".toca, .para, .volume, [data-passo], [data-salto], [data-abre], .encarte [data-fecha], .est button")) som.toca("botao"); }, true);
document.addEventListener("click", e => {
  const p = s => e.target.closest(s), q = p("[data-abre]"), luz = p("[data-acende]"), b = p("[data-escolha] button"), g = p("[data-guarda]"), x = p("[data-dispensa]"), m = p("[data-mais]"), a = p("a[href^='#']");
  if (q) abrirEncarte(...JSON.parse(q.dataset.abre)).then(() => fecharJanela($("#busca"))); // o encarte cobre a busca antes de ela sair
  else if (p("[data-procura]")) abrirBusca();
  else if (luz) { // do encarte para a espiral, com o artista aceso
    estado.aceso = luz.dataset.acende; estado.parte = "tempo"; estado.semana = "";
    if (atual() !== "historia") history.replaceState(null, "", "#historia"); // o passo que era da janela vira o da tela
    fecharJanela($("#encarte")); mostrar(true);
  } else if (b) { const nome = b.parentElement.dataset.escolha, x = b.parentElement.scrollLeft; estado[nome] = b.dataset.v; manter(mostrar); const s = $(`[data-escolha="${nome}"]`); s.scrollLeft = x; $(`[data-v="${b.dataset.v}"]`, s).focus({ preventScroll: true }); }
  else if (m) { const escondidas = $$("[hidden]", m.previousElementSibling); escondidas.forEach(l => { l.hidden = false; }); m.remove(); $("button", escondidas[0])?.focus({ preventScroll: true }); }
  else if (g) {
    const [a, d] = JSON.parse(g.dataset.guarda), tem = temGuardado(a, d);
    guardados = tem ? guardados.filter(q => id(...q) !== id(a, d)) : [...guardados, [a, d]]; guarda.por("guardados", guardados);
    $$("[data-guarda]").filter(q => q.dataset.guarda === g.dataset.guarda).forEach(q => { q.setAttribute("aria-pressed", !tem); q.textContent = tem ? "Guardar" : "Guardado"; }); // a lista se refaz na próxima visita, sem a tela pular
  } else if (x) { dispensados.add(x.dataset.dispensa); guarda.por("dispensados", [...dispensados]); const ul = x.closest("ul"); x.closest("li").remove(); if (!ul.children.length) manter(mostrar); }
  else if (a && history.state?.janela) { // com o disco de perto: o passo que era dele vira o da tela
    e.preventDefault(); if (a.hash !== "#" + atual()) { history.replaceState(null, "", a.hash); estado.semana = ""; } mostrar(true);
  }
  else if (e.target.id === "volta") { dispensados.clear(); guarda.por("dispensados", []); mostrar(true); }
});
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey || $("dialog[open]") || e.target.matches("input, select, textarea")) return;
  if (/^[1-6]$/.test(e.key)) $$("nav a")[e.key - 1].click();
  else if (atual() === "inicio" && !e.target.matches(".fita")) $(`[data-passo="${{ ArrowLeft: -1, ArrowRight: 1 }[e.key]}"]`)?.click();
});
addEventListener("hashchange", () => { estado.semana = ""; if (D) mostrar(true); });
let largura = innerWidth; addEventListener("resize", () => { if (D && innerWidth !== largura) { largura = innerWidth; manter(mostrar); } });
async function carregar() {
  const r = await fetch("dados.json"); if (!r.ok) throw new Error(r.status);
  const novo = await r.json().catch(async e => { const g = await caches.match("dados.json"); if (!g) throw e; return g.json(); }); // veio cortado
  const mudou = !D || novo.atualizado !== D.atualizado; D = novo;
  if (mudou) renovarDiario().catch(() => {}); // fica à mão também para quando faltar internet
  return mudou;
}
moldes();
carregar().then(() => document.fonts.ready).then(() => mostrar()).catch(e => { console.error(e); $("#tela").innerHTML = `<p class="carregando">Não consegui carregar os dados. Confira a internet e abra o app de novo.</p>`; });
// O app fica aberto em segundo plano: ao voltar, busca o que mudou.
document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar().then(async mudou => { if (!mudou) return; await abrirDiario().catch(() => {}); manter(mostrar); }).catch(() => {}); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
