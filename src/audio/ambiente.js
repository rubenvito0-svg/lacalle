/* =====================================================================
   AMBIENTE DEL BARRIO
   Lo que se oye alrededor del jugador, según dónde está y la hora:

   Capas continuas (suben y bajan solas):
     rumor      la ciudad de fondo (más de día)
     avenida    el siseo del tráfico cuanto más cerca de una avenida
     murmullo   gente hablando: voces sin palabras, más cuanta más gente
                hay cerca (terrazas, bares, el mercado); de noche solo
                aguantan los bares
     motores    los coches del mundo de verdad, cada uno donde está, con
                su tono según la velocidad (autobuses más graves)
     grillos    de noche en el jardín, los solares y La Sèquia
     nevera     el zumbido de una casa (dentro de tu piso)
     olas       el mar rompiendo contra el muelle en El Port
     agua       la acequia de La Sèquia y las fuentes de las plazas

   Sucesos al azar (con su frecuencia por minuto según el sitio y la hora):
     perros a lo lejos, motos y ciclomotores que pasan, bocinas,
     palomas y aleteos en las plazas, pájaros por la mañana, gaviotas y
     algún barco en El Port, petardos y tracas (esto es València),
     persianas que se suben y se bajan al abrir y cerrar las tiendas,
     vasos en las terrazas, risas, pregones en el mercado, la guitarra del
     músico callejero, una ambulancia lejana y las campanas de Sant Roc.

   Cada barrio suena a lo suyo: golpes de chapa y pitidos de carretilla
   en El Port, timbres de bici en L'Eixample, vencejos sobre los tejados
   de Ciutat Vella, la radio de algún vecino en Sant Vicent, críos
   jugando en La Sèquia y ensayos de trompeta y aplausos en el Teatre.
   ===================================================================== */
import { T, ROWS } from "../config.js";
import { BUILDINGS, BLOCKS, STREETS, LOCAL_DEFS, FOUNTAINS, districtAt } from "../data/map.js";
import { getInterior, bidOf, STREET } from "../data/interiorgen.js";
import { hourOf } from "../sim/player.js";
import { daylightAt } from "../sim/clock.js";
import { clamp } from "./motor.js";
import * as fx from "./efectos.js";

const tile = n => n * T + T / 2;
const ROWS_PX = ROWS * T;   // borde sur del mapa (el mar está detrás)
const near = (list, x, y) => {          // el más cercano de una lista de puntos {x, y} (en el mundo)
  let best = null, bd = Infinity;
  for (const p of list) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p; } }
  return best ? { p: best, d: Math.sqrt(bd) / T } : { p: null, d: Infinity };
};
const countNear = (list, x, y, R) => {
  let s = 0;
  for (const p of list) { const d = Math.hypot(p.x - x, p.y - y) / T; if (d < R) s += 1 / (1 + (d / (R / 3)) ** 2); }
  return s;
};

/* ---------- Sitios fijos del mapa (se calculan una vez) ---------- */
const doorOf = b => ({ x: tile(b.door[0]), y: tile(b.door[1]), b });
const BARS = BUILDINGS.filter(b => b.kind === "bar" || b.bar).map(doorOf);
const SHOPS = BUILDINGS.filter(b => b.name && b.kind !== "finca" && b.kind !== "almacen").map(doorOf);
const centerOf = r => ({ x: (r.x + r.w / 2) * T, y: (r.y + r.h / 2) * T, r });
const MARKET = BUILDINGS.filter(b => b.kind === "mercat").map(centerOf);
const CHURCH = BUILDINGS.filter(b => b.kind === "esglesia").map(centerOf);
const blocksOf = type => BLOCKS.filter(b => b.type === type).map(centerOf);
const PARKS = blocksOf("park"), PLAZAS = [...blocksOf("plaza"), ...blocksOf("church"), ...blocksOf("market")];
const SOLARS = blocksOf("solar");
const FUENTES = FOUNTAINS.map(centerOf);
const localsOf = role => LOCAL_DEFS.filter(l => l.role === role).map(l => ({ x: l.exact ? l.x * T : tile(l.x), y: l.exact ? l.y * T : tile(l.y) }));
const TERRAZAS = localsOf("terraza"), MUSICOS = localsOf("musico");
const AVENIDAS = STREETS.filter(s => s.kind === "avenida");
const distAvenida = (x, y) => {
  let best = Infinity;
  for (const s of AVENIDAS) {
    const cx = clamp(x / T, s.x, s.x + s.w), cy = clamp(y / T, s.y, s.y + s.h);
    best = Math.min(best, Math.hypot(x / T - cx, y / T - cy));
  }
  return best;
};

