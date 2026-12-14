/* =====================================================================
   MÚSICA DEL MENÚ (original, generada con código: WebAudio)
   Drill a 142 BPM: 808 graves y saturados que se deslizan de nota a nota,
   charles con redobles en tresillos, caja seca a contratiempo y una
   melodía oscura de campana en La frigio (el toque "flamenco" del barrio)
   con un colchón de cuerdas. No usa ningún archivo: todo sale de
   osciladores y ruido, así que no hay derechos de nadie.

   El navegador solo deja sonar audio después de un clic o una tecla:
   llama a start() desde ese gesto.
   ===================================================================== */

const BPM = 142;
const STEP = 60 / BPM / 4;          // semicorchea

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// Progresión de 4 compases (raíz del 808 y acorde del colchón), en La frigio
const BARS = [
  { root: 33, pad: [57, 60, 64] },   // La menor
  { root: 34, pad: [58, 62, 65] },   // Si bemol
  { root: 33, pad: [57, 60, 64] },   // La menor
  { root: 31, pad: [55, 58, 62] },   // Sol menor
];

// 808: [paso, semitonos sobre la raíz, duración en pasos, desliza desde la nota anterior]
const BASS_A = [[0, 0, 5, false], [6, 0, 2, false], [8, 12, 3, true], [11, 0, 3, true], [14, 3, 2, false]];
const BASS_B = [[0, 0, 4, false], [4, 7, 2, true], [7, 0, 3, false], [10, 0, 2, false], [12, -2, 4, true]];

// Caja de drill: tercer tiempo y golpes a contratiempo en el segundo compás de cada par
const SNARE_A = [8];
const SNARE_B = [8, 13];

// Charles: corcheas con redobles (tresillos y fusas) en sitios distintos según el compás
//   r3 = tresillo de 3 golpes en el paso, r4 = 4 golpes, "o" = abierto
const HATS = [
  { 0: 1, 2: 1, 4: 1, 6: 1, 7: "r3", 8: 1, 10: 1, 12: 1, 14: "r3" },
  { 0: 1, 2: 1, 3: "r3", 4: 1, 6: 1, 8: 1, 10: 1, 11: "r4", 12: 1, 14: 1, 15: "o" },
  { 0: 1, 2: 1, 4: 1, 6: "r3", 8: 1, 10: 1, 12: "r3", 13: 1, 14: 1 },
  { 0: 1, 2: 1, 4: 1, 5: "r4", 6: 1, 8: 1, 10: 1, 12: 1, 13: "r3", 14: "r4", 15: 1 },
];

// Melodía de campana (2 compases que se repiten), escala de La frigio
const BELL = [[0, 69], [3, 72], [6, 70], [10, 69], [12, 76], [14, 74],
              [16, 72], [19, 70], [22, 69], [26, 67], [28, 70], [30, 69]];

