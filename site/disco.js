"use strict";
/* O disco: o desenho do vinil e do CD, o encarte que sai da capa, a busca e o que está riscado na cera. */

/* ---------- vinil e CD ---------- */
const linear = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const luz = h => { const [r, g, b] = linear(h); return .2126 * r + .7152 * g + .0722 * b; };
const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
/** A primeira cor que se lê bem sobre o fundo. Sem nenhuma, branco ou preto; o preto do app não chega a 4,5 em alguns tons médios. */
const tintaSobre = (fundo, ...tenta) => tenta.find(c => contraste(fundo, c) >= 5) || (contraste(fundo, "#ffffff") > contraste(fundo, "#000000") ? "#ffffff" : contraste(fundo, "#161615") >= 4.5 ? "#161615" : "#000000");
const ponto = (r, g) => `${(r * Math.sin(g * Math.PI / 180)).toFixed(2)} ${(-r * Math.cos(g * Math.PI / 180)).toFixed(2)}`;
const fatia = (r, a, b, r0 = 0) => `M${ponto(r0, a)}L${ponto(r, a)}A${r} ${r} 0 ${+(b - a > 180)} 1 ${ponto(r, b)}L${ponto(r0, b)}${r0 ? `A${r0} ${r0} 0 ${+(b - a > 180)} 0 ${ponto(r0, a)}` : ""}Z`;
function moldes() {
  // O brilho fica parado, porque a luz não gira com o disco.
  const brilho = [40, 220].map(c => [21, 17, 13, 9, 5].map(m => `<path d="${fatia(98, c - m, c + m, 38)}" fill="#fff" fill-opacity=".028"/>`).join("")).join("");
  const sulcos = [95, 91.5, 88, 84.5, 78, 74.5, 71, 67.5, 61, 57.5, 54, 50.5, 47].map(r => `<circle r="${r}" stroke="var(--sulco)" stroke-width=".8" fill="none"/>`).join("") + [81.2, 64.2, 43].map(r => `<circle r="${r}" stroke="#000" stroke-opacity=".55" stroke-width="1.6" fill="none"/>`).join("");
  const arco = ["#dfe0df", "#f7f7f5", "#d3e6e4", "#dbe3f1", "#ecdfee", "#f7ead9", "#eceedb", "#d6d8d8", "#c9cbcb"], N = 180;
  const mistura = (a, b, t) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
  const prata = Array.from({ length: N }, (_, i) => { const p = (i / N * 2 % 1) * arco.length, k = Math.floor(p); return `<path d="${fatia(98, i * 360 / N - .6, (i + 1) * 360 / N + .6, 12)}" fill="${mistura(arco[k], arco[(k + 1) % arco.length], p - k)}"/>`; }).join("");
  $("#moldes").innerHTML = `<g id="pvc"><circle r="99" fill="var(--pvc)" stroke="var(--sulco)"/>${sulcos}${brilho}</g><g id="prata"><circle r="99" fill="#d4d5d4"/>${prata}<circle r="98.5" fill="none" stroke="#9a9b99" stroke-width="1"/></g>`
    + `<g id="miolo"><circle r="37" fill="#e9eae8" stroke="#a5a6a3" stroke-width=".8"/><circle r="27" fill="var(--prato)" stroke="#a5a6a3" stroke-width=".8"/><circle r="19" fill="none" stroke="#a5a6a3" stroke-width=".8"/><circle r="12.5" fill="var(--vao)"/></g>`;
}
const semCor = ["#f6f6f2", "#dcdcd5", "#8a8a84"];
const selo = c => { c = c || semCor; return `<circle r="36" fill="${c[0]}"/><path d="M-34.98 8.5A36 36 0 0 0 34.98 8.5Z" fill="${c[1]}"/><circle r="32.5" fill="none" stroke="${c[2]}" stroke-width="1.1"/><circle r="2.6" fill="var(--prato)"/>`; };
const impressao = c => { c = c || semCor; return `<path d="M-94.92 20A97 97 0 0 0 94.92 20Z" fill="${c[0]}"/><path d="M-94.92 20H94.92L96.25 12H-96.25Z" fill="${c[1]}"/><path d="M-96.49 10H96.49" stroke="${c[2]}" stroke-width="1.4"/><use href="#miolo"/>`; };
const vinil = c => `<use href="#pvc"/>${selo(c)}`, cd = c => `<use href="#prata"/>${impressao(c)}`;
const disquinho = (ehCd, c) => `<svg viewBox="-100 -100 200 200" aria-hidden="true">${ehCd ? `<g transform="scale(.76)">${cd(c)}</g>` : vinil(c)}</svg>`;
/** O corpo fica parado, porque a luz não gira com o disco; giram o selo e a cera. */
const discoVivo = (ehCd, c, aneis = "", cera = "") => `<svg viewBox="-100 -100 200 200" aria-hidden="true"><use href="#${ehCd ? "prata" : "pvc"}"/>${aneis}</svg><div class="gira"><svg viewBox="-100 -100 200 200" aria-hidden="true">${ehCd ? impressao(c) : selo(c) + cera}</svg></div>`;
const comAno = (nome, ano) => ano && !nome.includes(ano) ? `${nome}, ${ano}` : nome;

