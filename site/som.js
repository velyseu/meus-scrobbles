"use strict";
/* Os sons do app. Todos são feitos aqui, na hora: nenhum arquivo é baixado. A contracapa liga e desliga. */

/** As peças de som num contexto. Separado do resto para dar para medir cada som sem alto-falante. */
function oficina(c) {
  const saida = c.createGain(); saida.connect(c.destination);
  const branco = c.createBuffer(1, 2 * c.sampleRate, c.sampleRate); { const x = branco.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
  /** Um corpo que soa e morre: a altura cai de f0 a f1. */
  const batida = (t, f0, f1, dur, vol, tipo = "sine") => {
    const o = c.createOscillator(), g = c.createGain(); o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .0015); g.gain.exponentialRampToValueAtTime(.0001, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .004);
    o.connect(g).connect(saida); o.start(t); o.stop(t + dur + .01);
  };
  /** Ar, papel ou plástico: ruído filtrado que sobe e desce. */
  const sopro = (t, { tipo = "bandpass", f0, f1 = f0, q = .8, sobe = .001, dur, vol }) => {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = branco; s.loop = true;
    f.type = tipo; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + sobe); g.gain.exponentialRampToValueAtTime(.0001, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .004);
    s.connect(f).connect(g).connect(saida); s.start(t, Math.random()); s.stop(t + dur + .01);
  };
  /** Três voltas de vinil a 18 rpm, que emendam. O estalo mais forte volta sempre no mesmo ponto da volta, como risco de verdade. */
  let fita = null;
  const vinil = () => {
    if (fita) return fita;
    const R = 22050, volta = 73500, n = 3 * volta, r = new Float32Array(n).map(() => Math.random() * 2 - 1); fita = c.createBuffer(1, n, R); const x = fita.getChannelData(0);
    let a = 0, b = 0; for (let i = 0; i < 2 * n; i++) { const e = r[i % n]; a += .02 * (e - a); b += .35 * (e - b); if (i >= n) x[i - n] = a * .14 + (e - b) * .015; } // duas passadas: o fim encosta no começo
    const estalo = (onde, vol, dur) => { const s = Math.random() < .5 ? -1 : 1; for (let k = 0; k < dur * 6; k++) x[(onde + k) % n] += s * vol * Math.exp(-k / dur) * Math.cos(k * .9); };
    for (let k = 0; k < 95; k++) estalo(Math.floor(Math.random() * n), .02 + .11 * Math.random() ** 4, 3 + Math.random() * 7);
    for (let v = 0; v < 3; v++) { estalo(v * volta + 21000, .17, 9); estalo(v * volta + 22900, .07, 6); }
    return fita;
  };
  const rodar = (buffer, ...filtros) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buffer; s.loop = true; g.gain.value = 0; let p = s; for (const [tipo, f, q] of filtros) { const b = c.createBiquadFilter(); b.type = tipo; b.frequency.value = f; b.Q.value = q; p = p.connect(b); } p.connect(g).connect(saida); s.start(); return { ganho: g.gain, para(t) { s.stop(t); } }; };
  /** Sons que duram enquanto algo dura. Cada um recebe a força, de 0 a 1, e sabe se calar. */
  const LACOS = {
    vinil() { const s = rodar(vinil(), ["lowpass", 7000, .5]); return { poe(k, t) { s.ganho.setTargetAtTime(k * .9, t, .12); }, para: s.para }; },
    radio() {
      const s = rodar(branco, ["highpass", 380, .5], ["lowpass", 3400, .6]), o = c.createOscillator(), g = c.createGain(); g.gain.value = 0; o.frequency.value = 300; o.connect(g).connect(saida); o.start();
      return { poe(k, t) { s.ganho.setTargetAtTime(k * .13, t, .03); g.gain.setTargetAtTime(.05 * 4 * k * (1 - k), t, .03); o.frequency.setTargetAtTime(160 + 1500 * k, t, .03); }, para(t) { s.para(t); o.stop(t); } }; // o assobio desce até sumir quando a estação chega
    },
  };
  const varia = f => f * (1 + (Math.random() - .5) * .08);
  let motor = null; // o último giro do CD
  const SONS = {
    pousa(t) { batida(t, 170, 75, .1, .34); batida(t, 480, 210, .045, .2); sopro(t, { tipo: "lowpass", f0: 1500, dur: .06, vol: .3 }); sopro(t + .055, { f0: 2600, dur: .012, vol: .16 }); },
    levanta(t) { sopro(t, { f0: 2200, dur: .014, vol: .24 }); batida(t, 330, 160, .05, .16); },
    dente(t, forte) { const f = varia(forte ? 1150 : 1850); batida(t, f, f * .7, forte ? .03 : .016, forte ? .2 : .1, "triangle"); sopro(t, { f0: forte ? 2300 : 3400, q: 1.4, dur: .01, vol: forte ? .3 : .17 }); },
    sai(t) { sopro(t, { f0: 650, f1: 2500, q: .7, sobe: .2, dur: .56, vol: .2 }); sopro(t + .04, { f0: 3800, f1: 5200, q: 1.2, sobe: .15, dur: .42, vol: .06 }); batida(t + .5, 210, 120, .06, .15); },
    guarda(t) { sopro(t, { f0: 2300, f1: 600, q: .7, sobe: .05, dur: .3, vol: .18 }); batida(t + .24, 180, 95, .07, .2); },
    /** Um motor macio, que acelera e assenta, e o ar que o disco move. Trocar depressa não empilha: o giro novo cala o anterior. */
    cd(t) {
      const tudo = c.createGain(), g = c.createGain(), ar = c.createGain(), f = c.createBiquadFilter(), h = c.createBiquadFilter(), s = c.createBufferSource(); tudo.connect(saida);
      motor?.gain.setTargetAtTime(0, t, .03); motor = tudo;
      f.type = "lowpass"; f.frequency.value = 520; f.connect(g).connect(tudo); h.type = "bandpass"; h.Q.value = .5; s.buffer = branco; s.loop = true; s.connect(h).connect(ar).connect(tudo);
      for (const [m, v] of [[1, 1], [2, .35]]) { const o = c.createOscillator(), k = c.createGain(); k.gain.value = v; o.frequency.setValueAtTime(95 * m, t); o.frequency.exponentialRampToValueAtTime(215 * m, t + .38); o.frequency.exponentialRampToValueAtTime(120 * m, t + .85); o.connect(k).connect(f); o.start(t); o.stop(t + .95); }
      h.frequency.setValueAtTime(380, t); h.frequency.exponentialRampToValueAtTime(820, t + .38); h.frequency.exponentialRampToValueAtTime(420, t + .85); s.start(t, Math.random()); s.stop(t + .95);
      for (const [x, v] of [[g, .05], [ar, .07]]) { x.gain.setValueAtTime(0, t); x.gain.linearRampToValueAtTime(v, t + .22); x.gain.setTargetAtTime(0, t + .42, .13); }
    },
    sulco(t, k = .5) { sopro(t, { f0: 500 + 2300 * k, q: .9, sobe: .008, dur: .1, vol: .05 + .36 * k }); if (k > .45) batida(t, 240, 150, .04, .16 * k); },
    botao(t) { sopro(t, { f0: 2500, q: 1.1, dur: .009, vol: .3 }); batida(t, 340, 190, .028, .22); sopro(t + .075, { f0: 3300, q: 1.1, dur: .007, vol: .13 }); },
  };
  return { saida, SONS, LACOS };
}

