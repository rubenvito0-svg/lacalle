/* =====================================================================
   SONIDO DEL JUEGO (ambiente, pasos y peleas)
   Todo sale de código con WebAudio: no hay grabaciones ni derechos de nadie.

   Uso (main.js):
     const sonido = createSonido(stage);
     sonido.start()                              desde un clic o una tecla (el navegador lo exige)
     sonido.update(world, playerId, dt)          cada fotograma, ANTES de vaciar world.events

   Solo lee el mundo (como el render): funciona igual en local y en online.
     - pasos: según lo que se mueve el jugador y el suelo que pisa
     - peleas (sim/brawl.js): golpes (act.hurtAt), puñetazos al aire,
       caídas (act "down") y voces (say.mood: insult, fight, greet, help)
     - textos flotantes que suenan: "¡Piii!" (bocina), "¡Alto! ¡Policía!",
       "¡Al ladrón!", "¡Agua! ¡La Local!"
     - más sonidos desde la simulación: world.events.push({ type: "sound",
       name: "golpe" | "caida" | "insulto" | "grito" | "bocina" | "petardo" | ...,
       x, y, area })

   - persecuciones (sim/persecucion.js): música drill de tensión y sirena del zeta
     (persecucion.js), leyendo p.wanted y el evento { type: "chaseEnd" }

   Teclas (en partida): N silencia/activa el sonido, − y + bajan y suben el volumen.
   ===================================================================== */
import { T } from "../config.js";
import { STREET } from "../data/interiorgen.js";
import { tileAt } from "../sim/map.js";
import { ROAD, DIRT, GRASS } from "../data/map.js";
import { createMotor } from "./motor.js";
import { INAKI_HONK } from "../data/inaki.js";
import { createAmbiente } from "./ambiente.js";
import { createPersecucion } from "./persecucion.js";
import * as fx from "./efectos.js";
import { createLocales, beber, comer, mechero, vomito, piano } from "./locales.js";

const ZANCADA = 40;            // unidades del mundo entre paso y paso

// Lo que se puede pedir con { type: "sound", name }
const POR_NOMBRE = {
  golpe: (m, p) => fx.golpe(m, p), puñetazo: (m, p) => fx.golpe(m, p, 1.2), aire: fx.aire, caida: fx.caida,
  insulto: (m, p) => fx.insulto(m, p), grito: (m, p) => fx.grito(m, p), saludo: (m, p) => fx.saludo(m, p), risa: fx.risa,
  bocina: (m, p) => fx.bocina(m, p), sirena: fx.aviso, petardo: (m, p) => fx.petardo(m, p), traca: (m, p) => fx.petardo(m, p, true),
  beber, comer, mechero, vomito, piano: (m, p) => piano(m, p), pianoMal: (m, p) => piano(m, p, true),   // ocio (audio/locales.js)
  movil: (m, e) => fx.movilTono(m, e, e.tono || 0, e.modelo), vibra: fx.movilVibra, camara: fx.camara,   // el móvil (sim/movil.js)
  ladrido: (m, p) => fx.ladrido(m, p), moto: m => fx.moto(m, 0.6), paloma: fx.paloma, gaviota: fx.gaviota, persiana: fx.persiana, vasos: fx.vasos, campana: (m, p) => fx.campana(m, p),
};

