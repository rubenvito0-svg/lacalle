/* =====================================================================
   MÚSICA DE PERSECUCIÓN Y SIRENA (original, hecha con código: WebAudio)
   Drill de tensión a 148 BPM en Fa frigio: 808 saturado que se desliza
   entre notas, caja a medio tiempo, charles con redobles en tresillo,
   cuerdas en staccato que se pelean un semitono (Fa–Solb), un latido
   grave y un silbido que sube y baja como una sirena lejana.
   Mismo estilo que la música del menú (src/menu/music.js), pero suena
   dentro del motor del juego (src/audio/motor.js): respeta N y − / +.

   Estados (los pone index.js leyendo p.wanted, ver sim/persecucion.js):
     null     nada (se apaga despacio)
     "stop"   un agente viene a registrarte: solo latido, zumbido y cuerdas bajitas
     "chase"  te persiguen y te ven: todo a tope
     "lost"   te persiguen pero no te ven (escondido): sin batería, filtrado, en vilo
   Finales: end("escape") remate que sube, end("caught") caída de tono, end("cacheo").

   La sirena sale del zeta que te persigue, en su sitio (se oye lejos,
   a un lado u otro, y ahogada si estás dentro de un local).
   ===================================================================== */
import { mtof, clamp } from "./motor.js";

const BPM = 148;
const STEP = 60 / BPM / 4;            // semicorchea

// 4 compases en Fa frigio: raíz del 808 (MIDI) y nota grave del zumbido
const BARS = [{ root: 29 }, { root: 29 }, { root: 30 }, { root: 27 }];   // Fa, Fa, Solb, Mib
// 808: [paso, semitonos sobre la raíz, duración en pasos, desliza]
const BASS = [
  [[0, 0, 3, false], [3, 0, 2, false], [6, 12, 2, true], [8, 0, 3, true], [11, 0, 2, false], [14, 3, 2, true]],
  [[0, 0, 4, false], [5, 7, 2, true], [7, 0, 3, true], [10, 0, 1, false], [12, -2, 2, true], [14, 1, 2, true]],
];
const SNARE = [[8], [8, 13]];
// Charles: 1 = golpe, "r3"/"r6" = redoble en tresillo / seisillo, "o" = abierto
const HATS = [
  { 0: 1, 2: 1, 3: 1, 4: 1, 6: "r3", 8: 1, 10: 1, 12: 1, 13: 1, 14: "r3" },
  { 0: 1, 2: 1, 4: "r3", 6: 1, 8: 1, 9: 1, 10: 1, 12: "r6", 14: 1, 15: "o" },
];
// Cuerdas en staccato (corcheas): el semitono que no deja respirar
const STABS = [65, 66, 65, 66, 65, 68, 66, 65, 65, 66, 65, 66, 70, 68, 66, 65];
// Silbido-sirena: [paso dentro de 2 compases, nota, duración en pasos] con glissando
const LEAD = [[0, 77, 6], [6, 78, 2], [8, 77, 8], [16, 80, 4], [20, 78, 4], [24, 77, 8]];

// Nivel de cada capa según el estado
const MIX = {
  off:   { drums: 0, bass: 0, str: 0, lead: 0, beat: 0, drone: 0, cut: 600 },
  stop:  { drums: 0, bass: 0, str: 0.45, lead: 0, beat: 1, drone: 1, cut: 1400 },
  chase: { drums: 1, bass: 1, str: 1, lead: 1, beat: 0, drone: 0.6, cut: 16000 },
  lost:  { drums: 0.25, bass: 0.6, str: 0.9, lead: 0, beat: 0.8, drone: 1, cut: 900 },
};

