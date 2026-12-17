/* =====================================================================
   EFECTOS SUELTOS (todo sintetizado, sin grabaciones)
   Cada función recibe el motor (m), un punto del mundo {x, y} (o null para
   un sonido sin sitio) y opciones, y lo hace sonar YA. Si está demasiado
   lejos no hace nada. Lo usan el ambiente, los pasos y las peleas.
   ===================================================================== */
import { mtof, clamp } from "./motor.js";

const r = (m, a, b) => a + m.rnd() * (b - a);

/* ---------- Pasos del jugador ---------- */
// superficie: baldosa | asfalto | tierra | hierba | madera | suelo (interior)
export function paso(m, superficie, lado, fuerza = 1) {
  const out = m.voice(null, { life: 0.4, gain: 0.5 * fuerza, pan: lado * 0.06, bus: "in", wet: 0.05 });
  if (!out) return;
  const t = m.now + 0.005, k = r(m, 0.85, 1.15);
  const golpe = (f, g, d) => m.tone(out, t, { freq: f * k, to: f * 0.6 * k, glide: d, gain: g, attack: 0.002, decay: d });
  switch (superficie) {
    case "asfalto":
      golpe(85, 0.35, 0.07);
      m.burst(out, t, { freq: 1500 * k, q: 0.7, gain: 0.16, decay: 0.05 });
      m.burst(out, t + 0.03, { type: "highpass", freq: 3500, gain: 0.05, decay: 0.05 });   // gravilla
      break;
    case "tierra":
      golpe(70, 0.25, 0.08);
      for (let i = 0; i < 6; i++) m.burst(out, t + i * r(m, 0.008, 0.016), { type: "highpass", freq: r(m, 2000, 4500), gain: r(m, 0.05, 0.12), decay: 0.02 });
      m.burst(out, t, { freq: 700, q: 0.6, gain: 0.12, decay: 0.09 });
      break;
    case "hierba":
      golpe(65, 0.18, 0.07);
      m.burst(out, t, { freq: 3800 * k, q: 0.4, gain: 0.1, attack: 0.025, decay: 0.12 });
      break;
    case "madera":
      golpe(150, 0.35, 0.09);
      m.burst(out, t, { freq: 900 * k, q: 2, gain: 0.14, decay: 0.06 });
      break;
    case "suelo":
      golpe(110, 0.25, 0.06);
      m.burst(out, t, { freq: 2600 * k, q: 1.4, gain: 0.2, decay: 0.03 });
      break;
    default:   // baldosa de acera: taconazo seco y un poco de roce
      golpe(100, 0.28, 0.05);
      m.burst(out, t, { freq: 2800 * k, q: 1.3, gain: 0.24, decay: 0.03 });
      m.burst(out, t + 0.04, { freq: 4500, q: 0.6, gain: 0.04, attack: 0.01, decay: 0.06 });
  }
}

/* ---------- Voz (sin palabras: vocales con su tono) ---------- */
// Formantes aproximados de las vocales del castellano
const VOCAL = { a: [800, 1250, 2600], e: [450, 1900, 2600], i: [300, 2300, 3000], o: [500, 900, 2500], u: [350, 750, 2400] };