// Guitarra del músico: arpegio por la cadencia andaluza (La m, Sol, Fa, Mi)
const GUITARRA = [[57, 64, 69, 72, 69, 64], [55, 62, 67, 71, 67, 62], [53, 60, 65, 69, 65, 60], [52, 59, 64, 68, 64, 59]];

export function createAmbiente(m) {
  const ctx = m.ctx;
  const loop = (buf, ...chain) => {
    const s = ctx.createBufferSource(); s.buffer = m.noise[buf]; s.loop = true;
    let n = s; for (const c of chain) { n.connect(c); n = c; }
    s.start(0, m.rnd() * 2);
    return n;
  };
  const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const set = (param, v, tc = 0.4) => param.setTargetAtTime(v, ctx.currentTime, tc);

  /* ---------- Capas continuas ---------- */
  const rumor = gain(); loop("brown", filt("highpass", 45), filt("lowpass", 320), rumor).connect(m.outBus);
  const avenida = gain(); loop("pink", filt("bandpass", 520, 0.5), filt("lowpass", 1400), avenida).connect(m.outBus);
  avenida.connect(m.verbIn);

  // Murmullo: varias "voces" (sierra con formantes que cambian a ritmo de sílabas)
  const murmulloFuera = gain(), murmulloDentro = gain();
  const murmulloLP = filt("lowpass", 2600);
  murmulloLP.connect(murmulloFuera); murmulloLP.connect(murmulloDentro);
  murmulloFuera.connect(m.outBus); murmulloFuera.connect(m.verbIn); murmulloDentro.connect(m.inBus);
  const VOCES = Array.from({ length: 7 }, (_, i) => {
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = 120 + m.rnd() * 120;
    const env = gain(), pan = ctx.createStereoPanner(); pan.pan.value = (i / 6) * 1.4 - 0.7;
    const f1 = filt("bandpass", 600, 6), f2 = filt("bandpass", 1600, 8), g2 = gain(0.5);
    o.connect(f1); o.connect(f2); f2.connect(g2); f1.connect(env); g2.connect(env);
    env.connect(pan); pan.connect(murmulloLP);
    o.start();
    return { o, env, f1, f2, base: o.frequency.value, next: 0 };
  });
  const VOCALES = [[800, 1250], [450, 1900], [300, 2300], [500, 900], [350, 750]];
  let vocesActivas = 0;

  // Motores de los coches cercanos (5 voces que se reparten entre los más próximos)
  const MOTORES = Array.from({ length: 5 }, () => {
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = 40;
    const lp = filt("lowpass", 380, 2), g = gain(), pan = ctx.createStereoPanner();
    const rueda = gain(); loop("pink", filt("bandpass", 900, 0.6), rueda).connect(g);
    o.connect(lp); lp.connect(g); g.connect(pan); pan.connect(m.outBus);
    o.start();
    return { o, lp, g, rueda, pan, car: null };
  });

  // La moto de Iñaki (sim/inaki.js): un scooter de 125 de los de toda la vida.
  // Explosiones del motor = tren de pulsos (sierra) muy filtrado + soplido del escape
  // (ruido rosa en banda) + un poco de "carraca" de la transmisión. Se nota al pasar,
  // pero sin tapar la calle.
  const motoIn = (() => {
    const o1 = ctx.createOscillator(); o1.type = "sawtooth"; o1.frequency.value = 30;
    const o2 = ctx.createOscillator(); o2.type = "sawtooth"; o2.frequency.value = 30.4;   // dos casi iguales: el "tembleque" natural
    const oG = gain(0.5);
    const body = filt("lowpass", 420, 1.2), cuerpo = filt("peaking", 180, 1.5); cuerpo.gain.value = 5;
    const escape = gain(0); loop("pink", filt("bandpass", 650, 1.1), escape);
    const g = gain(), pan = ctx.createStereoPanner(), lp = filt("lowpass", 2200, 0.7);
    o1.connect(oG); o2.connect(oG); oG.connect(cuerpo); cuerpo.connect(body); body.connect(lp); escape.connect(lp);
    lp.connect(g); g.connect(pan); pan.connect(m.outBus);
    const send = gain(0.25); g.connect(send); send.connect(m.verbIn);
    o1.start(); o2.start();
    return { o1, o2, body, escape, lp, g, pan, lastV: 0, petardo: 3 };
  })();

  // Grillos: un tono agudo que tiembla a 30 Hz y canta a ratos
  const grillos = gain();
  for (const [f, rate, p] of [[4300, 2.3, -0.5], [4650, 1.7, 0.6]]) {
    const o = ctx.createOscillator(); o.frequency.value = f;
    const am = gain(0), trem = ctx.createOscillator(), tremG = gain(0.5), ritmo = ctx.createOscillator(), ritmoG = gain(0.5);
    const off = ctx.createConstantSource(); off.offset.value = 0.5;
    trem.type = "square"; trem.frequency.value = 30; ritmo.type = "square"; ritmo.frequency.value = rate;
    const am2 = gain(0), off2 = ctx.createConstantSource(); off2.offset.value = 0.5;
    trem.connect(tremG); tremG.connect(am.gain); off.connect(am.gain);
    ritmo.connect(ritmoG); ritmoG.connect(am2.gain); off2.connect(am2.gain);
    const pan = ctx.createStereoPanner(); pan.pan.value = p;
    const suave = filt("bandpass", f, 4);          // quita los chasquidos de los cortes
    o.connect(am); am.connect(am2); am2.connect(suave); suave.connect(pan); pan.connect(grillos);
    for (const n of [o, trem, ritmo, off, off2]) n.start();
  }
  grillos.connect(m.outBus);

  // Olas contra el muelle (El Port): ruido grave que sube y baja como el mar
  const olas = gain();
  loop("brown", filt("lowpass", 520), filt("highpass", 60), olas).connect(m.outBus);
  olas.connect(m.verbIn);
  // Agua corriendo (la acequia, las fuentes): ruido agudo que borbotea
  const agua = gain(), aguaBP = filt("bandpass", 2400, 0.9);
  loop("pink", aguaBP, filt("highpass", 900), agua).connect(m.outBus);

  // Nevera / zumbido de casa
  const nevera = gain();
  for (const [f, a] of [[50, 1], [100, 0.5], [150, 0.15]]) { const o = ctx.createOscillator(); o.frequency.value = f; const g = gain(a); o.connect(g); g.connect(nevera); o.start(); }
  nevera.connect(m.inBus);

  /* ---------- Estado ---------- */
  let senseT = 0, ultimaHora = -1;
  let S = null;                          // lo que hay alrededor (se recalcula cada medio segundo)
  const timers = {};
  let guitarra = { t: 0, paso: 0 };

  // ¿Qué hay alrededor? (densidad de gente, bares, plazas, hora...)
  function sense(world, me) {
    const h = hourOf(world), luz = daylightAt(h);
    const fuera = (me.area || STREET) === STREET;
    const x = me.x, y = me.y;
    let gente = 0, interior = null;
    if (fuera) {
      for (const list of [world.walkers, world.locals, world.npcs]) for (const e of list) {
        if ((e.area || STREET) !== STREET || e.present === false) continue;
        const d = Math.hypot(e.x - x, e.y - y) / T;
        if (d < 18) gente += 1 / (1 + (d / 5) ** 2);
      }
    } else {
      interior = getInterior(bidOf(me.area));
      for (const list of [world.locals, world.npcs]) for (const e of list) if (e.area === me.area && e.present !== false) gente += 1;
      for (const id in world.players) if (world.players[id] !== me && world.players[id].area === me.area) gente += 1;
    }
    const i = Math.floor(x / T), j = Math.floor(y / T);
    const d = fuera ? districtAt(i, j) : null;
    return {
      h, luz, fuera, interior, gente,
      noche: h >= 23 || h < 6.5, madrugada: h >= 1.5 && h < 6.5,
      estilo: d ? d.style : "", barrio: d ? d.id : "",
      bar: near(BARS, x, y), bares: countNear(BARS, x, y, 12),
      terraza: near(TERRAZAS, x, y), musico: near(MUSICOS, x, y),
      mercado: near(MARKET, x, y), iglesia: near(CHURCH, x, y),
      parque: near(PARKS, x, y), plaza: near(PLAZAS, x, y), solar: near(SOLARS, x, y),
      tienda: near(SHOPS, x, y), avenida: fuera ? distAvenida(x, y) : 99,
      fuente: near(FUENTES, x, y), sur: ROWS_PX - y,
    };
  }

  // Tráfico según la hora: hora punta por la mañana y por la tarde, casi nada de madrugada
  const trafico = h => h < 6 ? 0.25 : h < 8 ? 0.5 + (h - 6) * 0.25 : h < 21 ? 1 : h < 24 ? 0.8 - (h - 21) * 0.15 : 0.3;
  // Gente por la calle según la hora (los bares aguantan hasta tarde)
  const animo = h => h < 6.5 ? 0.25 : h < 9 ? 0.6 : h < 14 ? 1 : h < 16.5 ? 0.75 : h < 22 ? 1 : 0.55;

  // Un punto al azar alrededor del jugador (para sucesos "por ahí")
  const alrededor = (me, dmin, dmax) => {
    const a = m.rnd() * Math.PI * 2, d = (dmin + m.rnd() * (dmax - dmin)) * T;
    return { x: me.x + Math.cos(a) * d, y: me.y + Math.sin(a) * d };
  };
  const cercaDe = (p, rad) => ({ x: p.x + (m.rnd() - 0.5) * rad * T * 2, y: p.y + (m.rnd() - 0.5) * rad * T * 2 });

  // Suceso aleatorio con "porMinuto" de media (proceso de Poisson)
  const toca = (name, porMinuto, dt) => {
    if (porMinuto <= 0) return false;
    if (timers[name] == null) timers[name] = (-Math.log(1 - m.rnd()) * 60) / porMinuto;
    timers[name] -= dt;
    if (timers[name] > 0) return false;
    timers[name] = (-Math.log(1 - m.rnd()) * 60) / porMinuto;
    return true;
  };

  function update(world, me, dt) {
    senseT -= dt;
    if (!S || senseT <= 0) { S = sense(world, me); senseT = 0.5; }
    const { fuera, luz, h } = S;
    const tr = trafico(h), an = animo(h);
    const now = ctx.currentTime;

    /* ---- Capas ---- */
    set(rumor.gain, (0.025 + 0.06 * tr) * (fuera ? 1 : 0.8));
    set(avenida.gain, fuera ? 0.32 * tr / (1 + (S.avenida / 5) ** 2) : 0.05 * tr);

    // Murmullo: cuánta gente hay cerca, con la animación de la hora; bares y terrazas
    // mantienen la noche viva; el mercado, las mañanas.
    let charla;
    if (fuera) {
      const bares = S.bares * (h >= 19 || h < 2 ? 1.6 : 0.8);
      const terraza = S.terraza.d < 10 ? (1 - S.terraza.d / 10) * 2.5 : 0;
      const mercado = h >= 7.5 && h < 14.5 && S.mercado.d < 16 ? (1 - S.mercado.d / 16) * 6 : 0;
      charla = S.gente * an * 0.55 + bares + terraza * (S.noche ? 0.4 : 1) + mercado;
    } else {
      const k = S.interior && S.interior.kind;
      charla = k === "hogar" ? 0 : S.gente * (k === "bar" || k === "pub" || k === "cocteleria" ? 1.6 : k === "disco" ? 1.1 : k === "mercat" ? 2 : 0.7);
    }
    charla = clamp(charla, 0, 9);
    vocesActivas = Math.round(clamp(charla * 0.9, 0, VOCES.length));
    set(murmulloFuera.gain, fuera ? clamp(0.03 + charla * 0.025, 0, 0.26) : 0.02);
    set(murmulloDentro.gain, fuera ? 0 : clamp(charla * 0.03, 0, 0.22));
    // sílabas de cada voz
    VOCES.forEach((v, i) => {
      while (v.next < now + 0.12) {
        const t = Math.max(v.next, now);
        if (i >= vocesActivas) { v.next = t + 0.5; v.env.gain.setTargetAtTime(0, t, 0.05); break; }
        if (m.rnd() < 0.12) { v.next = t + 0.3 + m.rnd() * 0.9; v.env.gain.setTargetAtTime(0, t, 0.04); continue; }   // pausa
        const d = 0.09 + m.rnd() * 0.15, [a, b] = VOCALES[Math.floor(m.rnd() * VOCALES.length)];
        v.f1.frequency.setTargetAtTime(a, t, 0.02); v.f2.frequency.setTargetAtTime(b, t, 0.02);
        v.o.frequency.setTargetAtTime(v.base * (0.85 + m.rnd() * 0.35), t, 0.04);
        v.env.gain.setTargetAtTime(0.5 + m.rnd() * 0.5, t, 0.02);
        v.env.gain.setTargetAtTime(0.05, t + d * 0.75, 0.03);
        v.next = t + d;
      }
    });

    // Motores: los coches más cercanos, cada uno en su sitio
    const coches = [];
    if (fuera) for (const c of world.cars) {
      if (c.hidden > 0 || c.kind === "rider") continue;   // la moto de Iñaki suena aparte
      const s = m.spatial(c.x, c.y, 3.5, 26);
      if (s) coches.push({ c, s });
    }
    coches.sort((a, b) => a.s.d - b.s.d);
    const top = coches.slice(0, MOTORES.length);
    const libres = MOTORES.filter(v => !top.some(k => k.c.id === v.car));
    for (const k of top) if (!MOTORES.some(v => v.car === k.c.id)) { const v = libres.shift(); if (v) v.car = k.c.id; }
    for (const v of MOTORES) {
      const k = top.find(k => k.c.id === v.car);
      if (!k) { v.car = null; set(v.g.gain, 0, 0.15); continue; }
      const c = k.c, vel = clamp((c.v ?? c.speed ?? 60) / 100, 0, 1.2);
      const base = c.model === "bus" ? 38 : c.model === "van" ? 44 : 50;
      set(v.o.frequency, base + vel * 40, 0.15);
      set(v.lp.frequency, 260 + vel * 420, 0.15);
      set(v.rueda.gain, vel * 0.35, 0.15);
      set(v.g.gain, k.s.gain * (0.06 + 0.14 * vel) * (c.model === "bus" ? 1.5 : c.model === "van" ? 1.15 : 1), 0.1);
      set(v.pan.pan, k.s.pan, 0.1);
    }

    // La moto de Iñaki: ralentí cuando para, sube de vueltas al arrancar
    {
      const c = world.cars.find(c => c.kind === "rider" && !(c.hidden > 0));
      const s = c && fuera && m.spatial(c.x, c.y, 3, 32);
      if (!s) set(motoIn.g.gain, 0, 0.3);
      else {
        const vel = clamp((c.v ?? c.speed) / 100, 0, 1.1);
        const acel = clamp(((c.v ?? 0) - motoIn.lastV) / Math.max(dt, 0.001) / 120, 0, 1);   // tirando de puño
        motoIn.lastV = c.v ?? 0;
        // ~1500 rpm al ralentí (25 Hz) hasta ~6500 con el variador estirado (~100 Hz)
        const f = 25 + vel * 62 + acel * 10 + (m.rnd() - 0.5) * 1.5;
        set(motoIn.o1.frequency, f, 0.25); set(motoIn.o2.frequency, f * 1.013, 0.25);
        set(motoIn.body.frequency, 260 + vel * 520 + acel * 200, 0.25);
        set(motoIn.lp.frequency, Math.min(s.cutoff, 1400 + vel * 1600), 0.25);
        set(motoIn.escape.gain, 0.12 + vel * 0.25 + acel * 0.2, 0.25);
        set(motoIn.g.gain, s.gain * (0.035 + 0.05 * vel + 0.03 * acel), 0.2);
        set(motoIn.pan.pan, s.pan, 0.15);
        // algún petardeo flojito al soltar gas (pocos y bajos)
        motoIn.petardo -= dt;
        if (motoIn.petardo <= 0 && vel > 0.4 && s.d < 12 && m.rnd() < 0.3) {
          m.burst(motoIn.lp, now, { type: "lowpass", freq: 500, gain: 0.25, decay: 0.04 });
          motoIn.petardo = 6 + m.rnd() * 8;
        } else if (motoIn.petardo <= 0) motoIn.petardo = 2;
      }
    }

    // Grillos: de noche en el jardín, los solares y los barrios tranquilos
    const verde = Math.max(S.parque.d < 18 ? 1 - S.parque.d / 18 : 0, S.solar.d < 12 ? 0.7 - S.solar.d / 18 : 0, S.estilo === "residencial" ? 0.4 : 0);
    set(grillos.gain, fuera ? clamp(verde * (1 - luz) * 0.05, 0, 0.05) : 0, 1);
    set(nevera.gain, !fuera && S.interior && S.interior.kind === "hogar" ? 0.012 : 0, 0.8);
    // El mar: en El Port y cerca del borde sur; va y viene como las olas
    const mar = fuera ? (S.barrio === "port" ? 1 : 0) * 0.6 + clamp(1 - S.sur / (16 * T), 0, 1) * 0.5 : 0;
    const ola = 0.6 + 0.4 * Math.sin(now * 0.55) * Math.sin(now * 0.21 + 1);
    set(olas.gain, clamp(mar, 0, 1) * 0.11 * ola, 0.6);
    // Agua: la acequia en toda La Sèquia (bajito) y las fuentes cuando estás cerca
    const fuente = S.fuente.d < 7 ? 1 - S.fuente.d / 7 : 0;
    set(agua.gain, fuera ? clamp((S.barrio === "sequia" ? 0.012 : 0) + fuente * 0.035, 0, 0.05) : 0, 0.8);
    aguaBP.frequency.setTargetAtTime(2000 + m.rnd() * 1400, now, 0.05);

    /* ---- Sucesos ---- */
    const noche = S.noche;
    const kInt = S.interior && S.interior.kind;
    // Perros a lo lejos (más de noche y en barrios obreros, solares y El Port)
    const perroK = ({ obrer: 1.5, residencial: 1.4, industrial: 2, eixample: 0.6, antic: 0.9 })[S.estilo] || 1;
    if (toca("perro", 1.1 * perroK * (noche ? 1.8 : 1), dt)) {
      const p = alrededor(me, 14, 38); fx.ladrido(m, p);
      if (m.rnd() < 0.35) setTimeout(() => fx.ladrido(m, alrededor(me, 18, 40)), 900 + m.rnd() * 1500);   // otro le contesta
    }
    // Paseantes con perro que pasan cerca
    if (fuera && toca("perroCerca", 2, dt)) {
      const w = world.walkers.find(w => w.dog && Math.hypot(w.x - me.x, w.y - me.y) < 12 * T);
      if (w) fx.ladrido(m, w, false, 1 + Math.floor(m.rnd() * 2));
    }
    // Motos y ciclomotores
    if (toca("moto", (noche ? 0.9 : 2.2) * (S.avenida < 12 ? 1.4 : 1) * tr, dt)) fx.moto(m, fuera ? 0.25 + m.rnd() * 0.45 : 0.3);
    // Bocinas lejanas (de día, más en hora punta)
    if (toca("bocina", 0.9 * tr * (S.avenida < 10 ? 1.5 : 1), dt)) fx.bocina(m, alrededor(me, 10, 30), m.rnd() < 0.15 ? "moto" : "coche");
    // Palomas en plazas, mercado e iglesia (de día)
    const plaza = Math.min(S.plaza.d, S.parque.d);
    if (luz > 0.3 && plaza < 16) {
      const p = plaza === S.plaza.d ? S.plaza.p : S.parque.p;
      if (toca("paloma", 5 * (1 - plaza / 16), dt)) fx.paloma(m, cercaDe(p, 5));
      if (toca("aleteo", 1.2 * (1 - plaza / 16), dt)) fx.aleteo(m, cercaDe(p, 5));
    }
    // Pájaros por la mañana y al atardecer
    const cantan = (h >= 6.5 && h < 11) || (h >= 18 && h < 20.5);
    if (cantan && toca("pajaro", S.parque.d < 16 ? 10 : S.estilo === "residencial" ? 5 : 2, dt)) fx.pajaro(m, alrededor(me, 3, 14));
    // Gaviotas y barcos en El Port (y alguna gaviota suelta por todo el barrio: el mar está ahí)
    if (luz > 0.2 && toca("gaviota", S.barrio === "port" ? 3 : 0.25, dt)) fx.gaviota(m, alrededor(me, 6, 30));
    if (toca("barco", S.barrio === "port" ? 0.35 : 0.04, dt)) fx.barco(m, { x: me.x + (m.rnd() - 0.5) * 40 * T, y: 125 * T });
    // Petardos (esto es València): más por la tarde y la noche, y en plazas y solares
    const tarde = h >= 17 || h < 1;
    const petardoK = (tarde ? 0.7 : 0.25) * (S.solar.d < 15 || S.plaza.d < 15 ? 1.8 : 1) * (S.madrugada ? 0.2 : 1);
    if (toca("petardo", petardoK, dt)) fx.petardo(m, alrededor(me, 6, 40), m.rnd() < 0.18);
    // Persianas al abrir (8-10 h) y al cerrar (20-22 h) las tiendas
    if (fuera && ((h >= 8 && h < 10) || (h >= 20 && h < 22)) && S.tienda.d < 14 && toca("persiana", 2.5, dt)) fx.persiana(m, cercaDe(S.tienda.p, 3));
    // Vasos y risas en terrazas y bares
    const terrazaCerca = fuera ? Math.min(S.terraza.d, S.bar.d) : (kInt === "bar" ? 0 : 99);
    if (terrazaCerca < 9) {
      const p = !fuera ? alrededor(me, 1, 4) : S.terraza.d < S.bar.d ? S.terraza.p : S.bar.p;
      const k = !S.madrugada || S.bar.d < 9 ? 1 : 0.3;
      if (toca("vasos", 6 * k * (1 - terrazaCerca / 9), dt)) fx.vasos(m, fuera ? cercaDe(p, 2) : p);
      if (toca("risa", (h >= 20 || h < 2 ? 2.5 : 1) * k * (1 - terrazaCerca / 9), dt)) fx.risa(m, fuera ? cercaDe(p, 2) : p);
    }
    // El mercado por la mañana: pregones y cajas
    if (h >= 7.5 && h < 14.5 && S.mercado.d < 18) {
      const k = 1 - S.mercado.d / 18;
      if (toca("pregon", 5 * k, dt)) fx.pregon(m, cercaDe(S.mercado.p, 6));
      if (toca("caja", 3 * k, dt)) fx.caja(m, cercaDe(S.mercado.p, 6));
    }
    // Lo propio de cada barrio
    const dia = h >= 8 && h < 20;
    if (fuera && S.barrio === "port") {
      if (toca("metal", dia ? 2.5 : 0.6, dt)) fx.metal(m, alrededor(me, 6, 28));
      if (dia && toca("pitido", 0.9, dt)) fx.pitido(m, alrededor(me, 8, 26));
    }
    if (fuera && S.barrio === "eixample" && h >= 7.5 && h < 22 && toca("timbre", 1.6 * tr, dt)) fx.timbre(m, alrededor(me, 2, 12));
    if (fuera && S.barrio === "vella" && ((h >= 18 && h < 21.5) || (h >= 7 && h < 9)) && toca("vencejo", 5, dt)) fx.vencejo(m, alrededor(me, 4, 18));
    if (fuera && S.barrio === "vicent" && h >= 9 && h < 23.5) {
      if (toca("radio", 1, dt)) fx.radio(m, alrededor(me, 3, 12));
      if (toca("vecina", 0.5, dt)) fx.grito(m, alrededor(me, 5, 20), 230 + m.rnd() * 60);   // "¡Paaaco, a ceeenar!"
    }
    if (fuera && S.barrio === "sequia" && h >= 10 && h < 21 && toca("crios", 1.6 * an, dt)) {
      const p = alrededor(me, 6, 22);
      fx.grito(m, p, 330 + m.rnd() * 90);
      if (m.rnd() < 0.5) setTimeout(() => fx.risa(m, cercaDe(p, 2)), 500);
    }
    if (fuera && S.barrio === "teatre") {
      if (h >= 11 && h < 24 && toca("ensayo", 1.3, dt)) fx.ensayo(m, alrededor(me, 5, 20));
      if ((h >= 21 || h < 1) && toca("aplauso", 0.5, dt)) fx.aplauso(m, alrededor(me, 10, 30));
    }

    // Ambulancia lejana
    if (toca("sirena", 0.06, dt)) fx.sirena(m, alrededor(me, 35, 60));

    // Músico callejero (de 10 a 22 h)
    if (fuera && h >= 10 && h < 22 && S.musico.d < 26) {
      guitarra.t -= dt;
      if (guitarra.t <= 0) {
        const acorde = GUITARRA[Math.floor(guitarra.paso / 12) % 4], n = guitarra.paso % 12;
        fx.punteo(m, S.musico.p, acorde[n % 6] + (n >= 6 && n % 6 === 3 ? 12 : 0), n % 6 === 0 ? 1.2 : 0.8);
        guitarra.paso++;
        guitarra.t = (n % 3 === 2 ? 0.36 : 0.18);
      }
    }

    // Campanas de Sant Roc: un toque cada hora y repique a las 12 y a las 19
    const hEntera = Math.floor(h);
    if (hEntera !== ultimaHora) {
      const primera = ultimaHora < 0;
      ultimaHora = hEntera;
      if (!primera && hEntera >= 8 && hEntera <= 22 && S.iglesia.p) {
        const p = S.iglesia.p;
        if (hEntera === 12 || hEntera === 19) {
          const notas = [69, 67, 65, 64, 69, 67, 65, 64, 69, 64, 69, 57];
          notas.forEach((n, k) => setTimeout(() => fx.campana(m, p, n, 0.7), k * 330));
        } else {
          fx.campana(m, p, 57, 1);
          setTimeout(() => fx.campana(m, p, 53, 1), 1600);
        }
      }
    }
  }

  return { update, get estado() { return S; } };
}