/* ---------- o encarte: o disco sai da capa ---------- */
const COMECO = 21; // o que tocou nos primeiros dias do histórico não chegou ali: já vinha de antes
/** Tudo o que o diário sabe de um disco ou de um artista. */
function ficha(d, ehDisco, k) {
  const meses = new Map, fs = new Map, ds = new Map; let n = 0, dias = 0, um = null, fim = 0;
  for (const [dia, ...xs] of d.dias) {
    const meus = xs.filter(f => d.faixas[f][ehDisco ? 2 : 1] === k); if (!meus.length) continue;
    um ??= [dia, meus[0]]; fim = dia; dias++; n += meus.length; soma(meses, isoDe(dia + d.zero).slice(0, 7), meus.length);
    for (const f of meus) { soma(fs, d.igual[f]); if (d.faixas[f][2] >= 0) soma(ds, d.faixas[f][2]); }
  }
  return { n, dias, um, fim, meses, faixas: emOrdem(fs), discos: emOrdem(ds) };
}
const quandoFoi = (d, dia) => { const h = nDia(emBrasilia(Date.now())) - d.zero - dia; return h <= 0 ? "hoje" : h === 1 ? "ontem" : h < 45 ? `há ${h} dias` : `em ${porExtenso(isoDe(dia + d.zero))}`; };
function prosa(d, F, ehDisco, lugar) {
  const [dia, f] = F.um, quando = porExtenso(isoDe(dia + d.zero)), primeira = `“${esc(d.faixas[f][0])}”`;
  if (F.n === 1) return `Tocou uma vez só, em ${quando}: ${primeira}.`;
  if (F.dias === 1) return `Tocou num dia só, ${quando}: ${faixas(F.n)}, a começar por ${primeira}.`;
  const chegou = dia <= COMECO ? `Já tocava quando este histórico começou, em ${mes(d.inicio)}` : `Chegou em ${quando}, com ${primeira}`;
  const [cheio, n] = [...F.meses].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))[0];
  return `${chegou}. De lá para cá foram ${faixas(F.n)} em ${F.dias} dias${lugar <= 200 ? `, o que dá o ${lugar}º lugar entre os seus ${ehDisco ? "discos" : "artistas"}` : ""}.`
    + (F.meses.size > 1 && n > 2 ? ` O mês mais cheio foi ${mes(cheio)}, com ${num(n)}.` : "") + ` A última vez foi ${quandoFoi(d, F.fim)}.`;
}
/** Uma barra por mês, do primeiro ao último do histórico, com os anos embaixo. */
function barrasDoMes(meses) {
  const ms = D.months.map(m => m.m), mx = Math.max(...meses.values()), anos = [...new Set(ms.map(m => m.slice(0, 4)))];
  return `<div class="meses" role="img" aria-label="Faixas por mês">${ms.map(m => meses.has(m) ? `<i style="--h:${(100 * meses.get(m) / mx).toFixed(1)}%" title="${maiusc(mes(m))}: ${num(meses.get(m))}"></i>` : "<i></i>").join("")}</div>`
    + `<div class="anos">${anos.map(y => `<span style="flex:${ms.filter(m => m.startsWith(y)).length}">${y}</span>`).join("")}</div>`;
}
/** O que o toque pediu, no diário: [é disco?, número]. Uma faixa abre o disco em que mais tocou; sem disco, abre o artista. */
function achar(d, tipo, artista, nome) {
  const q = indice(d), a = q.artista.get(artista); let al = tipo === "disco" ? q.disco.get(id(artista, nome)) : undefined;
  if (tipo === "faixa") {
    const n = new Map; for (const [, ...xs] of d.dias) for (const f of xs) { const [t, b, x] = d.faixas[f]; if (t === nome && b === a && x >= 0) soma(n, x); }
    al = emOrdem(n)[0]?.[0];
  }
  return al !== undefined ? [true, al] : a !== undefined ? [false, a] : null;
}
function porEncarte(disco, papel, ehCd) {
  const cx = $("#encarte"); cx.classList.toggle("fica", cx.open); // já aberto, troca o conteúdo sem subir de novo
  if (!cx.open || !$(".prosa.fraca", cx)) som.toca("sai", 0, .1); // o que estava carregando já fez o som
  cx.innerHTML = `<div class="sai${ehCd ? " cd" : ""}" data-fecha>${disco}</div><article class="papel" tabindex="-1"><button type="button" class="fecha" data-fecha aria-label="Fechar">${icone("M5 5l14 14M19 5L5 19")}</button>${papel}</article>`;
  abrirJanela(cx); $(".papel", cx).focus({ preventScroll: true });
}
const encarteVazio = texto => porEncarte(discoVivo(false, 0), `<h2 id="et">Encarte vazio</h2><p class="prosa">${texto}</p>`); // toda falha que nasce de um toque é dita aqui
async function abrirEncarte(tipo, artista, nome) {
  const leitura = abrirDiario().catch(e => { console.error(e); return null; }), demora = await Promise.race([leitura.then(() => false), dorme(300).then(() => true)]);
  if (demora) porEncarte(discoVivo(false, 0), `<h2 id="et">${esc(nome || artista)}</h2><p class="prosa fraca">Abrindo o histórico…</p>`);
  const d = await leitura; if (demora && !$("#encarte").open) return; // foi fechado antes de o histórico chegar
  if (!d) return encarteVazio(SEM_DIARIO);
  const achado = achar(d, tipo, artista, nome); if (!achado) return encarteVazio("Este nome ainda não está no histórico guardado aqui. Com internet, ele aparece na próxima vez que o app abrir.");
  const [ehDisco, k] = achado, q = indice(d), F = ficha(d, ehDisco, k), capa = ehDisco ? k : F.discos[0]?.[0] ?? -1; // o artista vem com o disco dele que mais tocou
  const [titulo, qa, ano, ehCd, cores] = capa >= 0 ? d.discos[capa] : ["", k, 0, 0, 0], quem = d.artistas[ehDisco ? qa : k], deVinil = capa >= 0 && !ehCd;
  const link = (tipo, nome, a = quem) => `<button type="button" class="link"${abre(tipo, a, nome)}>${esc(nome || a)}</button>`;
  const outros = new Map; if (ehDisco) for (const [f, n] of F.faixas) if (d.faixas[f][1] !== qa) soma(outros, d.faixas[f][1], n);
  const com = emOrdem(outros).filter(([, n]) => n >= F.n / 10).map(([a]) => link("artista", "", d.artistas[a])); // um disco pode ser de mais de um artista
  const discos = () => pontilhado(F.discos.map(([al, n]) => { const [t, , y, cdq, c] = d.discos[al]; return [comAno(t, y), num(n), abre("disco", quem, t), disquinho(cdq, c)]; }), 6);
  porEncarte(discoVivo(ehCd, cores, deVinil ? sulcosDe(pesosPorMes(d, capa)) : "", deVinil ? ceraDe(d, capa) : ""),
    `<h2 id="et">${esc(ehDisco ? titulo : quem)}</h2><p class="de">${ehDisco ? link("artista") + (com.length ? ` com ${enumera(com)}` : "") + (ano && !titulo.includes(ano) ? `, ${ano}` : "") : capa >= 0 ? `Girando, ${link("disco", titulo)}` : ""}</p>`
    + `<p class="prosa">${prosa(d, F, ehDisco, (ehDisco ? q.lugarD : q.lugarA).get(k))}</p>${barrasDoMes(F.meses)}${!ehDisco && F.discos.length ? `<h3>Discos</h3>${discos()}` : ""}`
    + `<h3>${ehDisco ? "O que mais tocou" : "Faixas"}</h3>${pontilhado(F.faixas.map(([f, n]) => [d.faixas[f][0], num(n)]), ehDisco ? 12 : 8)}`
    + `<div class="par"><a class="bt cheio" target="_blank" rel="noopener" href="${spotify(quem, ehDisco ? titulo : "")}">Ouvir</a><button type="button" class="bt" data-acende="${esc(quem)}">Ver na história</button></div>`, ehCd);
}