// silabas: [[vocal, duración, tono relativo], ...]. f0: tono de la voz.
// grito: más fuerte y rasgado. pos: sitio del mundo.
export function voz(m, pos, silabas, { f0 = 160, gain = 0.5, grito = false, ref = 5, range = 40, bus } = {}) {
  const total = silabas.reduce((s, x) => s + x[1], 0);
  const out = m.voice(pos, { life: total + 0.6, gain, ref, range, bus });
  if (!out) return;
  const ctx = m.ctx, t0 = m.now + 0.02;
  const src = ctx.createOscillator(); src.type = "sawtooth";
  const vib = ctx.createOscillator(), vibG = ctx.createGain();
  vib.frequency.value = r(m, 5, 6.5); vibG.gain.value = f0 * 0.015;
  vib.connect(vibG); vibG.connect(src.frequency);
  const env = ctx.createGain(); env.gain.value = 0;
  let pre = src;
  if (grito) {                       // un poco de saturación: voz desgañitada
    const sh = ctx.createWaveShaper(), c = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; c[i] = Math.tanh(x * 2.5); }
    sh.curve = c; src.connect(sh); pre = sh;
  }
  const bands = [0, 1, 2].map(i => {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = "bandpass"; f.Q.value = [7, 9, 11][i]; g.gain.value = [1, 0.6, 0.3][i];
    pre.connect(f); f.connect(g); g.connect(env);
    return f;
  });
  env.connect(out);
  let t = t0;
  for (const [v, d, p] of silabas) {
    const F = VOCAL[v] || VOCAL.a;
    bands.forEach((b, i) => b.frequency.setTargetAtTime(F[i] * (grito ? 1.08 : 1), t, 0.02));
    src.frequency.setTargetAtTime(f0 * p, t, 0.03);
    env.gain.setTargetAtTime(grito ? 1.6 : 1, t, 0.015);
    env.gain.setTargetAtTime(0, t + d * 0.8, 0.03);
    m.burst(out, t, { freq: r(m, 2500, 5000), q: 1, gain: grito ? 0.15 : 0.08, decay: 0.03 });   // consonante
    t += d;
  }
  src.start(t0); vib.start(t0); src.stop(t + 0.3); vib.stop(t + 0.3);
}

// Frases típicas (por la melodía, no por las palabras)
const sil = (vs, d, ps) => vs.split("").map((v, i) => [v, d[i] ?? d[d.length - 1], ps[i] ?? ps[ps.length - 1]]);
export const pregon = (m, pos) => voz(m, pos, m.rnd() < 0.5
  ? sil("oea", [0.16, 0.18, 0.7], [1, 1.25, 1.1])                  // "¡o-fer-taaa!"
  : sil("aaoaa", [0.14, 0.14, 0.16, 0.14, 0.6], [1, 1.1, 1.3, 1.2, 1]), // "¡a-cha-pre-ci-oo!"
  { f0: r(m, 150, 230), gain: 0.8, grito: true, ref: 6, range: 45 });
export const insulto = (m, pos, f0) => voz(m, pos, sil(["eaa", "ioa", "aeo"][Math.floor(m.rnd() * 3)], [0.11, 0.12, 0.3], [1.2, 1.4, 1.1]),
  { f0: f0 || r(m, 130, 210), gain: 0.7, grito: true, ref: 5, range: 35 });
export const saludo = (m, pos, f0) => voz(m, pos, sil(m.rnd() < 0.5 ? "eu" : "oa", [0.12, 0.25], [1.1, 1.25]),
  { f0: f0 || r(m, 130, 240), gain: 0.7, ref: 4, range: 25 });
export const grito = (m, pos, f0) => voz(m, pos, sil("aa", [0.15, 0.55], [1.4, 1.6]),
  { f0: f0 || r(m, 180, 280), gain: 0.75, grito: true, ref: 7, range: 50 });
export function risa(m, pos) {
  const n = 3 + Math.floor(m.rnd() * 4), f0 = r(m, 140, 260);
  voz(m, pos, Array.from({ length: n }, (_, i) => ["a", 0.13, 1.3 - i * 0.06]), { f0, gain: 0.6, ref: 4, range: 30 });
}