/** O que as telas chamam. Desligado, ou antes do primeiro toque na tela, nada disso soa. */
const som = (() => {
  const VOLUME = .8, vivos = {}, quer = {}; // os sons que duram: os que estão soando e a força que cada um deveria ter agora
  let c = null, of = null, ligado = guarda.ler("som", true) !== false, ultimo = 0, noDisco = false;
  const pronto = () => ligado && c?.state === "running";
  function laco(nome, k) {
    quer[nome] = k; if (!pronto()) return;
    if (k > 0) (vivos[nome] ||= of.LACOS[nome]()).poe(k, c.currentTime); else calar(nome);
  }
  const calar = nome => { const v = vivos[nome]; if (!v) return; v.poe(0, c.currentTime); v.para(c.currentTime + .7); delete vivos[nome]; };
  const retomar = () => { for (const k in quer) laco(k, quer[k]); };
  /** O navegador só deixa tocar depois de um toque, e por isso o som nasce aqui. */
  const acordar = () => {
    if (!ligado || document.hidden) return;
    if (!c) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch { /* sem isso, segue */ } // no iPhone, não corta a música que já toca e respeita o modo silencioso
      c = new A({ latencyHint: "interactive" }); of = oficina(c); of.saida.gain.value = VOLUME; c.onstatechange = () => { if (pronto()) retomar(); };
    }
    if (c.state !== "running") c.resume().catch(() => {});
  };
  for (const t of ["pointerdown", "pointerup", "click", "keydown"]) addEventListener(t, acordar, true);
  document.addEventListener("visibilitychange", () => { if (c) document.hidden ? c.suspend().catch(() => {}) : acordar(); });
  /** Um som curto. `x` é o que ele precisa saber, e `espera`, em quantos segundos ele começa. */
  const toca = (nome, x, espera = 0) => {
    const vai = () => of.SONS[nome](c.currentTime + espera, x); if (pronto()) return vai(); if (!ligado || !c) return;
    const t = performance.now(); c.resume().then(() => { if (pronto() && performance.now() - t < 250) vai(); }).catch(() => {}); // o toque que acorda o som também soa
  };
  return {
    toca,
    get ligado() { return ligado; }, get saida() { return of?.saida; },
    ligar(v) { if (!v) toca("botao"); ligado = v; guarda.por("som", v); if (v) { acordar(); toca("botao"); retomar(); } else for (const k in vivos) calar(k); },
    /** A tela vai mudar: o que dura para. */
    parar() { noDisco = false; for (const k in quer) laco(k, 0); },
    /** A agulha no disco. `mexeu` diz se ela pousou agora ou se já estava lá quando a tela abriu. */
    disco(sim, mexeu) {
      if (sim === noDisco) return; noDisco = sim; if (!mexeu) return laco("vinil", sim ? 1 : 0);
      toca(sim ? "pousa" : "levanta", 0, sim ? .36 : 0); if (sim) setTimeout(() => { if (noDisco) laco("vinil", 1); }, 380); else laco("vinil", 0); // o braço leva esse tempo para chegar
    },
    /** Um dente do dial. Girando depressa, eles não se amontoam. */
    dente(forte) { const t = performance.now(); if (t - ultimo < 26) return; ultimo = t; toca("dente", forte); },
    radio(chiado) { laco("radio", chiado); },
  };
})();