/* ---------- a busca: o histórico inteiro, não só os primeiros lugares ---------- */
/** Os doze melhores: primeiro os nomes que começam com o texto, depois os mais ouvidos. */
function procurar(d, texto) {
  const q = indice(d), t = plano(texto), junto = s => s.replaceAll(" ", ""), tj = junto(t); if (!t) return [];
  d.busca ||= [...d.artistas.map((a, i) => ["artista", a, a, "Artista", q.vezesA.get(i)]), ...d.discos.map(([al, a], i) => ["disco", d.artistas[a], al, `Disco de ${d.artistas[a]}`, q.vezesD.get(i)]),
    ...[...q.vezesF].map(([f, n]) => { const [t, a] = d.faixas[f]; return ["faixa", d.artistas[a], t, `Faixa de ${d.artistas[a]}`, n]; })].map(x => [...x, plano(x[2])]);
  const nota = p => p === t ? 4 : t.length < 2 ? 0 : p.startsWith(t) ? 3 : ` ${p}`.includes(` ${t}`) ? 2 : junto(p).includes(tj) ? 1 : 0; // "acdc" acha "AC/DC"
  return d.busca.map(x => [nota(x[5]), x]).filter(x => x[0]).sort((a, b) => b[0] - a[0] || b[1][4] - a[1][4]).slice(0, 12).map(x => x[1]);
}
$("#oque").addEventListener("keydown", e => { if (e.key === "Enter") larga() ? $("#achados button")?.click() : e.target.blur(); }); // no celular, o Enter só recolhe o teclado
function abrirBusca() { abrirJanela($("#busca")); $("#oque").select(); }
$("#oque").addEventListener("input", async () => {
  const d = await abrirDiario().catch(() => null), texto = $("#oque").value, xs = d ? procurar(d, texto) : [];
  $("#achados").innerHTML = xs.length ? lista(xs.map(([tipo, a, n, detalhe, k]) => [n, detalhe, num(k), abre(tipo, a, n)]), 12) : plano(texto).length > 1 ? `<p class="fraca">${d ? "Nada com esse nome no histórico." : SEM_DIARIO}</p>` : "";
});