/* ---------- Peleas ---------- */
export function golpe(m, pos, fuerte = 1) {
  const out = m.voice(pos, { life: 0.4, gain: 0.8 * fuerte, ref: 5, range: 35 });
  if (!out) return;
  const t = m.now;
  m.tone(out, t, { freq: r(m, 100, 140), to: 45, glide: 0.1, gain: 0.8, attack: 0.001, decay: 0.12 });
  m.burst(out, t, { type: "lowpass", freq: 1300, gain: 0.6, attack: 0.001, decay: 0.07 });
  m.burst(out, t, { freq: 2600, q: 1.5, gain: 0.35, attack: 0.001, decay: 0.025 });    // chasquido
}
export function aire(m, pos) {   // puñetazo al aire
  const out = m.voice(pos, { life: 0.4, gain: 0.35, ref: 4, range: 20 });
  if (!out) return;
  const b = m.burst(out, m.now, { freq: 500, q: 2, gain: 0.5, attack: 0.05, decay: 0.12 });
  b.filter.frequency.exponentialRampToValueAtTime(2200, m.now + 0.15);
}
export function caida(m, pos) {
  const out = m.voice(pos, { life: 0.8, gain: 0.8, ref: 5, range: 35 });
  if (!out) return;
  const t = m.now;
  m.tone(out, t, { freq: 75, to: 38, glide: 0.2, gain: 0.9, attack: 0.002, decay: 0.25 });
  m.burst(out, t, { type: "lowpass", freq: 500, gain: 0.5, decay: 0.3 });
  m.tone(out, t + 0.16, { freq: 60, to: 40, glide: 0.1, gain: 0.35, attack: 0.002, decay: 0.12 });   // rebote
}

/* ---------- Animales ---------- */
export function ladrido(m, pos, grande = m.rnd() < 0.5, veces = 1 + Math.floor(m.rnd() * 3)) {
  const out = m.voice(pos, { life: veces * 0.45 + 0.5, gain: grande ? 1.6 : 0.6, ref: 4, range: 60 });
  if (!out) return;
  const f = grande ? r(m, 170, 230) : r(m, 420, 560);
  for (let i = 0; i < veces; i++) {
    const t = m.now + i * r(m, 0.26, 0.42);
    const ctx = m.ctx, o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(f * 1.35, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
    o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.16);
    bp.type = "bandpass"; bp.frequency.value = grande ? 650 : 1500; bp.Q.value = grande ? 1 : 1.6;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1.8, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    o.connect(bp); bp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.2);
    m.burst(out, t, { freq: grande ? 1200 : 2200, q: 1, gain: 0.25, decay: 0.08 });
  }
}

export function paloma(m, pos) {
  // "ruu-cu-cuuu": tono grave con temblor
  const out = m.voice(pos, { life: 1.6, gain: 0.8, ref: 3, range: 22 });
  if (!out) return;
  const ctx = m.ctx, base = r(m, 330, 420);
  let t = m.now;
  for (const [d, p] of [[0.22, 1], [0.12, 1.08], [0.5, 0.94]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), am = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(base * p * 1.04, t); o.frequency.linearRampToValueAtTime(base * p * 0.96, t + d);
    lfo.frequency.value = 28; lg.gain.value = 0.5; am.gain.value = 0.5;
    lfo.connect(lg); lg.connect(am.gain);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35, t + 0.04);
    g.gain.setValueAtTime(0.35, t + d - 0.06); g.gain.linearRampToValueAtTime(0.0001, t + d);
    o.connect(am); am.connect(g); g.connect(out);
    o.start(t); lfo.start(t); o.stop(t + d + 0.05); lfo.stop(t + d + 0.05);
    t += d + 0.04;
  }
}
export function aleteo(m, pos) {
  const out = m.voice(pos, { life: 1.2, gain: 1.5, ref: 3, range: 25 });
  if (!out) return;
  const n = 7 + Math.floor(m.rnd() * 6);
  for (let i = 0; i < n; i++) m.burst(out, m.now + i * 0.075, { freq: r(m, 700, 1300), q: 0.8, gain: 0.35 * (1 - i / n), attack: 0.01, decay: 0.045 });
}
export function pajaro(m, pos) {
  const out = m.voice(pos, { life: 1.2, gain: 0.9, ref: 3, range: 25 });
  if (!out) return;
  const n = 2 + Math.floor(m.rnd() * 5), f = r(m, 3200, 4800);
  for (let i = 0; i < n; i++) {
    const t = m.now + i * r(m, 0.08, 0.14), up = m.rnd() < 0.5;
    m.tone(out, t, { freq: up ? f * 0.8 : f * 1.15, to: up ? f * 1.15 : f * 0.8, glide: 0.05, gain: 0.25, attack: 0.005, decay: 0.05 });
  }
}
export function gaviota(m, pos) {
  const out = m.voice(pos, { life: 2, gain: 1.4, ref: 4, range: 60 });
  if (!out) return;
  const n = 2 + Math.floor(m.rnd() * 3), f = r(m, 1100, 1500);
  for (let i = 0; i < n; i++) {
    const t = m.now + i * 0.32, k = 1 - i * 0.06;
    const o = m.tone(out, t, { type: "sawtooth", freq: f * k * 1.25, to: f * k * 0.75, glide: 0.25, gain: 0.8, attack: 0.03, decay: 0.24 });
    const bp = m.ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2000; bp.Q.value = 1.5;
    o.gain.disconnect(); o.gain.connect(bp); bp.connect(out);
  }
}

