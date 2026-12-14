/* =====================================================================
   MOTOR DE SONIDO (WebAudio, sin archivos)
   Lo comparten el ambiente, los efectos y los pasos:
     - contexto, volumen general y silencio
     - dos salidas: "fuera" (la calle, que se apaga y se ahoga cuando
       estás dentro de un local) y "dentro" (lo que suena a tu lado)
     - reverberación de calle (una sala hecha de ruido que se apaga)
     - ruidos blanco, rosa y marrón ya generados
     - sonido posicional: volumen, panorama y brillo según la distancia
       al jugador (en casillas), para que lo lejano suene lejos.
   ===================================================================== */
import { T } from "../config.js";

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export function createMotor() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();

  // Volumen general → compresor (que nada pegue un pepinazo) → altavoces
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.25;
  // red de seguridad: una saturación suave en vez de un corte digital si algo pega muy fuerte
  const limit = ctx.createWaveShaper(), lc = new Float32Array(2048);
  for (let i = 0; i < lc.length; i++) { const x = i / 1023.5 - 1; lc[i] = Math.abs(x) < 0.5 ? x : Math.sign(x) * (0.5 + 0.45 * Math.tanh((Math.abs(x) - 0.5) / 0.45)); }
  limit.curve = lc;
  const master = ctx.createGain();
  master.gain.value = 0;
  const makeup = ctx.createGain(); makeup.gain.value = 1.5;
  master.connect(makeup); makeup.connect(comp); comp.connect(limit); limit.connect(ctx.destination);

  // Fuera: pasa por un filtro que se cierra cuando estás dentro de un local
  const outBus = ctx.createGain();
  const outHP = ctx.createBiquadFilter(); outHP.type = "highpass"; outHP.frequency.value = 38;   // fuera el retumbe que no aporta
  const outLP = ctx.createBiquadFilter(); outLP.type = "lowpass"; outLP.frequency.value = 18000; outLP.Q.value = 0.5;
  const outGain = ctx.createGain();
  outBus.connect(outHP); outHP.connect(outLP); outLP.connect(outGain); outGain.connect(master);
  // Dentro / cerca: pasos, el local en el que estás
  const inBus = ctx.createGain();
  inBus.connect(master);

  /* ---------- Ruidos ---------- */
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const makeNoise = (secs, kind) => {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * secs), ctx.sampleRate);
    const d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = rnd() * 2 - 1;
      if (kind === "white") d[i] = w;
      else if (kind === "pink") {           // aproximación de Paul Kellet, barata y suficiente
        b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
      } else {                              // marrón: rumor grave
        last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5;
      }
    }
    return b;
  };
  const noise = { white: makeNoise(2, "white"), pink: makeNoise(4, "pink"), brown: makeNoise(6, "brown") };

  /* ---------- Reverberación de calle ---------- */
  const irLen = Math.floor(ctx.sampleRate * 1.8);
  const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < irLen; i++) {
      const t = i / irLen;
      // ecos tempranos (fachadas) + cola que se apaga
      const early = i < ctx.sampleRate * 0.09 && rnd() < 0.004 ? 1 : 0;
      d[i] = ((rnd() * 2 - 1) * Math.pow(1 - t, 3.2) * 0.6 + early * (rnd() - 0.5)) ;
    }
  }
  const verb = ctx.createConvolver(); verb.buffer = ir;
  const verbIn = ctx.createGain(); verbIn.gain.value = 0.55;
  const verbLP = ctx.createBiquadFilter(); verbLP.type = "lowpass"; verbLP.frequency.value = 3800;
  verbIn.connect(verbLP); verbLP.connect(verb); verb.connect(outBus);

  /* ---------- Oyente (el jugador) ---------- */
  const listener = { x: 0, y: 0, area: "street" };

  // Volumen, panorama, filtro y reverberación de un punto del mundo (o null si está demasiado lejos).
  // ref: casillas a las que suena "a tope"; range: a partir de ahí no se oye.
  function spatial(x, y, ref = 4, range = 45) {
    const dx = (x - listener.x) / T, dy = (y - listener.y) / T;
    const d = Math.hypot(dx, dy);
    if (d > range) return null;
    const edge = clamp((range - d) / (range * 0.25), 0, 1);   // se apaga suave al llegar al límite
    return {
      d,
      gain: edge / (1 + d / ref),          // ~ −6 dB cada vez que se dobla la distancia
      pan: clamp(dx / 14, -1, 1) * 0.85,
      cutoff: clamp(16000 * Math.pow(0.5, d / 9), 650, 16000),
      wet: clamp(0.08 + d / 30, 0.08, 0.75),
    };
  }

  // Cadena para un sonido suelto: entrada → filtro de distancia → volumen → panorama → salida
  // (+ envío a la reverb). Se desmonta sola cuando acaba ("life" segundos).
  // pos: {x, y} del mundo, o null para un sonido sin sitio (pan opcional).
  function voice(pos, { life = 2, gain = 1, ref, range, pan = 0, bus = "out", wet = null } = {}) {
    let s = { gain: 1, pan, cutoff: 16000, wet: 0.12 };
    if (pos) { s = spatial(pos.x, pos.y, ref, range); if (!s) return null; }
    const g = s.gain * gain;
    if (g < 0.003) return null;
    const input = ctx.createGain();
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = s.cutoff;
    const vg = ctx.createGain(); vg.gain.value = g;
    const p = ctx.createStereoPanner(); p.pan.value = s.pan;
    const send = ctx.createGain(); send.gain.value = wet == null ? s.wet : wet;
    input.connect(lp); lp.connect(vg); vg.connect(p);
    p.connect(bus === "in" ? inBus : outBus);
    vg.connect(send); send.connect(verbIn);
    setTimeout(() => { input.disconnect(); lp.disconnect(); vg.disconnect(); p.disconnect(); send.disconnect(); }, (life + 0.5) * 1000);
    return input;
  }

  /* ---------- Piezas básicas para los efectos ---------- */
  // Golpe de ruido filtrado con envolvente rápida
  function burst(dest, t, { buf = "white", type = "bandpass", freq = 1000, q = 1, gain = 0.5, attack = 0.002, decay = 0.1, offset } = {}) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise[buf];
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, offset != null ? offset : rnd() * (s.buffer.duration - 0.5));
    s.stop(t + attack + decay + 0.05);
    return { src: s, filter: f, gain: g };
  }
  // Oscilador con envolvente (y opcionalmente barrido de tono)
  function tone(dest, t, { type = "sine", freq = 440, to = null, glide = 0.1, gain = 0.3, attack = 0.005, decay = 0.3, detune = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.detune.value = detune;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + glide);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + attack + decay + 0.05);
    return { osc: o, gain: g };
  }

  /* ---------- Volumen y silencio ---------- */
  let volume = clamp(parseFloat(localStorage.getItem("lacalle.volumen") || "0.8"), 0, 1);
  let muted = localStorage.getItem("lacalle.sonido") === "no";
  const applyVolume = (secs = 0.25) => {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(muted ? 0 : volume * volume, t + secs);   // curva para que el oído lo note parejo
  };

  // Dentro de un local: la calle se oye ahogada a través de la pared
  let inside = false;
  function setInside(v) {
    if (v === inside) return;
    inside = v;
    const t = ctx.currentTime;
    outLP.frequency.setTargetAtTime(v ? 380 : 18000, t, 0.15);
    outGain.gain.setTargetAtTime(v ? 0.45 : 1, t, 0.15);
  }

  return {
    ctx, noise, rnd, listener, spatial, voice, burst, tone, inBus, outBus, verbIn, setInside,
    get now() { return ctx.currentTime; },
    get volume() { return volume; },
    get muted() { return muted; },
    setVolume(v) { volume = clamp(Math.round(v * 10) / 10, 0, 1); localStorage.setItem("lacalle.volumen", String(volume)); if (volume > 0 && muted) { muted = false; localStorage.setItem("lacalle.sonido", "si"); } applyVolume(); return volume; },
    toggleMute() { muted = !muted; localStorage.setItem("lacalle.sonido", muted ? "no" : "si"); applyVolume(); return muted; },
    resume(fade = 2) { if (ctx.state === "suspended") ctx.resume(); applyVolume(fade); },
    suspend() { if (ctx.state === "running") ctx.suspend(); },
  };
}