/* ---------- a cera: o que está riscado entre o último sulco e o selo ---------- */
/** Letras de um traço só, numa grade de 4 por 6: [largura, desenho]. */
const RISCOS = { A: [4, "0 6L2 0L4 6M.7 4H3.3"], B: [3.8, "0 0V6H2.4L3.8 5V3.9L2.6 3H0M2.6 3L3.5 2.2V.9L2.3 0H0"], C: [3.8, "3.8 1L2.8 0H1.2L0 1.4V4.6L1.2 6H2.8L3.8 5"], D: [3.9, "0 0V6H2L3.9 4.4V1.6L2 0Z"], E: [3.6, "3.6 0H0V6H3.6M0 3H2.8"], F: [3.5, "3.5 0H0V6M0 3H2.7"], G: [3.9, "3.8 1L2.8 0H1.2L0 1.4V4.6L1.2 6H2.8L3.9 4.8V3.2H2.3"], H: [4, "0 0V6M4 0V6M0 3H4"], I: [.4, ".2 0V6"], J: [3, "3 0V4.8L2 6H1L0 5"], K: [3.9, "0 0V6M3.7 0L0 3.7M1.3 2.5L3.9 6"], L: [3.3, "0 0V6H3.3"], M: [4.4, "0 6V0L2.2 3.6L4.4 0V6"], N: [4, "0 6V0L4 6V0"], O: [4, "1.2 0H2.8L4 1.4V4.6L2.8 6H1.2L0 4.6V1.4Z"], P: [3.8, "0 6V0H2.6L3.8 1V2.4L2.6 3.4H0"], Q: [4.2, "1.2 0H2.8L4 1.4V4.6L2.8 6H1.2L0 4.6V1.4ZM2.5 4.3L4.2 6.6"], R: [3.9, "0 6V0H2.6L3.8 1V2.4L2.6 3.4H0M2 3.4L3.9 6"], S: [3.9, "3.7 .9L2.7 0H1.1L0 1V2.1L1 2.9L3 3.2L3.9 4V5L2.8 6H1L0 5.1"], T: [4, "0 0H4M2 0V6"], U: [4, "0 0V4.7L1.2 6H2.8L4 4.7V0"], V: [4, "0 0L2 6L4 0"], W: [5, "0 0L1.2 6L2.5 2L3.8 6L5 0"], X: [4, "0 0L4 6M4 0L0 6"], Y: [4, "0 0L2 3L4 0M2 3V6"], Z: [4, "0 0H4L0 6H4"],
  0: [3.8, "1.2 0H2.6L3.8 1.4V4.6L2.6 6H1.2L0 4.6V1.4Z"], 1: [1.7, "0 1.2L1.5 0V6"], 2: [3.9, "0 1.2L1.2 0H2.7L3.8 1.1V2.3L0 6H3.9"], 3: [3.8, ".1 .8L1.2 0H2.6L3.6 .9V2.1L2.5 2.9H1.4M2.5 2.9L3.8 3.9V5L2.7 6H1.1L0 5.1"], 4: [4, "2.9 6V0L0 4.3H4"], 5: [3.8, "3.5 0H.4L.1 2.6L1.3 2.2H2.6L3.8 3.2V4.8L2.6 6H1.1L0 5.2"], 6: [3.8, "3.2 0L1.2 1.6L0 3.8V4.9L1.1 6H2.7L3.8 4.9V3.8L2.7 2.8H1.1L0 3.8"], 7: [3.8, "0 0H3.8L1.4 6"], 8: [3.8, "1.1 2.8L.3 2V.9L1.2 0H2.6L3.5 .9V2L2.7 2.8H1.1L0 3.8V5L1.1 6H2.7L3.8 5V3.8L2.7 2.8"], 9: [3.8, ".6 6L2.6 4.4L3.8 2.2V1.1L2.7 0H1.1L0 1.1V2.2L1.1 3.2H2.7L3.8 2.2"],
  ".": [.5, ".2 5.5V6"], ",": [.8, ".6 5.4L0 6.9"], "-": [2.2, "0 3.2H2.2"], "'": [.4, ".2 0V1.5"], "\"": [1.4, "0 0V1.4M1.2 0V1.4"], "!": [.5, ".2 0V4M.2 5.5V6"], "?": [3.5, "0 1.1L1.1 0H2.5L3.5 1V2.2L1.8 3.6V4.3M1.8 5.5V6"], ":": [.5, ".2 2V2.5M.2 5.5V6"], "/": [3, "3 0L0 6"], "&": [4, "4 6L.8 1.6V.8L1.5 0H2.2L2.9 .8V1.5L0 4V5L1 6H2.2L4 3.6"], "(": [1.2, "1.2 -.4L0 1.6V4.6L1.2 6.6"], ")": [1.2, "0 -.4L1.2 1.6V4.6L0 6.6"], "+": [2.6, "1.3 1.8V4.6M0 3.2H2.6"], "º": [2, ".5 0H1.5L2 .6V1.5L1.5 2.1H.5L0 1.5V.6Z"] };
