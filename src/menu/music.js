/* =====================================================================
   MÚSICA DEL MENÚ (original, generada con código: WebAudio)
   Un boom-bap tranquilo a 86 BPM sobre la cadencia andaluza
   (La menor – Sol – Fa – Mi), con piano eléctrico, bajo, una guitarra
   punteada de vez en cuando y crujido de vinilo. No usa ningún archivo:
   todo sale de osciladores y ruido, así que no hay derechos de nadie.

   El navegador solo deja sonar audio después de un clic o una tecla:
   llama a start() desde ese gesto.
   ===================================================================== */

const BPM = 86;
const STEP = 60 / BPM / 4;          // semicorchea
const SWING = 0.12;                 // las semicorcheas pares llegan un pelín tarde

// Acordes (MIDI): Am, G, F, E. Uno por compás.
const CHORDS = [
  { root: 45, notes: [57, 60, 64, 67] },   // Am7
  { root: 43, notes: [55, 59, 62, 65] },   // G7
  { root: 41, notes: [53, 57, 60, 64] },   // Fmaj7
  { root: 40, notes: [52, 56, 59, 62] },   // E7
];
// Escala frigia de Mi (con el sol sostenido): lo que suena a "flamenquito"
const GUITAR = [64, 65, 68, 69, 71, 72, 74, 76];

// Patrones de batería (16 pasos). k = bombo, s = caja, h = charles
const KICK  = [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0];
const SNARE = [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1];
const HAT   = [1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,0];
const BASS  = [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,1,0,0];   // golpes del bajo en cada compás

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export function createMusic() {
  let ctx = null, master = null, out = null, noise = null, timer = null;
  let step = 0, nextT = 0, playing = false;
  let muted = localStorage.getItem("lacalle.musica") === "no";
  const VOL = 0.55;

  // Pseudoazar propio (para que la guitarra varíe sin Math.random por todas partes)
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function setup() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = 0;
    // "radio de la calle": un poco de recorte de agudos
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass"; tone.frequency.value = 9000;
    master.connect(comp); comp.connect(tone); tone.connect(ctx.destination);
    out = master;

    // Ruido blanco reutilizable (caja, charles, vinilo)
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;

    // Crujido de vinilo: chasquidos sueltos sobre un siseo muy bajo
    const vinyl = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const v = vinyl.getChannelData(0);
    for (let i = 0; i < v.length; i++) {
      v[i] = (rnd() * 2 - 1) * 0.012;
      if (rnd() < 0.00025) v[i] += (rnd() < 0.5 ? -1 : 1) * (0.3 + rnd() * 0.5);
    }
    const vs = ctx.createBufferSource();
    vs.buffer = vinyl; vs.loop = true;
    const vf = ctx.createBiquadFilter(); vf.type = "bandpass"; vf.frequency.value = 2500; vf.Q.value = 0.6;
    const vg = ctx.createGain(); vg.gain.value = 0.35;
    vs.connect(vf); vf.connect(vg); vg.connect(out);
    vs.start();
  }

  /* ---------- Instrumentos ---------- */
  function kick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    g.gain.setValueAtTime(1.0, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + 0.5);
  }

  function noiseHit(t, { type, freq, q = 0.8, gain, decay, offset = 0 }) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, offset); s.stop(t + decay + 0.02);
  }

  function snare(t, ghost) {
    noiseHit(t, { type: "bandpass", freq: 1900, q: 0.7, gain: ghost ? 0.12 : 0.5, decay: ghost ? 0.08 : 0.2, offset: rnd() });
    if (ghost) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(190, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.15);
  }

  const hat = (t, open) => noiseHit(t, { type: "highpass", freq: 7500, gain: open ? 0.09 : 0.06, decay: open ? 0.16 : 0.035, offset: rnd() });

  function bass(t, midi, len) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.value = mtof(midi);
    o2.type = "sine"; o2.frequency.value = mtof(midi - 12);
    f.type = "lowpass"; f.frequency.value = 500;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.42, t + 0.015);
    g.gain.setTargetAtTime(0.0001, t + len * 0.7, 0.06);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(out);
    o.start(t); o2.start(t); o.stop(t + len + 0.3); o2.stop(t + len + 0.3);
  }

  // Piano eléctrico: senos algo desafinados con trémolo y ataque suave
  function keys(t, notes, len) {
    const g = ctx.createGain(), f = ctx.createBiquadFilter(), trem = ctx.createOscillator(), tg = ctx.createGain();
    f.type = "lowpass"; f.frequency.value = 1800;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.03);
    g.gain.setTargetAtTime(0.05, t + 0.05, 0.5);
    g.gain.setTargetAtTime(0.0001, t + len - 0.1, 0.15);
    trem.frequency.value = 4.5; tg.gain.value = 0.025;
    trem.connect(tg); tg.connect(g.gain);
    f.connect(g); g.connect(out);
    for (const n of notes) for (const det of [-6, 5]) {
      const o = ctx.createOscillator();
      o.type = "sine"; o.frequency.value = mtof(n); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + len + 0.6);
      // un poco de "campana" en el ataque (armónico)
      const h = ctx.createOscillator(), hg = ctx.createGain();
      h.type = "sine"; h.frequency.value = mtof(n) * 4;
      hg.gain.setValueAtTime(0.02, t); hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      h.connect(hg); hg.connect(f); h.start(t); h.stop(t + 0.3);
    }
    trem.start(t); trem.stop(t + len + 0.6);
  }

  // Guitarra punteada: diente de sierra con filtro que se cierra rápido
  function pluck(t, midi) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner();
    o.type = "sawtooth"; o.frequency.value = mtof(midi);
    f.type = "lowpass"; f.Q.value = 3;
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(400, t + 0.25);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    pan.pan.value = 0.35;
    o.connect(f); f.connect(g); g.connect(pan); pan.connect(out);
    o.start(t); o.stop(t + 0.75);
  }

  /* ---------- Secuenciador ---------- */
  function schedule(i, t) {
    const s = i % 16, bar = Math.floor(i / 16);
    const chord = CHORDS[bar % 4];
    const drums = bar >= 2;                         // dos compases de intro solo con piano
    if (s === 0) keys(t, chord.notes, STEP * 16);
    if (s === 10 && bar % 2 === 1) keys(t, chord.notes.slice(1), STEP * 6);
    if (drums) {
      if (KICK[s] || (s === 14 && bar % 4 === 3)) kick(t);
      if (SNARE[s]) snare(t, s === 15);
      if (HAT[s]) hat(t, s === 14 && bar % 2 === 1);
      if (BASS[s]) bass(t, chord.root + (s === 13 ? 7 : 0), STEP * (s === 0 ? 5 : 2.5));
    }
    // la guitarra entra a partir del compás 6 y solo en algunos pasos
    if (bar >= 6 && (bar % 8 >= 4) && s % 2 === 0 && rnd() < 0.45) {
      pluck(t, GUITAR[Math.floor(rnd() * GUITAR.length)] - (bar % 4 === 3 ? 0 : 12));
    }
  }

  function pump() {
    while (nextT < ctx.currentTime + 0.15) {
      schedule(step, nextT + (step % 2 ? STEP * SWING : 0));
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
      step = 0; nextT = ctx.currentTime + 0.1;
      timer = setInterval(pump, 25);
      fadeTo(muted ? 0 : VOL, 1.5);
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