/* ---------- Tráfico ---------- */
export function bocina(m, pos, tipo = "coche") {
  const out = m.voice(pos, { life: 1.5, gain: tipo === "bus" ? 1.3 : 1, ref: 6, range: 60 });
  if (!out) return;
  const fs = tipo === "bus" ? [290, 350] : tipo === "moto" ? [620] : [415, 520];
  const lp = m.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200; lp.connect(out);
  const toques = m.rnd() < 0.35 ? [[0, 0.12], [0.18, 0.4]] : [[0, r(m, 0.25, 0.7)]];
  for (const [t0, d] of toques) for (const f of fs) {
    const t = m.now + t0, o = m.ctx.createOscillator(), g = m.ctx.createGain();
    o.type = "square"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.01);
    g.gain.setValueAtTime(0.5, t + d); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.03);
    o.connect(g); g.connect(lp); o.start(t); o.stop(t + d + 0.05);
  }
}

// Una moto (o un ciclomotor petardeando) que pasa por una calle cercana: el sonido cruza
// de un lado a otro y baja de tono al alejarse (efecto Doppler).
export function moto(m, cerca = 0.6) {
  const dur = r(m, 2.8, 4.2), lado = m.rnd() < 0.5 ? -1 : 1, scooter = m.rnd() < 0.6;
  const out = m.voice(null, { life: dur + 0.5, gain: cerca, wet: 0.35 });
  if (!out) return;
  const ctx = m.ctx, t = m.now, mid = t + dur * r(m, 0.4, 0.6);
  const f = scooter ? r(m, 95, 130) : r(m, 55, 75);
  const p = ctx.createStereoPanner(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.Q.value = 3;
  lp.frequency.setValueAtTime(600, t); lp.frequency.linearRampToValueAtTime(scooter ? 2600 : 1600, mid); lp.frequency.linearRampToValueAtTime(500, t + dur);
  p.pan.setValueAtTime(-0.9 * lado, t); p.pan.linearRampToValueAtTime(0.9 * lado, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, mid);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  lp.connect(g); g.connect(p); p.connect(out);
  for (const [mul, type, amp] of [[1, "sawtooth", 0.6], [2.01, "square", 0.2]]) {
    const o = ctx.createOscillator(), og = ctx.createGain(), wob = ctx.createOscillator(), wg = ctx.createGain();
    o.type = type; og.gain.value = amp;
    o.frequency.setValueAtTime(f * mul * 1.07, t);
    o.frequency.setValueAtTime(f * mul * 1.07, mid - 0.25);
    o.frequency.linearRampToValueAtTime(f * mul * 0.92, mid + 0.25);
    wob.frequency.value = r(m, 6, 11); wg.gain.value = f * mul * 0.02;   // acelerones
    wob.connect(wg); wg.connect(o.frequency);
    o.connect(og); og.connect(lp); o.start(t); wob.start(t); o.stop(t + dur + 0.1); wob.stop(t + dur + 0.1);
  }
  if (scooter && m.rnd() < 0.3) for (let i = 0; i < 3; i++)   // petardeo del tubo
    m.burst(lp, mid + 0.3 + i * r(m, 0.08, 0.2), { type: "lowpass", freq: 900, gain: 0.8, decay: 0.05 });
}

export function sirena(m, pos) {
  // "ni-no ni-no" de ambulancia, lejos
  const out = m.voice(pos, { life: 5, gain: 0.25, ref: 8, range: 120 });
  if (!out) return;
  const o = m.ctx.createOscillator(), g = m.ctx.createGain(), t = m.now;
  o.type = "triangle";
  for (let i = 0; i < 8; i++) o.frequency.setValueAtTime(i % 2 ? 660 : 880, t + i * 0.5);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 1.5); g.gain.linearRampToValueAtTime(0.0001, t + 4);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + 4.1);
}
export function aviso(m, pos) {   // la Local da un toque de sirena ("¡Alto! ¡Policía!")
  const out = m.voice(pos, { life: 1.2, gain: 0.35, ref: 6, range: 50 });
  if (!out) return;
  const o = m.ctx.createOscillator(), g = m.ctx.createGain(), t = m.now;
  o.type = "sawtooth";
  o.frequency.setValueAtTime(600, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.3); o.frequency.exponentialRampToValueAtTime(700, t + 0.7);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.15, t + 0.05); g.gain.linearRampToValueAtTime(0.0001, t + 0.75);
  const lp = m.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2500;
  o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.8);
}
export function barco(m, pos) {
  const out = m.voice(pos, { life: 4, gain: 0.5, ref: 20, range: 160, wet: 0.6 });
  if (!out) return;
  const t = m.now, lp = m.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 320; lp.connect(out);
  for (const f of [69, 69.6, 138.5]) m.tone(lp, t, { type: "sawtooth", freq: f, gain: f > 100 ? 0.1 : 0.25, attack: 0.3, decay: 2.8 });
}