const ACENTOS = { "\u0301": "1.4 -.8L2.8 -1.9", "\u0300": "2.6 -.8L1.2 -1.9", "\u0302": "1 -.8L2 -1.8L3 -.8", "\u0303": ".7 -.9L1.5 -1.6L2.5 -1L3.3 -1.7", "\u0327": "2 6L2.2 6.9L1.4 7.5", "\u0308": "1.2 -1.4V-1M2.8 -1.4V-1" };
/** Risca um texto num arco de raio r, com o meio no ângulo dado. O tremor da mão é sempre o mesmo para o mesmo texto. */
function riscar(texto, centro) {
  const r = 38.3, e = .47, vao = 1.7, grausPorUn = 180 / (Math.PI * (r + 1.4));
  let s = 7; for (const c of texto) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  const treme = k => { s = (s * 1664525 + 1013904223) >>> 0; return (s / 2 ** 32 - .5) * k; };
  const letras = [...texto.replace(/[‘’]/g, "'").replace(/[“”]/g, "\"").replace(/[–—]/g, "-").toUpperCase().normalize("NFC")].map(c => { const [b, ...sinais] = c.normalize("NFD"), g = RISCOS[c] || RISCOS[b]; return g ? [g[0], `M${g[1]}` + sinais.filter(q => ACENTOS[q]).map(q => `M${ACENTOS[q]}`).join("")] : [2.4, ""]; });
  let g = centro - (letras.reduce((a, l) => a + l[0] + vao, -vao) * e / 2) * grausPorUn;
  return letras.map(([w, p], i) => {
    const meio = g + w * e / 2 * grausPorUn; g += (w + vao) * e * grausPorUn;
    return p ? `<path pathLength="1" style="--i:${i}" transform="rotate(${(meio + treme(.9)).toFixed(2)}) translate(${(-w * e / 2).toFixed(2)} ${(-r - 6 * e + treme(.16)).toFixed(2)}) scale(${e})" d="${p}"/>` : "";
  }).join("");
}
/** Recados que as prensagens de verdade trazem riscados. As fontes estão no README. */
const CERA = [["The Smiths", "The Queen Is Dead", ["Fear of Manchester", "Them was rotten days"], "Na prensagem inglesa de 1986"], ["The Smiths", "Hatful of Hollow", ["The impotence of Ernest", "Ian (Eire)"], "Na prensagem inglesa de 1984"], ["The Smiths", "Strangeways, Here We Come", ["Guy Fawkes was a genius"], "Na prensagem inglesa de 1987"],
  ["The Smiths", "Meat Is Murder", ["Illness as art", "Doing the Wythenshawe waltz"], "Na prensagem inglesa de 1985"], ["The Clash", "London Calling", ["Tear", "down", "the", "walls"], "Uma em cada lado do disco duplo"], ["Led Zeppelin", "Led Zeppelin III", ["Do what thou wilt", "So mote it be"], "Nas primeiras prensagens"]];