export function createMusic() {
  let ctx = null, master = null, out = null, noise = null, timer = null, drive = null, verb = null;
  let step = 0, nextT = 0, playing = false;
  let muted = localStorage.getItem("lacalle.musica") === "no";
  const VOL = 0.6;
  let lastBass = null, lastBassGain = null;   // el 808 es monofónico: una nota corta la anterior

  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function setup() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.005; comp.release.value = 0.15;
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(comp); comp.connect(ctx.destination);
    out = master;

    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;

    // Saturación del 808: armónicos para que el grave se oiga también en altavoces pequeños
    drive = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 3.2) / Math.tanh(3.2); }
    drive.curve = curve; drive.oversample = "2x";
    const bassOut = ctx.createGain(); bassOut.gain.value = 0.62;
    drive.connect(bassOut); bassOut.connect(out);

    // Eco corto para la campana (sensación de calle de noche)
    verb = ctx.createDelay(1);
    verb.delayTime.value = STEP * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const vf = ctx.createBiquadFilter(); vf.type = "lowpass"; vf.frequency.value = 2500;
    verb.connect(vf); vf.connect(fb); fb.connect(verb);
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    vf.connect(wet); wet.connect(out);

    // Ambiente de ciudad muy bajito: rumor de tráfico lejano
    const amb = ctx.createBufferSource(); amb.buffer = noise; amb.loop = true;
    const af = ctx.createBiquadFilter(); af.type = "lowpass"; af.frequency.value = 350;
    const ag = ctx.createGain(); ag.gain.value = 0.05;
    amb.connect(af); af.connect(ag); ag.connect(out); amb.start();
  }

  /* ---------- Instrumentos ---------- */
  // 808: seno con golpe de tono al empezar, largo, saturado y con glide
  function bass808(t, midi, len, slide) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    const f = mtof(midi);
    o.type = "sine";
    if (slide && lastBass) {
      o.frequency.setValueAtTime(mtof(lastBass), t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    } else {
      o.frequency.setValueAtTime(f * 2.2, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    }
    if (lastBassGain) {
      lastBassGain.gain.cancelScheduledValues(t);
      lastBassGain.gain.setTargetAtTime(0.0001, t, 0.01);
    }
    const end = t + Math.max(len, 0.25);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(1.0, t + 0.006);
    g.gain.setValueAtTime(1.0, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.55, end - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
    o.connect(g); g.connect(drive);
    o.start(t); o.stop(end + 0.1);
    lastBass = midi; lastBassGain = g;
    if (!slide) kickClick(t);
  }
  // el "clic" del bombo encima del 808
  function kickClick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.06);
    g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1);
  }

  function noiseHit(t, { type, freq, q = 0.8, gain, decay, pan = 0 }) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    s.buffer = noise;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    p.pan.value = pan;
    s.connect(f); f.connect(g); g.connect(p); p.connect(out);
    s.start(t, rnd() * 1.5); s.stop(t + decay + 0.02);
  }

  // Caja seca con palmada: ruido medio + cuerpo corto
  function snare(t) {
    noiseHit(t, { type: "bandpass", freq: 2400, q: 0.9, gain: 0.55, decay: 0.16 });
    noiseHit(t + 0.008, { type: "highpass", freq: 1200, gain: 0.25, decay: 0.09 });
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(230, t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.05);
    g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1);
  }

  const hat = (t, open, soft = 1) => noiseHit(t, {
    type: "highpass", freq: 8000, gain: (open ? 0.1 : 0.075) * soft, decay: open ? 0.18 : 0.03, pan: 0.2,
  });

  // Campana oscura: seno + armónico inarmónico, con eco
  function bell(t, midi) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    for (const [mul, amp] of [[1, 1], [2.76, 0.35], [5.4, 0.12]]) {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = "sine"; o.frequency.value = mtof(midi) * mul; og.gain.value = amp;
      o.connect(og); og.connect(g); o.start(t); o.stop(t + 1.2);
    }
    g.connect(out); g.connect(verb);
  }

  // Colchón de cuerdas: sierras desafinadas muy filtradas, entra y sale despacio
  function pad(t, notes, len) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = "lowpass"; f.frequency.value = 900; f.Q.value = 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.4);
    g.gain.setValueAtTime(0.045, t + len - 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + len + 0.2);
    f.connect(g); g.connect(out);
    for (const n of notes) for (const det of [-9, 8]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth"; o.frequency.value = mtof(n); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + len + 0.3);
    }
  }

  /* ---------- Secuenciador ---------- */
  function schedule(i, t) {
    const s = i % 16, bar = Math.floor(i / 16), b4 = bar % 4;
    const B = BARS[b4];
    const intro = bar < 2;                           // dos compases solo con melodía y cuerdas
    const breakdown = bar % 16 >= 14;                // cada 16 compases, se quita el 808 un momento
    if (s === 0) pad(t, B.pad, STEP * 16);
    const bp = (bar * 16 + s) % 32;
    for (const [at, n] of BELL) if (at === bp) bell(t, n);
    if (intro) return;

    if (!breakdown) for (const [at, semi, len, slide] of (bar % 2 ? BASS_B : BASS_A)) {
      if (at === s) bass808(t, B.root + semi, len * STEP, slide);
    }
    if ((bar % 2 ? SNARE_B : SNARE_A).includes(s)) snare(t);
    const h = HATS[b4][s];
    if (h === 1) hat(t, false);
    else if (h === "o") hat(t, true);
    else if (h === "r3") for (let k = 0; k < 3; k++) hat(t + k * STEP / 3, false, 0.6 + k * 0.2);
    else if (h === "r4") for (let k = 0; k < 4; k++) hat(t + k * STEP / 4, false, 0.5 + k * 0.17);
  }

  function pump() {
    while (nextT < ctx.currentTime + 0.15) {
      schedule(step, nextT);
      nextT += STEP;
      step++;
    }
  }

  function fadeTo(v, secs) {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(v, t + secs);
  }

  return {
    get muted() { return muted; },
    // Llamar desde un clic o una tecla
    start() {
      if (!ctx) setup();
      if (ctx.state === "suspended") ctx.resume();
      if (playing) return;
      playing = true;
      step = 0; lastBass = null; lastBassGain = null; nextT = ctx.currentTime + 0.1;
      timer = setInterval(pump, 25);
      fadeTo(muted ? 0 : VOL, 1.0);
    },
    // Baja el volumen poco a poco y para
    stop(secs = 1.5) {
      if (!playing) return;
      playing = false;
      fadeTo(0, secs);
      setTimeout(() => { if (!playing) { clearInterval(timer); timer = null; ctx.suspend(); } }, secs * 1000 + 100);
    },
    toggleMute() {
      muted = !muted;
      localStorage.setItem("lacalle.musica", muted ? "no" : "si");
      if (playing) fadeTo(muted ? 0 : VOL, 0.3);
      return muted;
    },
  };
}