/* ---------- Ciudad ---------- */
// Campana: parciales inarmónicos que se apagan a ritmos distintos (se oye de lejos)
export function campana(m, pos, midi = 57, fuerza = 1) {
  const out = m.voice(pos, { life: 5, gain: 0.9 * fuerza, ref: 14, range: 110, wet: 0.5 });
  if (!out) return;
  const f = mtof(midi), t = m.now;
  for (const [mul, a, d] of [[0.5, 0.35, 4], [1, 0.5, 3.2], [1.19, 0.25, 2.2], [1.5, 0.2, 1.8], [2, 0.18, 1.5], [2.52, 0.1, 1.0], [3.01, 0.06, 0.7]])
    m.tone(out, t, { freq: f * mul, gain: a * 0.75, attack: 0.002, decay: d });
  m.burst(out, t, { freq: 3000, q: 1, gain: 0.1, decay: 0.02 });   // badajo
}

export function petardo(m, pos, traca = false) {
  const out = m.voice(pos, { life: traca ? 5 : 2, gain: 1.4, ref: 14, range: 90, wet: 0.55 });
  if (!out) return;
  const bang = (t, g) => {
    m.burst(out, t, { type: "lowpass", freq: 3500, gain: g, attack: 0.0008, decay: 0.18 });
    m.burst(out, t, { type: "highpass", freq: 2500, gain: g * 0.6, attack: 0.0005, decay: 0.02 });
    m.tone(out, t, { freq: 140, to: 40, glide: 0.12, gain: g * 0.8, attack: 0.001, decay: 0.2 });
  };
  if (!traca) { bang(m.now, 1); return; }
  // traca: una ristra que se acelera y acaba en un trueno
  let t = m.now, dt = 0.16;
  const n = 14 + Math.floor(m.rnd() * 16);
  for (let i = 0; i < n; i++) { bang(t, r(m, 0.35, 0.6)); t += dt * r(m, 0.7, 1.3); dt = Math.max(0.035, dt * 0.9); }
  bang(t + 0.25, 1.2);
}