const recados = () => guarda.ler("recados", {}) || {};
const donoDe = (d, al) => [d.artistas[d.discos[al][1]], d.discos[al][0]];
/** O que riscar: o recado do dono; sem ele, o da prensagem; sem os dois, quando o disco chegou e com que faixa. */
function textosDaCera(d, al) {
  const este = id(...donoDe(d, al)), meu = recados()[este], real = CERA.find(c => plano(id(c[0], c[1])) === plano(este)), [dia, f] = indice(d).chegou.get(al), [y, m, x] = isoDe(dia + d.zero).split("-");
  const chegada = dia <= COMECO ? "Desde o começo" : `Desde ${+x}.${+m}.${y}`, com = d.faixas[f][0], fim = com.lastIndexOf(" ", 30);
  if (meu) return { textos: [meu, chegada], nota: "Recado seu, só neste aparelho" };
  if (real) return { textos: real[2], nota: real[3] };
  return { textos: [chegada, com.length > 30 ? com.slice(0, fim > 0 ? fim : 30) : com], nota: "O dia da chegada e a primeira faixa" };
}
function ceraDe(d, al, nova) {
  const { textos } = textosDaCera(d, al), t = textos.map((x, i) => riscar(x, i * 360 / textos.length)).join("");
  return `<g class="cera${nova ? " nova" : ""}"><g class="sombra">${t}</g>${t}</g>`;
}
/** Anéis no vinil, da borda ao selo: cada um é um pedaço de tempo [raio, vezes, largura], mais claro quanto mais o disco tocou nele. */
const sulcosDe = ps => { const mx = Math.max(1, ...ps.map(p => p[1])); return `<g fill="none" stroke="#fff">${ps.map(([r, v, w]) => `<circle r="${r.toFixed(2)}" stroke-width="${w.toFixed(2)}" stroke-opacity="${(.13 + .3 * Math.sqrt(v / mx)).toFixed(2)}"/>`).join("")}</g>`; };
/** No encarte, os anéis são os meses do histórico inteiro. */
const pesosPorMes = (d, al) => { const { meses } = ficha(d, true, al), passo = 50 / D.months.length; return D.months.map((m, i) => [94 - (i + .5) * passo, meses.get(m.m) || 0, passo * .82]).filter(p => p[1]); };
/** Onde a agulha pousa em cada dia do ano, na escala do toca-discos: 101 na borda, em janeiro, e 47 no último sulco, em dezembro. */
const raioDoDia = iso => 101 - 54 * fracao(iso);
/** No toca-discos, os anéis são as semanas daquele ano, na mesma régua do braço: a agulha cai no anel da semana. */
const pesosPorSemana = (d, al, ano) => [...indice(d).semanas.get(al)].map(([s, n]) => [isoDe(s), n]).filter(([s]) => s.startsWith(ano)).map(([s, n]) => [raioDoDia(s) / 1.08, n, .86]);

