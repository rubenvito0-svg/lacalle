/* =====================================================================
   MÚSICA DE LOS LOCALES (original, hecha con código: WebAudio)
   Cada pub, coctelería y discoteca (data/ocio.js) tiene su estilo:
     techno   Sala Neó: 4x4 a 128, bajo en contratiempo y una línea ácida
     bakalao  La Nau: 136, golpes de acordes menores y arpegio cuadrado
     latino   Sala Sabrosura: dembow a 96, 808 y marimba
     rock     pubs: power chords saturados, bajo y batería a 120
     rumba    Pub El Rogle: rasgueo de guitarra por la cadencia andaluza y palmas
     lounge   Cocteleria Blau: house suave a 112 con acordes de piano eléctrico
   Los bares de siempre tienen la radio puesta (rumba bajita y sin graves).
   Dentro suena a tope; desde la calle, cerca de la puerta de un local
   abierto, se oye el bombo ahogado a través de la pared. La gramola
   (world.ocio.song) cambia de canción: otra tonalidad y otro orden.
   También: sonidos de beber, comer, mechero, vomitar y el piano.
   ===================================================================== */
import { T } from "../config.js";
import { BUILDINGS, VENUE_BIDS } from "../data/map.js";
import { DOORS, getInterior, bidOf, STREET } from "../data/interiorgen.js";
import { venueOpen } from "../data/ocio.js";
import { hourOf } from "../sim/player.js";
import { mtof, clamp } from "./motor.js";

const BPM = { techno: 128, bakalao: 136, latino: 96, rock: 120, rumba: 104, lounge: 112, radio: 104 };
// Progresiones (raíces MIDI por compás) y si el acorde es menor
const PROG = {
  techno:  [[45, 1], [45, 1], [48, 0], [43, 0]],
  bakalao: [[45, 1], [41, 0], [43, 0], [40, 1]],
  latino:  [[45, 1], [41, 0], [48, 0], [43, 0]],
  rock:    [[40, 0], [48, 0], [50, 0], [45, 0]],
  rumba:   [[45, 1], [43, 0], [41, 0], [40, 0]],      // andaluza: Lam - Sol - Fa - Mi
  lounge:  [[50, 1], [43, 0], [48, 0], [45, 1]],      // Rem7 - Sol7 - Do7M - Lam7
  radio:   [[45, 1], [43, 0], [41, 0], [40, 0]],
};
const TRANSPOSE = [0, 3, -2, 5];