export function persiana(m, pos) {   // persiana metálica de un bajo que sube o baja
  const out = m.voice(pos, { life: 2.2, gain: 1.2, ref: 4, range: 35 });
  if (!out) return;
  const dur = r(m, 1, 1.6), n = Math.floor(dur * 28);
  for (let i = 0; i < n; i++) m.burst(out, m.now + i / 28 + r(m, 0, 0.01), { freq: r(m, 1800, 3200), q: 5, gain: r(m, 0.4, 0.8), decay: 0.035 });
  m.burst(out, m.now, { type: "bandpass", freq: 260, q: 0.8, gain: 0.12, attack: 0.2, decay: dur });
  m.burst(out, m.now + dur, { type: "lowpass", freq: 900, gain: 0.5, decay: 0.15 });   // tope
}

export function vasos(m, pos) {   // vasos, cucharillas y platos de una terraza o un bar
  const out = m.voice(pos, { life: 1, gain: 0.6, ref: 3, range: 20 });
  if (!out) return;
  const n = 1 + Math.floor(m.rnd() * 3);
  for (let i = 0; i < n; i++) {
    const t = m.now + i * r(m, 0.05, 0.25), f = r(m, 2400, 4200);
    m.tone(out, t, { freq: f, gain: 0.22, attack: 0.001, decay: r(m, 0.08, 0.25) });
    m.tone(out, t, { freq: f * 1.47, gain: 0.05, attack: 0.001, decay: 0.1 });
  }
}

export function caja(m, pos) {   // caja de fruta que cae en el mercado
  const out = m.voice(pos, { life: 0.6, gain: 0.4, ref: 4, range: 30 });
  if (!out) return;
  m.tone(out, m.now, { freq: 180, to: 90, glide: 0.08, gain: 0.5, attack: 0.002, decay: 0.12 });
  m.burst(out, m.now, { freq: 1100, q: 2, gain: 0.3, decay: 0.08 });
}

// Guitarra del músico callejero (cuerda pulsada sencilla)
export function punteo(m, pos, midi, fuerza = 1) {
  const out = m.voice(pos, { life: 1.6, gain: 0.9 * fuerza, ref: 4, range: 28 });
  if (!out) return;
  const t = m.now, f = mtof(midi);
  const lp = m.ctx.createBiquadFilter(); lp.type = "lowpass";
  lp.frequency.setValueAtTime(f * 8, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.6);
  lp.connect(out);
  m.tone(lp, t, { type: "sawtooth", freq: f, gain: 0.4, attack: 0.002, decay: 1.2 });
  m.tone(lp, t, { type: "triangle", freq: f * 2, gain: 0.1, attack: 0.002, decay: 0.6, detune: 4 });
}
export { clamp };