export function createSonido(stage) {
  let m = null, amb = null, persec = null, locales = null, running = false;
  const pasos = { x: 0, y: 0, area: null, acc: 0, lado: 1 };
  const visto = new Map();     // id → { hurt, act, say } ya sonados

  /* ---------- Indicador de volumen (esquina) ---------- */
  const tag = document.createElement("div");
  tag.style.cssText = "position:absolute;left:50%;top:104px;transform:translateX(-50%);padding:6px 12px;border-radius:8px;background:rgba(0,0,0,.6);" +
    "color:#fff;font:600 14px system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .4s;z-index:20";
  (stage || document.body).appendChild(tag);
  let tagT = 0;
  const mostrar = () => {
    const v = Math.round(m.volume * 100);
    tag.textContent = m.muted ? "🔇 Sonido: no (N)" : `🔊 Sonido ${v} %  ${"▮".repeat(Math.round(v / 10))}${"▯".repeat(10 - Math.round(v / 10))}`;
    tag.style.opacity = "1";
    clearTimeout(tagT); tagT = setTimeout(() => { tag.style.opacity = "0"; }, 1600);
  };

  window.addEventListener("keydown", e => {
    if (!running || e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === "KeyN") { m.toggleMute(); mostrar(); }
    else if (["Minus", "NumpadSubtract", "Slash"].includes(e.code)) { m.setVolume(m.volume - 0.1); mostrar(); }
    else if (["Equal", "NumpadAdd", "BracketRight"].includes(e.code)) { m.setVolume(m.volume + 0.1); mostrar(); }
  });
  document.addEventListener("visibilitychange", () => {
    if (!m || !running) return;
    if (document.hidden) m.suspend(); else m.resume(0.5);
  });

  /* ---------- Pasos ---------- */
  function suelo(p) {
    if ((p.area || STREET) !== STREET) {
      const I = amb.estado && amb.estado.interior;
      return I && I.kind === "hogar" ? "madera" : "suelo";
    }
    const t = tileAt(Math.floor(p.x / T), Math.floor(p.y / T));
    return t === ROAD ? "asfalto" : t === DIRT ? "tierra" : t === GRASS ? "hierba" : "baldosa";
  }
  function actualizarPasos(p) {
    const area = p.area || STREET;
    const d = Math.hypot(p.x - pasos.x, p.y - pasos.y);
    if (area !== pasos.area || d > 3 * T) {          // entrar/salir de un local o reaparecer: sin paso
      Object.assign(pasos, { x: p.x, y: p.y, area, acc: ZANCADA * 0.6 });
      return;
    }
    pasos.x = p.x; pasos.y = p.y;
    if (d < 0.01) { pasos.acc = Math.min(pasos.acc, ZANCADA * 0.6); return; }   // al pararse, el siguiente paso sale enseguida
    pasos.acc += d;
    if (pasos.acc >= ZANCADA) {
      pasos.acc -= ZANCADA;
      pasos.lado = -pasos.lado;
      fx.paso(m, suelo(p), pasos.lado);
    }
  }

  /* ---------- Peleas y voces (lo que deja sim/brawl.js en cada persona) ---------- */
  const tonoDe = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0; return 110 + (Math.abs(h) % 130); };
  function peleas(world, me) {
    const area = me.area || STREET, wt = world.time;
    const revisar = e => {
      if (!e || (!e.act && !e.say)) return;
      if ((e.area || STREET) !== area) return;       // en otro sitio: no se oye
      if (Math.hypot(e.x - me.x, e.y - me.y) > 40 * T) return;
      const id = e.id || "?";
      let v = visto.get(id);
      if (!v) { v = { hurt: e.act && e.act.hurtAt, act: e.act && e.act.until, say: e.say && e.say.at }; visto.set(id, v); return; }
      const a = e.act;
      if (a && a.hurtAt != null && a.hurtAt !== v.hurt && a.hurtAt <= wt + 0.1) {
        v.hurt = a.hurtAt; fx.golpe(m, e, e === me ? 1.1 : 0.9);
      }
      if (a && a.until !== v.act) {
        v.act = a.until;
        if (a.type === "down") fx.caida(m, e);
        else if (a.type === "punch" && e === me) fx.aire(m, e);
      }
      const s = e.say;
      if (s && s.at !== v.say) {
        v.say = s.at;
        const f0 = tonoDe(id);
        if (s.mood === "insult" || s.mood === "fight") fx.insulto(m, e, f0);
        else if (s.mood === "help") fx.grito(m, e, f0 * 1.3);
        else if (s.mood === "greet" && m.rnd() < 0.6) fx.saludo(m, e, f0);
      }
    };
    for (const list of [world.walkers, world.locals, world.npcs]) for (const e of list) revisar(e);
    for (const id in world.players) revisar(world.players[id]);
    if (visto.size > 4000) visto.clear();
  }

  /* ---------- Eventos de la simulación ---------- */
  function eventos(world, me) {
    const area = me.area || STREET;
    for (const e of world.events) {
      if ((e.area || STREET) !== area) continue;
      if (e.type === "sound") { const f = POR_NOMBRE[e.name]; if (f) f(m, e); continue; }
      if (e.type !== "float" || typeof e.text !== "string") continue;
      const p = { x: e.x, y: e.y + 26 };
      if (e.text === "¡Piii!") fx.bocina(m, p, (world.cars.find(c => Math.hypot(c.x - p.x, c.y - p.y) < 40) || {}).model === "bus" ? "bus" : "coche");
      else if (INAKI_HONK.includes(e.text)) fx.bocina(m, p, "moto");   // Iñaki pitando con la moto
      else if (e.text.startsWith("¡Alto! ¡Policía")) fx.aviso(m, p);
      else if (e.text.startsWith("¡Al ladrón")) fx.grito(m, p);
      else if (e.text.startsWith("¡Agua!")) fx.grito(m, p, 260);
    }
  }

  // El navegador no deja sonar nada hasta que la persona toca algo. Si la partida arranca sola
  // (p. ej. al recargar tras una actualización de la web), el audio se queda dormido: lo
  // despertamos con el primer clic o tecla.
  function despertar() {
    if (!m || m.ctx.state === "running") return;
    const go = () => {
      if (!running || !m) return;
      m.resume(1.5);
      if (m.ctx.state === "running") quitar();
      else m.ctx.resume().then(() => { if (m.ctx.state === "running") quitar(); }).catch(() => {});
    };
    const quitar = () => { for (const ev of ["pointerdown", "keydown", "touchstart"]) window.removeEventListener(ev, go, true); };
    for (const ev of ["pointerdown", "keydown", "touchstart"]) window.addEventListener(ev, go, true);
  }

  return {
    get muted() { return m ? m.muted : localStorage.getItem("lacalle.sonido") === "no"; },
    // Para el menú de pausa (menu/pause.js)
    get volume() { return m ? m.volume : parseFloat(localStorage.getItem("lacalle.volumen") || "0.8"); },
    setVolume(v) {
      if (m) return m.setVolume(v);
      v = Math.max(0, Math.min(1, Math.round(v * 10) / 10)); localStorage.setItem("lacalle.volumen", String(v)); return v;
    },
    toggleMute() {
      if (m) return m.toggleMute();
      const muted = localStorage.getItem("lacalle.sonido") !== "no"; localStorage.setItem("lacalle.sonido", muted ? "no" : "si"); return muted;
    },
    // Desde un clic o una tecla (p. ej. al elegir en el menú)
    start() {
      try {
        if (!m) { m = createMotor(); amb = createAmbiente(m); persec = createPersecucion(m); locales = createLocales(m); }
        m.resume(2.5);
        running = true;
        despertar();
      } catch (err) { console.warn("Sin sonido:", err); }
    },
    stop() { running = false; if (m) m.suspend(); },
    update(world, playerId, dt) {
      if (!running || !m || !world) return;
      const me = world.players[playerId];
      if (!me) return;
      m.listener.x = me.x; m.listener.y = me.y; m.listener.area = me.area || STREET;
      m.setInside((me.area || STREET) !== STREET);
      try {
        amb.update(world, me, dt);
        locales.update(world, me, dt);   // música de pubs, coctelerías y discotecas (audio/locales.js)
        actualizarPasos(me);
        peleas(world, me);
        eventos(world, me);
        // Música de tensión y sirena en registros y persecuciones (persecucion.js)
        for (const e of world.events) {
          if (e.id !== me.id) continue;
          if (e.type === "chaseEnd") persec.end(e.how);
          else if (e.type === "arrest") persec.arrest();     // drill policiaco de la detención
          else if (e.type === "jailIn") persec.jailIn();     // portazo de la reja
        }
        persec.update(world, me, dt);
      } catch (err) { console.warn("[sonido]", err); }
    },
    // Para probar desde la consola: calle.sonido.play("traca")
    persecucion(estado) { if (persec) persec.test(estado); },   // "stop" | "chase" | "lost" | "escape" | "caught" | "arrest" | "jailIn" | "off"
    play(name, x, y) { if (m && POR_NOMBRE[name]) POR_NOMBRE[name](m, x != null ? { x, y } : { x: m.listener.x + 3 * T, y: m.listener.y }); },
  };
}