export function createLocales(m) {
  const ctx = m.ctx, noise = m.noise.white;

  /* ---------- Mezcla ---------- */
  const mix = ctx.createGain(); mix.gain.value = 1;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 18000; lp.Q.value = 0.6;
  const pan = ctx.createStereoPanner();
  const out = ctx.createGain(); out.gain.value = 0;
  mix.connect(lp); lp.connect(pan); pan.connect(out); out.connect(m.inBus);
  const drive = ctx.createWaveShaper(), curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 5) / Math.tanh(5); }
  drive.curve = curve; drive.oversample = "2x";
  const guitarOut = ctx.createGain(); guitarOut.gain.value = 0.3;
  drive.connect(guitarOut); guitarOut.connect(mix);

  /* ---------- Instrumentos ---------- */
  function kick(t, amp = 1) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.09);
    g.gain.setValueAtTime(0.9 * amp, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g); g.connect(mix); o.start(t); o.stop(t + 0.25);
  }
  function hit(t, { type = "highpass", freq = 8000, q = 0.8, gain = 0.06, decay = 0.03, p = 0 }) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), pn = ctx.createStereoPanner();
    s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    pn.pan.value = p;
    s.connect(f); f.connect(g); g.connect(pn); pn.connect(mix);
    s.start(t, m.rnd() * 1.4); s.stop(t + decay + 0.02);
  }
  const hat = (t, open = false, amp = 1) => hit(t, { freq: 8200, gain: (open ? 0.07 : 0.05) * amp, decay: open ? 0.18 : 0.03, p: 0.2 });
  const clap = (t, amp = 1) => { for (let k = 0; k < 3; k++) hit(t + k * 0.011, { type: "bandpass", freq: 1500, q: 1, gain: 0.22 * amp, decay: k === 2 ? 0.14 : 0.02 }); };
  function snare(t, amp = 1) {
    hit(t, { type: "bandpass", freq: 1900, q: 0.7, gain: 0.32 * amp, decay: 0.16 });
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.06);
    g.gain.setValueAtTime(0.25 * amp, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g); g.connect(mix); o.start(t); o.stop(t + 0.1);
  }
  // Sintetizador sencillo: osciladores → filtro con envolvente → volumen
  function synth(t, midi, len, { type = "sawtooth", amp = 0.1, cut = 2000, cutTo = null, q = 1, det = [0], attack = 0.005, dest = mix, glide = null } = {}) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = "lowpass"; f.Q.value = q; f.frequency.setValueAtTime(cut, t);
    if (cutTo) f.frequency.exponentialRampToValueAtTime(cutTo, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(amp, t + attack);
    g.gain.setValueAtTime(amp, t + Math.max(attack, len - 0.03)); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.06);
    f.connect(g); g.connect(dest);
    for (const d of det) {
      const o = ctx.createOscillator(); o.type = type; o.detune.value = d;
      if (glide) { o.frequency.setValueAtTime(mtof(glide), t); o.frequency.exponentialRampToValueAtTime(mtof(midi), t + 0.06); }
      else o.frequency.value = mtof(midi);
      o.connect(f); o.start(t); o.stop(t + len + 0.1);
    }
  }
  // cuerda pulsada (guitarra, marimba): ataque brillante que se apaga
  const pluck = (t, midi, amp = 0.08, type = "triangle", decay = 0.5) => synth(t, midi, decay, { type, amp, cut: 4500, cutTo: 500, attack: 0.002 });
  const chordNotes = (root, minor, seventh = false) => {
    const n = [root, root + (minor ? 3 : 4), root + 7];
    if (seventh) n.push(root + (minor ? 10 : 11));
    return n;
  };

  /* ---------- Estilos ---------- */
  let style = null, song = 0, step = 0, nextT = 0, timer = null;
  const STEP = () => 60 / BPM[style] / 4;
  function bar(i) {
    const P = PROG[style], k = Math.floor(i / 16) % P.length;
    const order = song % 2 ? [0, 2, 1, 3][k] : k;
    const [r, minor] = P[order];
    return { root: r + TRANSPOSE[song % TRANSPOSE.length], minor };
  }

  function schedule(i, t) {
    const s = i % 16, b = bar(i), S = STEP();
    switch (style) {
      case "techno": {
        if (s % 4 === 0) kick(t);
        if (s % 4 === 2) hat(t, true);
        else hat(t, false, 0.6);
        if (s === 4 || s === 12) clap(t, 0.7);
        if (s % 4 !== 0) synth(t, b.root - 12, S * 0.9, { amp: 0.16, cut: 300, q: 2 });
        // línea ácida
        const acid = [0, 0, 12, 0, 3, 0, 15, 10, 0, 7, 0, 12, 3, 0, 10, 12];
        if ((i >> 4) % 4 >= 2 && s % 2 === 0 || [3, 7, 11, 14].includes(s))
          synth(t, b.root + acid[s], S * 0.8, { amp: 0.055, cut: 400 + 2200 * (0.5 + 0.5 * Math.sin(i / 24)), cutTo: 300, q: 12 });
        break;
      }
      case "bakalao": {
        if (s % 4 === 0) kick(t, 1.05);
        if (s % 4 === 2) hat(t, true, 1.2);
        if (s === 4 || s === 12) clap(t, 0.5);
        if ([0, 3, 6, 10, 12].includes(s)) for (const n of chordNotes(b.root + 12, b.minor)) synth(t, n, S * 1.6, { amp: 0.035, cut: 2600, cutTo: 900, det: [-10, 10] });
        const arp = chordNotes(b.root + 24, b.minor);
        synth(t, arp[s % 3] + (s % 6 >= 3 ? 12 : 0), S * 0.7, { type: "square", amp: 0.025, cut: 3200, q: 2 });
        if (s % 2 === 1) synth(t, b.root - 12, S * 0.8, { amp: 0.14, cut: 350, q: 3 });
        break;
      }
      case "latino": {   // dembow
        if (s % 4 === 0) kick(t, 0.95);
        if ([3, 6, 11, 14].includes(s)) snare(t, 0.8);
        if (s % 2 === 0) hat(t, false, 0.7);
        if ([0, 3, 8, 11].includes(s)) synth(t, b.root - 12, S * (s % 8 === 0 ? 2.6 : 2), { type: "sine", amp: 0.3, cut: 900, glide: s === 3 || s === 11 ? b.root - 5 : null });
        const mel = [12, null, 15, null, 19, 15, null, 12, 14, null, 15, null, 12, null, 10, null];
        if (mel[s] != null) pluck(t, b.root + 12 + mel[s] - (b.minor ? 0 : 1), 0.07, "sine", 0.35);
        break;
      }
      case "rock": {
        if (s === 0 || s === 8 || s === 10) kick(t);
        if (s === 4 || s === 12) snare(t);
        if (s % 2 === 0) hat(t, s === 14, 0.8);
        if (s % 2 === 0) {   // power chord en corcheas (con algún silencio)
          const mute = s === 6 || s === 14;
          for (const n of [b.root + 12, b.root + 19, b.root + 24]) synth(t, n, S * (mute ? 0.6 : 1.8), { amp: mute ? 0.05 : 0.09, cut: mute ? 900 : 3500, dest: drive, det: [-6, 6] });
          synth(t, b.root, S * 1.8, { type: "triangle", amp: 0.2, cut: 600 });
        }
        break;
      }
      case "rumba":
      case "radio": {
        const radio = style === "radio";
        // rasgueo: abajo, arriba, golpe apagado...
        const strum = { 0: 1, 3: 0.6, 4: -1, 6: 0.8, 8: 1, 10: 0.6, 11: 0.6, 12: -1, 14: 0.8 };
        if (strum[s] != null) {
          const notes = chordNotes(b.root + 12, b.minor);
          if (b.root % 12 === 4 && !b.minor) notes.push(b.root + 12 + 13);   // el Mi andaluz, con su novena menor
          const dir = s % 4 === 3 ? -1 : 1;
          notes.forEach((n, k) => pluck(t + (dir > 0 ? k : notes.length - k) * 0.012, n, strum[s] < 0 ? 0.03 : 0.06 * strum[s], "sawtooth", strum[s] < 0 ? 0.05 : 0.4));
        }
        if (!radio) {
          if (s === 4 || s === 12) clap(t, 0.9);
          else if (s % 2 === 0 && m.rnd() < 0.5) clap(t, 0.3);
          if ([0, 6, 8, 14].includes(s)) synth(t, b.root - 12 + (s >= 8 ? 7 : 0), S * 2, { type: "triangle", amp: 0.22, cut: 700 });
          if (s === 0 || s === 8) kick(t, 0.5);
        }
        break;
      }
      case "lounge": {
        if (s % 4 === 0) kick(t, 0.6);
        hat(t, s % 4 === 2, s % 2 ? 0.4 : 0.7);
        if (s === 4 || s === 12) clap(t, 0.25);
        if (s === 0 || s === 7) for (const n of chordNotes(b.root + 12, b.minor, true))
          synth(t, n, S * 5, { type: "sine", amp: 0.045, cut: 2500, attack: 0.01, det: [0, 7] });
        if ([0, 6, 10].includes(s)) synth(t, b.root - 12 + (s === 10 ? 7 : 0), S * 3, { type: "triangle", amp: 0.2, cut: 600 });
        break;
      }
    }
  }
  function pump() {
    if (!style) return;
    while (nextT < ctx.currentTime + 0.15) { schedule(step, nextT); nextT += STEP(); step++; }
  }
  function setStyle(st, sg) {
    if (st === style && sg === song) return;
    const restart = st !== style;
    style = st; song = sg;
    if (!st) { clearInterval(timer); timer = null; return; }
    if (restart) { step = 0; nextT = ctx.currentTime + 0.08; }
    if (!timer) timer = setInterval(pump, 25);
  }

  /* ---------- Dónde estás ---------- */
  const venueDoors = VENUE_BIDS.map(bid => ({ bid, ...DOORS[bid] }));
  const set = (param, v, tc = 0.25) => param.setTargetAtTime(v, ctx.currentTime, tc);

  function update(world, me) {
    const h = hourOf(world), area = me.area || STREET;
    let st = null, gain = 0, cut = 18000, pn = 0, sg = 0;
    if (area !== STREET) {
      const I = getInterior(bidOf(area));
      if (I && I.venue && venueOpen(I.kind, h)) { st = I.venue.music; gain = I.kind === "disco" ? 0.7 : 0.5; sg = (world.ocio && world.ocio.song[I.bid]) || 0; }
      else if (I && I.kind === "bar") { st = "radio"; gain = 0.2; cut = 2800; sg = I.bid % 4; }   // la radio del bar
    } else {
      // desde la calle: el local abierto más cercano, ahogado
      let best = null, bd = 16;
      for (const d of venueDoors) {
        const dd = Math.hypot(d.x - me.x, d.y - me.y) / T;
        if (dd < bd && venueOpen(BUILDINGS[d.bid].kind, h)) { bd = dd; best = d; }
      }
      if (best) {
        st = BUILDINGS[best.bid].venue.music;
        sg = (world.ocio && world.ocio.song[best.bid]) || 0;
        gain = (BUILDINGS[best.bid].kind === "disco" ? 0.65 : 0.4) / (1 + (bd / 3) ** 2);
        cut = 260 + 500 / (1 + bd / 2);
        pn = clamp((best.x - me.x) / T / 10, -1, 1) * 0.7;
      }
    }
    setStyle(gain > 0.004 ? st : null, sg);
    set(out.gain, st ? gain : 0, 0.3);
    set(lp.frequency, cut, 0.2);
    set(pan.pan, pn, 0.2);
  }

  return { update, setStyle };
}