/* ---------- Sonidos propios de cada barrio ---------- */
// El Port: golpe metálico de una nave (chapa, cadena, contenedor)
export function metal(m, pos) {
  const out = m.voice(pos, { life: 2.5, gain: 0.9, ref: 8, range: 70, wet: 0.5 });
  if (!out) return;
  const t = m.now, f = r(m, 160, 420);
  m.burst(out, t, { type: "lowpass", freq: 1800, gain: 0.6, attack: 0.001, decay: 0.08 });
  for (const [mul, g, d] of [[1, 0.3, 1.4], [2.76, 0.16, 0.9], [5.4, 0.08, 0.5], [8.9, 0.04, 0.3]])
    m.tone(out, t, { freq: f * mul, gain: g, attack: 0.001, decay: d });
  if (m.rnd() < 0.4) m.burst(out, t + r(m, 0.25, 0.5), { type: "lowpass", freq: 1200, gain: 0.35, decay: 0.06 });   // rebote
}
// El Port: carretilla o camión dando marcha atrás (pitido)
export function pitido(m, pos) {
  const out = m.voice(pos, { life: 4, gain: 0.6, ref: 6, range: 55 });
  if (!out) return;
  const n = 3 + Math.floor(m.rnd() * 4), f = r(m, 950, 1150);
  for (let i = 0; i < n; i++) m.tone(out, m.now + i * 0.6, { type: "square", freq: f, gain: 0.12, attack: 0.005, decay: 0.32 });
}
// L'Eixample: timbre de bici
export function timbre(m, pos) {
  const out = m.voice(pos, { life: 1.5, gain: 0.7, ref: 4, range: 30 });
  if (!out) return;
  const veces = m.rnd() < 0.5 ? 2 : 1;
  for (let i = 0; i < veces; i++) {
    const t = m.now + i * 0.16;
    for (const [f, g] of [[2150, 0.2], [3230, 0.1], [5180, 0.04]]) m.tone(out, t, { freq: f, gain: g, attack: 0.001, decay: 0.7 });
  }
}
// Ciutat Vella: vencejos chillando sobre los tejados al atardecer
export function vencejo(m, pos) {
  const out = m.voice(pos, { life: 1.5, gain: 0.6, ref: 6, range: 40 });
  if (!out) return;
  const n = 4 + Math.floor(m.rnd() * 6), f = r(m, 5200, 6800);
  for (let i = 0; i < n; i++) {
    const t = m.now + i * r(m, 0.04, 0.07);
    m.tone(out, t, { type: "sawtooth", freq: f * r(m, 0.95, 1.05), to: f * 0.85, glide: 0.03, gain: 0.05, attack: 0.002, decay: 0.035 });
  }
}
// Sant Vicent: la radio o la tele de un vecino por la ventana (voz y música apagadas)
export function radio(m, pos) {
  const dur = r(m, 2.5, 5);
  const out = m.voice(pos, { life: dur + 0.5, gain: 0.5, ref: 5, range: 30 });
  if (!out) return;
  const ctx = m.ctx, bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1100; bp.Q.value = 1.2; bp.connect(out);
  const t0 = m.now;
  if (m.rnd() < 0.5) {   // copla o pasodoble lejano
    const esc = [57, 59, 60, 62, 64, 65, 68, 69];
    let t = t0;
    while (t < t0 + dur) { const d = [0.25, 0.25, 0.5][Math.floor(m.rnd() * 3)]; m.tone(bp, t, { type: "sawtooth", freq: mtof(esc[Math.floor(m.rnd() * esc.length)] + 12), gain: 0.12, attack: 0.02, decay: d }); t += d; }
  } else {               // locutor
    let t = t0;
    while (t < t0 + dur) { const d = r(m, 0.08, 0.18); m.burst(bp, t, { buf: "pink", freq: r(m, 500, 1600), q: 3, gain: 0.5, attack: 0.01, decay: d }); t += d + (m.rnd() < 0.1 ? 0.3 : 0); }
  }
}
// Barri del Teatre: alguien ensaya con la trompeta o el saxo
export function ensayo(m, pos) {
  const out = m.voice(pos, { life: 6, gain: 0.7, ref: 6, range: 45, wet: 0.5 });
  if (!out) return;
  const ctx = m.ctx, lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800; lp.Q.value = 2; lp.connect(out);
  const base = 58 + Math.floor(m.rnd() * 5), penta = [0, 3, 5, 7, 10, 12, 15];
  let t = m.now, n = 5 + Math.floor(m.rnd() * 6), k = Math.floor(m.rnd() * 4);
  for (let i = 0; i < n; i++) {
    k = clamp(k + Math.floor(m.rnd() * 5) - 2, 0, penta.length - 1);
    const d = [0.18, 0.18, 0.36, 0.54][Math.floor(m.rnd() * 4)] * (i === n - 1 ? 2.5 : 1);
    m.tone(lp, t, { type: "sawtooth", freq: mtof(base + penta[k]), gain: 0.14, attack: 0.04, decay: d, detune: 6 });
    t += d * 0.9;
  }
}
// Barri del Teatre: aplausos que se escapan de una sala
export function aplauso(m, pos) {
  const dur = r(m, 2, 4);
  const out = m.voice(pos, { life: dur + 0.5, gain: 0.5, ref: 8, range: 50, wet: 0.6 });
  if (!out) return;
  const n = Math.floor(dur * 45);
  for (let i = 0; i < n; i++) {
    const t = m.now + m.rnd() * dur, fade = Math.sin(Math.PI * Math.min(1, (t - m.now) / dur));
    m.burst(out, t, { freq: r(m, 1200, 3500), q: 1.5, gain: 0.25 * fade, attack: 0.001, decay: 0.02 });
  }
}