export function createPersecucion(m) {
  const ctx = m.ctx;
  const noise = m.noise.white;

  /* ---------- Mezcla ---------- */
  const out = ctx.createGain(); out.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 16000; lp.Q.value = 0.7;
  lp.connect(out); out.connect(m.inBus);          // la música no se ahoga dentro de los locales
  const layer = {};
  for (const k of ["drums", "bass", "str", "lead", "beat", "drone"]) { const g = ctx.createGain(); g.gain.value = 0; g.connect(lp); layer[k] = g; }
  // saturación del 808
  const drive = ctx.createWaveShaper(), curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 3.6) / Math.tanh(3.6); }
  drive.curve = curve; drive.oversample = "2x";
  const bassOut = ctx.createGain(); bassOut.gain.value = 0.55;
  drive.connect(bassOut); bassOut.connect(layer.bass);
  // eco del silbido
  const echo = ctx.createDelay(1); echo.delayTime.value = STEP * 3;
  const fb = ctx.createGain(); fb.gain.value = 0.35;
  const ef = ctx.createBiquadFilter(); ef.type = "lowpass"; ef.frequency.value = 2200;
  echo.connect(ef); ef.connect(fb); fb.connect(echo); ef.connect(layer.lead);

  /* ---------- Instrumentos ---------- */
  let lastBass = null, lastBassGain = null;
  function bass808(t, midi, len, slide) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = mtof(midi);
    o.type = "sine";
    if (slide && lastBass) { o.frequency.setValueAtTime(mtof(lastBass), t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); }
    else { o.frequency.setValueAtTime(f * 2.4, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045); }
    if (lastBassGain) { lastBassGain.gain.cancelScheduledValues(t); lastBassGain.gain.setTargetAtTime(0.0001, t, 0.01); }
    const end = t + Math.max(len, 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(1, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.5, end - 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.05);
    o.connect(g); g.connect(drive); o.start(t); o.stop(end + 0.1);
    lastBass = midi; lastBassGain = g;
    if (!slide) kick(t, 0.8);
  }
  function kick(t, amp = 1, dest = layer.drums) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.07);
    g.gain.setValueAtTime(0.75 * amp, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.12);
  }
  function hit(t, { type, freq, q = 0.8, gain, decay, pan = 0, dest = layer.drums }) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    p.pan.value = pan;
    s.connect(f); f.connect(g); g.connect(p); p.connect(dest);
    s.start(t, m.rnd() * 1.4); s.stop(t + decay + 0.02);
  }
  function snare(t) {
    hit(t, { type: "bandpass", freq: 2100, q: 0.8, gain: 0.5, decay: 0.17 });
    hit(t + 0.01, { type: "highpass", freq: 1500, gain: 0.3, decay: 0.08, pan: -0.1 });
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.05);
    g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g); g.connect(layer.drums); o.start(t); o.stop(t + 0.1);
  }
  const hat = (t, open, soft = 1) => hit(t, { type: "highpass", freq: 8500, gain: (open ? 0.09 : 0.07) * soft, decay: open ? 0.16 : 0.028, pan: 0.25 });
  // cuerda en staccato: dos sierras desafinadas por un paso de banda
  function stab(t, midi, amp = 1) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = "bandpass"; f.frequency.value = mtof(midi) * 2.2; f.Q.value = 1.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07 * amp, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    f.connect(g); g.connect(layer.str);
    for (const det of [-7, 7]) {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(midi); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + 0.16);
    }
  }
  // silbido con glissando (como una sirena que canta)
  let lastLead = null;
  function lead(t, midi, len) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o2.type = "triangle";
    const f = mtof(midi);
    for (const x of [o, o2]) {
      x.frequency.setValueAtTime(lastLead ? mtof(lastLead) : f * 0.94, t);
      x.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    }
    o2.detune.value = 8;
    // vibrato suave
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.5; lg.gain.value = f * 0.012;
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.04);
    g.gain.setValueAtTime(0.05, t + len - 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.1);
    const o2g = ctx.createGain(); o2g.gain.value = 0.35;
    o.connect(g); o2.connect(o2g); o2g.connect(g); g.connect(layer.lead); g.connect(echo);
    for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + len + 0.15); }
    lastLead = midi;
  }
  // latido: "pum-pum" grave
  function beat(t) { kick(t, 0.9, layer.beat); kick(t + 0.17, 0.55, layer.beat); }

  // zumbido grave continuo (Fa + quinta), con un filtro que respira
  const droneF = ctx.createBiquadFilter(); droneF.type = "lowpass"; droneF.frequency.value = 260; droneF.Q.value = 4;
  const droneG = ctx.createGain(); droneG.gain.value = 0.07;
  droneF.connect(droneG); droneG.connect(layer.drone);
  const droneOsc = [];
  const dl = ctx.createOscillator(), dlg = ctx.createGain(); dl.frequency.value = 0.18; dlg.gain.value = 140;
  dl.connect(dlg); dlg.connect(droneF.frequency);
  let droneOn = false;
  function startDrone() {
    if (droneOn) return;
    droneOn = true;
    for (const [n, det] of [[41, -6], [41, 6], [48, 0], [42, 3]]) {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = mtof(n); o.detune.value = det;
      const g = ctx.createGain(); g.gain.value = n === 42 ? 0.25 : 1;     // el Solb, por debajo: incomoda
      o.connect(g); g.connect(droneF); o.start(); droneOsc.push(o);
    }
    try { dl.start(); } catch { /* ya estaba en marcha */ }
  }
  function stopDrone() {
    for (const o of droneOsc) { try { o.stop(); } catch { /* */ } }
    droneOsc.length = 0; droneOn = false;
  }

  /* ---------- Secuenciador ---------- */
  let step = 0, nextT = 0, timer = null, state = "off", level = 0, idleT = 0;
  function schedule(i, t) {
    const s = i % 16, bar = Math.floor(i / 16), b4 = bar % 4, b2 = bar % 2;
    const B = BARS[b4];
    // 808 y batería (las capas a 0 no se oyen, pero el ritmo sigue en su sitio)
    for (const [at, semi, len, slide] of BASS[b2]) if (at === s) bass808(t, B.root + semi, len * STEP, slide);
    if (SNARE[b2].includes(s)) snare(t);
    if (s === 0 && b4 === 3) kick(t + STEP * 10, 0.7);
    const h = HATS[b2][s];
    if (h === 1) hat(t, false);
    else if (h === "o") hat(t, true);
    else if (h === "r3") for (let k = 0; k < 3; k++) hat(t + k * STEP / 3, false, 0.55 + k * 0.22);
    else if (h === "r6") for (let k = 0; k < 6; k++) hat(t + k * STEP / 6, false, 0.4 + k * 0.12);
    // cuerdas: corcheas, con acento al principio de cada tiempo
    if (s % 2 === 0) stab(t, STABS[(bar % 2) * 8 + s / 2] + (b4 === 2 ? 1 : 0), s % 4 === 0 ? 1 : 0.65);
    // latido: en el 1 y en el 3
    if (s === 0 || s === 8) beat(t);
    // silbido: compases 3 y 4 de cada vuelta
    const ls = (bar % 4 >= 2) ? ((bar % 2) * 16 + s) : -1;
    for (const [at, n, len] of LEAD) if (at === ls) lead(t, n, len * STEP);
  }
  function pump() {
    while (nextT < ctx.currentTime + 0.15) { schedule(step, nextT); nextT += STEP; step++; }
  }
  function startSeq() {
    if (timer) return;
    step = 0; lastBass = null; lastBassGain = null; lastLead = null;
    nextT = ctx.currentTime + 0.08;
    timer = setInterval(pump, 25);
    startDrone();
  }
  function stopSeq() {
    if (!timer) return;
    clearInterval(timer); timer = null;
    stopDrone();
  }

  function setMix(name, secs = 0.6) {
    const M = MIX[name], t = ctx.currentTime;
    for (const k in layer) { layer[k].gain.cancelScheduledValues(t); layer[k].gain.setTargetAtTime(M[k], t, secs / 3); }
    lp.frequency.cancelScheduledValues(t); lp.frequency.setTargetAtTime(M.cut, t, secs / 3);
  }
  function fadeOut(secs) {
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + secs);
  }

  /* ---------- Remates ---------- */
  function stinger(how) {
    const t = ctx.currentTime + 0.02;
    const g = ctx.createGain(); g.gain.value = 0.9; g.connect(m.inBus);
    if (how === "escape") {
      // ruido que sube + 808 largo + campana en Fa mayor (alivio)
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain();
      s.buffer = noise; f.type = "bandpass"; f.Q.value = 2;
      f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(7000, t + 1.1);
      ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.22, t + 1.05); ng.gain.linearRampToValueAtTime(0.0001, t + 1.15);
      s.connect(f); f.connect(ng); ng.connect(g); s.start(t); s.stop(t + 1.2);
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.frequency.setValueAtTime(mtof(41) * 2, t + 1.1); o.frequency.exponentialRampToValueAtTime(mtof(29), t + 1.17);
      og.gain.setValueAtTime(0.0001, t + 1.1); og.gain.linearRampToValueAtTime(0.5, t + 1.11); og.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      o.connect(og); og.connect(g); o.start(t + 1.1); o.stop(t + 3.3);
      for (const [n, d] of [[65, 0], [69, 0.06], [72, 0.12], [77, 0.18]]) {
        const b = ctx.createOscillator(), bg = ctx.createGain();
        b.type = "sine"; b.frequency.value = mtof(n);
        bg.gain.setValueAtTime(0.0001, t + 1.1 + d); bg.gain.linearRampToValueAtTime(0.06, t + 1.11 + d); bg.gain.exponentialRampToValueAtTime(0.0001, t + 3 + d);
        b.connect(bg); bg.connect(g); b.start(t + 1.1 + d); b.stop(t + 3.1 + d);
      }
    } else if (how === "caught") {
      // todo se cae: sierra que baja dos octavas y un golpe seco
      const o = ctx.createOscillator(), og = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = "sawtooth"; f.type = "lowpass"; f.frequency.value = 1400;
      o.frequency.setValueAtTime(mtof(53), t); o.frequency.exponentialRampToValueAtTime(mtof(29), t + 0.9);
      og.gain.setValueAtTime(0.12, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      o.connect(f); f.connect(og); og.connect(g); o.start(t); o.stop(t + 1.2);
      kick(t, 1.2, g);
    }
    setTimeout(() => g.disconnect(), 4000);
  }

  /* ---------- Detención: drill policiaco de unos segundos ----------
     Va a la par que la escena de render/detencion.js (6,5 s, 140 BPM):
     radio de la poli + sirena que se cae, golpe con el sello "¡DETENIDO!",
     beat drill (808 que desliza, charles en tresillo, caja en el 3, campana
     en Fa menor), clics de cámara en 2,0 y 2,9 s y, al fundir, todo se filtra
     hacia abajo hasta el portazo de la reja (jailDoor, con el evento "jailIn"). */
  function arrestTrack() {
    const t0 = ctx.currentTime + 0.03, st = 60 / 140 / 4;
    const bus = ctx.createGain(); bus.gain.value = 0.85;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 18000;
    bus.connect(f); f.connect(m.inBus);
    const vs = ctx.createGain(); vs.gain.value = 0.3; bus.connect(vs); vs.connect(m.verbIn);
    // 808 con su propia saturación (la de la persecución se queda callada)
    const sat = ctx.createWaveShaper(); sat.curve = curve; sat.oversample = "2x";
    const satG = ctx.createGain(); satG.gain.value = 0.5; sat.connect(satG); satG.connect(bus);
    // fundido final: el filtro baja y el volumen se va
    f.frequency.setValueAtTime(18000, t0 + 4.9); f.frequency.exponentialRampToValueAtTime(380, t0 + 6.3);
    bus.gain.setValueAtTime(0.85, t0 + 5.6); bus.gain.linearRampToValueAtTime(0.0001, t0 + 6.6);
    const osc = (type, t, dur, fr, gain, dest = bus) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
      o.frequency.setValueAtTime(fr, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o;
    };
    // radio: ruido cortado + pitido de dos tonos
    hit(t0, { type: "bandpass", freq: 1800, q: 3, gain: 0.35, decay: 0.22, dest: bus });
    osc("square", t0 + 0.02, 0.09, 1250, 0.05); osc("square", t0 + 0.12, 0.09, 950, 0.05);
    // sirena que sube y se cae
    const so = osc("triangle", t0, 1.3, 700, 0.07);
    so.frequency.linearRampToValueAtTime(1300, t0 + 0.35); so.frequency.exponentialRampToValueAtTime(260, t0 + 1.3);
    // golpe del sello (0,3 s)
    const T1 = t0 + 0.3;
    kick(T1, 1.5, bus); hit(T1, { type: "lowpass", freq: 900, gain: 0.7, decay: 0.35, dest: bus });
    hit(T1, { type: "highpass", freq: 4000, gain: 0.25, decay: 0.9, dest: bus });     // platillo
    // beat drill desde 0,6 s
    const B = t0 + 0.6, steps = Math.floor((5.6 - 0.6) / st);
    const bassPat = { 0: [0, 5], 6: [12, 2], 8: [0, 3], 11: [-2, 2], 14: [1, 2] };      // [semitonos, pasos]
    const bell = { 0: 77, 3: 80, 6: 79, 8: 77, 12: 75, 14: 73 };
    let prev = null;
    for (let i = 0; i < steps; i++) {
      const t = B + i * st, k = i % 16, bar = Math.floor(i / 16);
      if (k === 8) snareAt(t, bus);
      if (bar % 2 === 1 && k === 13) snareAt(t, bus, 0.5);
      const roll = (k === 6 || k === 14) ? 3 : (bar === 2 && k === 12) ? 6 : 0;
      if (roll) for (let r = 0; r < roll; r++) hitHat(t + r * st * 2 / roll, bus, 0.8);
      else if (k % 2 === 0 || k === 3 || k === 13) hitHat(t, bus, 1);
      const b = bassPat[k];
      if (b) {
        const root = bar === 2 ? 30 : bar === 3 ? 27 : 29, n = root + b[0];
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine";
        if (prev != null && k) { o.frequency.setValueAtTime(mtof(prev), t); o.frequency.exponentialRampToValueAtTime(mtof(n), t + 0.07); }
        else { o.frequency.setValueAtTime(mtof(n) * 2.4, t); o.frequency.exponentialRampToValueAtTime(mtof(n), t + 0.04); kick(t, 0.9, bus); }
        const end = t + b[1] * st;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
        o.connect(g); g.connect(sat); o.start(t); o.stop(end + 0.1); prev = n;
      }
      // campana oscura (dos parciales) en Fa menor
      if (bell[k] && bar < 3) { osc("sine", t, 0.5, mtof(bell[k]), 0.05); osc("sine", t, 0.25, mtof(bell[k]) * 2.76, 0.015); }
    }
    // clics de cámara de la ficha
    for (const c of [2.0, 2.9]) {
      hit(t0 + c, { type: "highpass", freq: 3000, gain: 0.45, decay: 0.03, dest: bus });
      hit(t0 + c + 0.07, { type: "bandpass", freq: 1500, q: 2, gain: 0.3, decay: 0.05, dest: bus });
      const w = osc("sine", t0 + c + 0.1, 0.35, 2400, 0.02); w.frequency.linearRampToValueAtTime(5200, t0 + c + 0.45);   // carga del flash
    }
    setTimeout(() => { bus.disconnect(); vs.disconnect(); satG.disconnect(); }, 8000);
  }
  function snareAt(t, dest, amp = 1) {
    hit(t, { type: "bandpass", freq: 2100, q: 0.8, gain: 0.5 * amp, decay: 0.17, dest });
    hit(t + 0.01, { type: "highpass", freq: 1500, gain: 0.3 * amp, decay: 0.08, pan: -0.1, dest });
  }
  const hitHat = (t, dest, soft) => hit(t, { type: "highpass", freq: 8500, gain: 0.07 * soft, decay: 0.028, pan: 0.25, dest });
  // portazo de la reja: parciales metálicos inarmónicos + golpe grave, con mucha sala
  function jailDoor(gain = 0.5) {
    const t = ctx.currentTime + 0.02;
    const g = ctx.createGain(); g.gain.value = gain; g.connect(m.inBus);
    const v = ctx.createGain(); v.gain.value = 0.9; g.connect(v); v.connect(m.verbIn);
    for (const [fr, a, d] of [[196, 0.25, 1.6], [431, 0.16, 1.2], [734, 0.12, 0.9], [1187, 0.08, 0.6], [1873, 0.05, 0.4]]) {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = "sine"; o.frequency.value = fr * (0.98 + m.rnd() * 0.04);
      og.gain.setValueAtTime(a, t); og.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(og); og.connect(g); o.start(t); o.stop(t + d + 0.05);
    }
    hit(t, { type: "lowpass", freq: 600, gain: 0.8, decay: 0.25, dest: g });
    hit(t + 0.11, { type: "bandpass", freq: 2600, q: 4, gain: 0.25, decay: 0.12, dest: g });   // el cerrojo
    kick(t, 1, g);
    setTimeout(() => { g.disconnect(); v.disconnect(); }, 5000);
  }
  // ambiente del calabozo: algún golpe de reja lejano de vez en cuando
  let jailAmbT = 4;
  function jailAmbience(me, dt) {
    if (me.area !== "b200000" || me.arrest) { jailAmbT = 4; return; }
    if ((jailAmbT -= dt) <= 0) { jailAmbT = 9 + m.rnd() * 12; jailDoor(0.12 + m.rnd() * 0.08); }
  }

  /* ---------- Sirena posicional del zeta que te persigue ---------- */
  const sir = { osc: null, g: null, pan: null, lp: null, phase: 0 };
  function sirena(world, me, dt) {
    let car = null, best = Infinity;
    for (const c of world.cars) {
      if (!c.police || c.mode !== "chase") continue;
      const d = Math.hypot(c.x - me.x, c.y - me.y);
      if (d < best) { best = d; car = c; }
    }
    const s = car && m.spatial(car.x, car.y, 6, 60);
    if (!s) { if (sir.g) sir.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); return; }
    if (!sir.osc) {
      sir.osc = ctx.createOscillator(); sir.osc.type = "triangle";
      const o2 = ctx.createOscillator(); o2.type = "square";
      const o2g = ctx.createGain(); o2g.gain.value = 0.18;
      sir.o2 = o2;
      sir.lp = ctx.createBiquadFilter(); sir.lp.type = "lowpass";
      sir.g = ctx.createGain(); sir.g.gain.value = 0;
      sir.pan = ctx.createStereoPanner();
      sir.osc.connect(sir.lp); o2.connect(o2g); o2g.connect(sir.lp);
      sir.lp.connect(sir.g); sir.g.connect(sir.pan); sir.pan.connect(m.outBus);
      const send = ctx.createGain(); send.gain.value = 0.25; sir.g.connect(send); send.connect(m.verbIn);
      sir.osc.start(); o2.start();
    }
    // dos tonos que se alternan (agudo-grave), cada 0,45 s
    sir.phase = (sir.phase + dt) % 0.9;
    const f = sir.phase < 0.45 ? 880 : 660;
    const t = ctx.currentTime;
    sir.osc.frequency.setTargetAtTime(f, t, 0.012); sir.o2.frequency.setTargetAtTime(f, t, 0.012);
    sir.g.gain.setTargetAtTime(clamp(s.gain * 0.16, 0, 0.16), t, 0.08);
    sir.pan.pan.setTargetAtTime(s.pan, t, 0.08);
    sir.lp.frequency.setTargetAtTime(clamp(s.cutoff, 900, 6000), t, 0.08);
  }

  return {
    // Cada fotograma: decide el estado a partir de p.wanted
    update(world, me, dt) {
      const w = me.wanted;
      const want = !w ? "off" : w.kind === "stop" ? "stop" : w.seen ? "chase" : "lost";
      if (want !== state) {
        if (want !== "off") {
          if (!timer) startSeq();
          const t = ctx.currentTime;
          out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t);
          out.gain.linearRampToValueAtTime(0.62, t + (state === "off" ? 0.5 : 0.2));
          setMix(want, want === "chase" ? 0.25 : 0.9);
        } else { fadeOut(2.2); setMix("off", 2.4); }
        state = want;
        idleT = 0;
      }
      if (state === "off" && timer && (idleT += dt) > 3) stopSeq();
      sirena(world, me, dt);
      jailAmbience(me, dt);
      level = state === "off" ? 0 : 1;
    },
    // Final de la persecución (evento "chaseEnd" de la simulación)
    end(how) {
      if (how === "escape" || how === "caught") stinger(how);
      if (how === "caught") { fadeOut(0.25); setMix("off", 0.3); }
      else { fadeOut(how === "escape" ? 1.4 : 2); setMix("off", 1.6); }
      state = "off"; idleT = 0;
    },
    // Te detienen (evento "arrest"): corta la persecución y suena el drill policiaco
    arrest() {
      fadeOut(0.3); setMix("off", 0.3);
      state = "off"; idleT = 0;
      arrestTrack();
    },
    // Entras al calabozo (evento "jailIn"): portazo de la reja
    jailIn() { jailDoor(0.55); },
    get state() { return state; },
    get level() { return level; },
    // Para probar desde la consola: calle.sonido.persecucion("chase")
    test(name) {
      if (name === "escape" || name === "caught") { this.end(name); return; }
      if (name === "arrest") { this.arrest(); return; }
      if (name === "jailIn") { this.jailIn(); return; }
      const fake = { wanted: name === "off" ? null : name === "stop" ? { kind: "stop" } : { kind: "chase", seen: name === "chase" }, x: m.listener.x, y: m.listener.y };
      this.update({ cars: [] }, fake, 0);
    },
  };
}