/* ---------- Efectos de consumir (los pide sim/consumo.js con { type: "sound" }) ---------- */
export function beber(m, p) {
  const out = m.voice(p, { life: 1.2, gain: 0.6, ref: 3, range: 20 });
  if (!out) return;
  const t = m.now + 0.05;
  for (let k = 0; k < 3; k++) {
    const tt = t + 0.15 + k * 0.22;
    m.tone(out, tt, { freq: 380 + k * 40, to: 180, glide: 0.08, gain: 0.25, attack: 0.005, decay: 0.09 });
    m.burst(out, tt, { type: "lowpass", freq: 600, gain: 0.12, decay: 0.08 });
  }
  m.burst(out, t + 0.85, { freq: 3000, q: 3, gain: 0.08, decay: 0.05 });   // el vaso en la barra
}
export function comer(m, p) {
  const out = m.voice(p, { life: 1.2, gain: 0.5, ref: 3, range: 15 });
  if (!out) return;
  for (let k = 0; k < 5; k++) m.burst(out, m.now + 0.1 + k * 0.16 + m.rnd() * 0.04, { freq: 1800 + m.rnd() * 1500, q: 0.8, gain: 0.18, decay: 0.05 });
}
export function mechero(m, p) {
  const out = m.voice(p, { life: 1.4, gain: 0.55, ref: 3, range: 15 });
  if (!out) return;
  const t = m.now + 0.03;
  m.burst(out, t, { type: "highpass", freq: 3000, gain: 0.3, decay: 0.02 });
  m.burst(out, t + 0.05, { freq: 5000, q: 1, gain: 0.12, decay: 0.04 });
  m.burst(out, t + 0.1, { type: "bandpass", freq: 900, q: 0.5, gain: 0.06, attack: 0.05, decay: 0.7 });   // la llama
}
export function vomito(m, p) {
  const out = m.voice(p, { life: 2, gain: 0.55, ref: 4, range: 25 });
  if (!out) return;
  const t = m.now + 0.03;
  m.tone(out, t, { type: "sawtooth", freq: 140, to: 70, glide: 0.6, gain: 0.18, attack: 0.05, decay: 0.7 });
  m.burst(out, t + 0.2, { type: "lowpass", freq: 900, gain: 0.25, attack: 0.05, decay: 0.6 });
}
export function piano(m, p, mal = false) {
  const out = m.voice(p, { life: 4, gain: 0.5, ref: 5, range: 30 });
  if (!out) return;
  const notes = mal ? [60, 61, 66, 59, 62, 61] : [60, 64, 67, 72, 67, 64, 65, 69, 72, 77];
  notes.forEach((n, k) => {
    const t = m.now + 0.05 + k * (mal ? 0.13 : 0.24);
    m.tone(out, t, { type: "triangle", freq: mtof(n), gain: 0.16, attack: 0.004, decay: 0.9 });
    m.tone(out, t, { type: "sine", freq: mtof(n) * 2, gain: 0.05, attack: 0.004, decay: 0.5 });
  });
}