/* ---------- El móvil (sim/movil.js) ---------- */
// Tonos: 0 Clásico, 1 Dolçaina, 2 Reguetón, 3 Traca. El Ladrillo suena a pitido de los de antes.
export function movilTono(m, pos, tono = 0, modelo = null) {
  const out = m.voice(pos, { life: 3, gain: 0.55, ref: 4, range: 30 });
  if (!out) return;
  const t0 = m.now + 0.02;
  const nota = (t, midi, d, type = "sine", g = 0.35) => m.tone(out, t, { type, freq: mtof(midi), gain: g, attack: 0.008, decay: d });
  if (modelo === "ladrillo") {             // pitidos de los de antes, en onda cuadrada
    for (let k = 0; k < 3; k++) [[81, 0], [77, 0.09], [81, 0.18], [77, 0.27]].forEach(([n, d]) => nota(t0 + k * 0.55 + d, n, 0.08, "square", 0.1));
    return;
  }
  switch (tono) {
    case 1:   // dolçaina: nasal, con su floritura
      [[74, 0.14], [76, 0.1], [78, 0.1], [79, 0.3], [78, 0.14], [76, 0.14], [74, 0.36]].reduce((t, [n, d]) => {
        nota(t, n, d * 1.4, "sawtooth", 0.08); nota(t, n + 12, d, "square", 0.03); return t + d; }, t0);
      break;
    case 2: { // reguetón: el ritmo de siempre
      const step = 0.13;
      [0, 3, 4, 6, 8, 11, 12, 14].forEach(k => m.tone(out, t0 + k * step, { freq: 70, to: 45, glide: 0.1, gain: 0.6, attack: 0.003, decay: 0.16 }));
      [2, 6, 10, 14].forEach(k => m.burst(out, t0 + k * step, { type: "highpass", freq: 4000, gain: 0.2, decay: 0.05 }));
      [[69, 0], [72, 4], [74, 8], [72, 12]].forEach(([n, k]) => nota(t0 + k * step, n, 0.2, "triangle", 0.2));
      break;
    }
    case 3:   // traca: una ristra de petardillos
      for (let i = 0, t = t0, dt = 0.12; i < 14; i++) { m.burst(out, t, { type: "lowpass", freq: 2800, gain: r(m, 0.3, 0.55), attack: 0.001, decay: 0.08 }); t += dt; dt = Math.max(0.04, dt * 0.88); }
      break;
    default:  // clásico: marimba
      for (let k = 0; k < 2; k++) [[72, 0], [76, 0.13], [79, 0.26], [84, 0.39]].forEach(([n, d]) => { nota(t0 + k * 0.8 + d, n, 0.35, "sine", 0.3); nota(t0 + k * 0.8 + d, n + 19, 0.12, "sine", 0.05); });
  }
}
export function movilVibra(m, pos) {
  const out = m.voice(pos, { life: 1.4, gain: 0.5, ref: 2, range: 10 });
  if (!out) return;
  for (let k = 0; k < 2; k++) m.tone(out, m.now + k * 0.45, { type: "sawtooth", freq: 120, gain: 0.18, attack: 0.02, decay: 0.32 });
}
export function camara(m, pos) {
  const out = m.voice(pos, { life: 0.6, gain: 0.6, ref: 3, range: 20 });
  if (!out) return;
  m.burst(out, m.now, { freq: 3500, q: 1.2, gain: 0.35, decay: 0.03 });
  m.burst(out, m.now + 0.07, { freq: 2200, q: 1.2, gain: 0.3, decay: 0.04 });
}