/** Quantos graus um elemento está girado agora, no meio da animação ou não. */
const anguloDe = el => { const m = new DOMMatrix(getComputedStyle(el).transform); return Math.atan2(m.b, m.a) * 180 / Math.PI; };
/** De perto: a câmera chega na cera e o disco passa devagar, para dar tempo de ler. O dedo gira; um toque volta.
 *  `nota` recebe de onde veio o que está riscado, e `fim`, o ângulo em que o disco ficou. */
function lupa(deck, artista, nome, cores, { nota, fim }) {
  const TUDO = [0, 0, 354, 264], CERTO = [84, 75, 96, 71.6], NO_ALTO = -8, svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const inicial = anguloDe($(".gira", deck)) + anguloDe($(".roda", deck));
  let ang = calmo() ? NO_ALTO : inicial, vai = 1, k = 0, preso = null, desceu, andou = false, embalo = 0, ultimo = performance.now(), d = null, al;
  for (const [n, v] of Object.entries({ class: "lupa", viewBox: TUDO.join(" "), role: "button", tabindex: 0, "aria-label": "Disco de perto. As setas giram, Enter volta." })) svg.setAttribute(n, v);
  svg.innerHTML = `<rect width="354" height="264" fill="var(--fundo)"/><circle cx="132" cy="132" r="118" fill="var(--prato)"/><circle cx="132" cy="132" r="113.5" fill="none" stroke="var(--metal)" stroke-width="2.2" stroke-dasharray="1.5 5.63"/>${$("#corpo", deck).innerHTML}<g transform="translate(132 132) scale(1.08)"><g class="volta"></g></g>`;
  const volta = $(".volta", svg), por = nova => { volta.innerHTML = selo(cores) + (d ? ceraDe(d, al, nova) : ""); nota(d ? textosDaCera(d, al).nota : ""); };
  deck.append(svg); deck.classList.add("perto"); svg.focus({ preventScroll: true }); por();
  abrirDiario().then(x => {
    al = indice(x).disco.get(id(artista, nome)); if (al === undefined || !svg.isConnected) return; d = x; por();
    deck.insertAdjacentHTML("beforeend", `<button type="button" class="bt risca">Riscar um recado</button>`);
    const risca = $(".risca", deck); risca.onclick = () => escreverRecado(...donoDe(d, al), () => { if (svg.isConnected) { ang = NO_ALTO; por(true); } });
    risca.onkeydown = e => { if (e.key === "Escape") sair(); };
  }).catch(() => nota(SEM_DIARIO));
  const suave = x => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
  const sair = () => { vai = -1; deck.classList.add("saindo"); }, voltar = () => { if (!history.state?.janela) sair(); };
  const acaba = () => { removeEventListener("popstate", voltar); descer(); };
  const quadro = t => {
    if (!svg.isConnected) return acaba(); // a tela foi refeita com o disco de perto
    const dt = Math.min(50, t - ultimo); ultimo = t; k = Math.max(0, Math.min(1, k + vai * dt / (calmo() ? 1 : 780)));
    const e = suave(k); svg.setAttribute("viewBox", TUDO.map((x, i) => (x + (CERTO[i] - x) * e).toFixed(2)).join(" "));
    if (vai > 0 && k < 1 && !calmo()) ang = inicial + (Math.round(inicial / 360) * 360 + NO_ALTO - inicial) * e; // chega com o começo do texto no alto
    else if (vai > 0 && preso === null) { embalo *= .94; ang += embalo + (calmo() ? 0 : dt * .0062); }
    volta.setAttribute("transform", `rotate(${ang.toFixed(2)})`);
    if (k > 0 || vai > 0) return void requestAnimationFrame(quadro);
    svg.remove(); $(".risca", deck)?.remove(); deck.classList.remove("perto", "saindo"); acaba(); fim(ang);
  };
  const dedo = e => { const b = svg.getBoundingClientRect(), v = svg.viewBox.baseVal; return Math.atan2(v.y + (e.clientY - b.top) / b.height * v.height - 132, v.x + (e.clientX - b.left) / b.width * v.width - 132) * 180 / Math.PI; };
  svg.onpointerdown = e => { preso = dedo(e); desceu = e; andou = false; embalo = 0; svg.setPointerCapture(e.pointerId); };
  svg.onpointermove = e => {
    if (preso === null) return; const g = dedo(e);
    if (!andou) { if (Math.hypot(e.clientX - desceu.clientX, e.clientY - desceu.clientY) < 8) return; andou = true; preso = g; } // um toque nunca é bem parado
    const q = (g - preso + 540) % 360 - 180; ang += q; embalo = q; preso = g;
  };
  svg.onpointerup = () => { preso = null; if (!andou) sair(); }; svg.onpointercancel = () => { preso = null; };
  svg.onkeydown = e => { const q = { ArrowLeft: -2.4, ArrowRight: 2.4 }[e.key]; if (!q && !["Enter", " ", "Escape"].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); q ? embalo = q : sair(); };
  subir(); addEventListener("popstate", voltar); requestAnimationFrame(quadro);
  return { sair };
}
function escreverRecado(artista, nome, depois) {
  const cx = $("#bilhete"), k = id(artista, nome), antes = recados()[k] || "";
  $("#onde").textContent = `Fica na cera de ${nome}, só neste aparelho.${antes ? " Em branco, volta o que estava." : ""}`; $("#recado").value = antes; cx.returnValue = "";
  cx.onclose = () => { if (cx.returnValue !== "ok") return; const r = recados(), t = $("#recado").value.trim(); if (t) r[k] = t; else delete r[k]; guarda.por("recados", r); depois(); };
  abrirJanela(cx); $("#recado").select();
}
