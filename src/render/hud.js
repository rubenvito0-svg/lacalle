/* =====================================================================
   HUD "NEÓN DE BARRIO" (Canvas 2D, encima del mundo)
   Misma estética que el menú de inicio: Bungee con degradado naranja-rosa,
   firmas en Permanent Marker turquesa, paneles oscuros inclinados.

   Todo flota sobre el mundo (ya no hay barra superior):
     - arriba a la izquierda: ficha del jugador (nombre, dinero, reputación, calor)
     - arriba en el centro: reloj con el arco del sol, día y patrulla
     - a la izquierda: lo que tienes en marcha (encargo, pedidos, deudas, manta)
     - abajo a la izquierda: la mochila por huecos
     - a la derecha, bajo el minimapa: avisos que entran y salen
     - en el centro: carteles grandes (nuevo día, cae la noche)
     - abajo: el diálogo, con opciones 1-6
   Es solo dibujo: los avisos salen de comparar el jugador entre fotogramas,
   así que valen igual en local que en online.
   ===================================================================== */
import { TACTIL, aTactil } from "../ajustes.js";
import { INV_CAP, CACHEO_HEAT, RAMON_REP } from "../config.js";
import { dist } from "../util.js";
import { ITEMS } from "../data/economy.js";
import { npcById } from "../sim/world.js";
import { repTitle, invTotal, invCap, playerZone, nightNow, hourOf } from "../sim/player.js";
import { districtIdOf, hostileTo, repWith } from "../sim/gangs.js";
import { GANGS } from "../data/gangs.js";
import { dayOf, clockText } from "../sim/clock.js";
import { policeSees } from "../sim/police.js";
import { CHASE } from "../sim/persecucion.js";
import { streetPos } from "../sim/areas.js";
import { VIS, DISTRICTS } from "../data/map.js";
import { BARRIOS } from "../data/barrios.js";
import { missionObjective } from "../sim/missions.js";
import { secretObjective } from "../sim/secretas.js";
import { wrapText } from "./util.js";
import { drawDetencion } from "./detencion.js";
import { drawFundido } from "./fundido.js";
import { riding } from "../sim/transporte.js";
import { CIRCUITO } from "../data/transporte.js";
import { drawPhone } from "./movil.js";
import { unread } from "../sim/movil.js";

export const DISPLAY = `"Bungee", "Impact", "Arial Black", sans-serif`;
export const TAG = `"Permanent Marker", "Segoe Script", cursive`;
export const UI = `system-ui, "Segoe UI", sans-serif`;
export const NEON = { gold: "#ffe08a", amber: "#ffb347", orange: "#ff6a3d", pink: "#e8336b", cyan: "#2ef2dc",
  ink: "#f4ead8", dim: "rgba(244,234,216,.55)", panel: "rgba(18,11,20,.78)", panelHi: "rgba(30,17,32,.9)",
  green: "#7fe08a", red: "#ff5a5a", violet: "#c3a9ff", blue: "#5aa8ff" };

const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const back = t => { t = Math.min(1, Math.max(0, t)); const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const euros = n => { const s = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, "."); return (n < 0 ? "−" : "") + s + " €"; };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, "0")}`;

// Panel inclinado (como los botones del menú): k = cuánto se inclinan los lados
function skew(c, x, y, w, h, k = 10) {
  c.beginPath();
  c.moveTo(x + k, y); c.lineTo(x + w, y); c.lineTo(x + w - k, y + h); c.lineTo(x, y + h); c.closePath();
}
function panel(c, x, y, w, h, { k = 10, fill = NEON.panel, edge = null, glow = 0 } = {}) {
  c.save();
  c.shadowColor = "rgba(0,0,0,.55)"; c.shadowBlur = 14; c.shadowOffsetY = 4;
  skew(c, x, y, w, h, k); c.fillStyle = fill; c.fill();
  c.restore();
  if (edge) {
    c.save();
    if (glow) { c.shadowColor = edge; c.shadowBlur = glow; }
    skew(c, x, y, w, h, k); c.strokeStyle = edge; c.lineWidth = 1.5; c.stroke();
    c.restore();
  }
}
function hot(c, x0, x1) {   // degradado del título del menú, en horizontal
  const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, NEON.gold); g.addColorStop(0.4, NEON.amber); g.addColorStop(0.7, NEON.orange); g.addColorStop(1, NEON.pink);
  return g;
}
function hotV(c, y0, y1) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, NEON.gold); g.addColorStop(0.38, NEON.amber); g.addColorStop(0.62, NEON.orange); g.addColorStop(1, NEON.pink);
  return g;
}
// Texto con contorno oscuro (se lee sobre cualquier fondo)
function inked(c, text, x, y, fill, line = 3, edge = "rgba(10,5,10,.9)") {
  c.lineJoin = "round"; c.lineWidth = line; c.strokeStyle = edge; c.strokeText(text, x, y);
  c.fillStyle = fill; c.fillText(text, x, y);
}
// Tecla (keycap)
export function keycap(c, x, y, label, { h = 20, color = NEON.ink, bg = "rgba(244,234,216,.12)" } = {}) {
  c.font = `bold 11px ${UI}`;
  const w = Math.max(h, c.measureText(label).width + 10);
  c.fillStyle = "rgba(0,0,0,.45)"; c.beginPath(); c.roundRect(x, y + 2, w, h, 5); c.fill();
  c.fillStyle = bg; c.beginPath(); c.roundRect(x, y, w, h, 5); c.fill();
  c.strokeStyle = "rgba(244,234,216,.35)"; c.lineWidth = 1; c.stroke();
  c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(label, x + w / 2, y + h / 2 + 1);
  return w;
}

/* ---------- Iconos de mercancía (dibujados, sin imágenes) ---------- */
export function itemIcon(c, key, x, y, s, color) {
  c.save(); c.translate(x, y); c.scale(s / 20, s / 20);
  c.fillStyle = color; c.strokeStyle = "rgba(0,0,0,.55)"; c.lineWidth = 1.4; c.lineJoin = "round";
  const P = () => { c.fill(); c.stroke(); };
  switch (key) {
    case "maria":   // hoja de cinco puntas
      for (const a of [-1.15, -0.55, 0, 0.55, 1.15]) {
        c.save(); c.rotate(a); c.beginPath(); c.ellipse(0, -5, 2.6, a === 0 ? 7.5 : 6, 0, 0, Math.PI * 2); P(); c.restore();
      }
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 7); c.strokeStyle = "#3d6b2a"; c.lineWidth = 1.6; c.stroke(); break;
    case "hachis":  // tableta
      c.beginPath(); c.roundRect(-8, -5, 16, 10, 2); P();
      c.strokeStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.moveTo(-3, -5); c.lineTo(-3, 5); c.moveTo(3, -5); c.lineTo(3, 5); c.stroke(); break;
    case "pastillas":
      c.save(); c.rotate(-0.6); c.beginPath(); c.roundRect(-8, -3.5, 16, 7, 3.5); P();
      c.fillStyle = "#fff"; c.beginPath(); c.roundRect(0, -3.5, 8, 7, [0, 3.5, 3.5, 0]); c.fill(); c.stroke(); c.restore(); break;
    case "coca":    // bolsita con cierre
      c.beginPath(); c.moveTo(-6, -4); c.lineTo(6, -4); c.lineTo(7, 7); c.lineTo(-7, 7); c.closePath(); P();
      c.fillStyle = "#e8336b"; c.fillRect(-6, -7, 12, 3); c.strokeRect(-6, -7, 12, 3); break;
    case "tabaco":  // cartón
      c.beginPath(); c.rect(-9, -6, 18, 12); P();
      c.fillStyle = "#fff"; c.fillRect(-9, -2, 18, 4); c.fillStyle = "#c0392b"; c.fillRect(-3, -1.5, 6, 3); break;
    case "movil":
      c.beginPath(); c.roundRect(-5, -8.5, 10, 17, 2.5); P();
      c.fillStyle = "#123"; c.fillRect(-3.5, -6, 7, 10.5); c.fillStyle = "#fff"; c.fillRect(-1, 6, 2, 1); break;
    case "joyas":   // anillo con piedra
      c.beginPath(); c.arc(0, 2.5, 6, 0, Math.PI * 2); c.lineWidth = 3; c.strokeStyle = color; c.stroke();
      c.fillStyle = "#9ff"; c.beginPath(); c.moveTo(0, -9); c.lineTo(4, -5); c.lineTo(0, -2); c.lineTo(-4, -5); c.closePath();
      c.fill(); c.strokeStyle = "rgba(0,0,0,.5)"; c.lineWidth = 1; c.stroke(); break;
    case "perfume":
      c.beginPath(); c.roundRect(-6, -3, 12, 11, 3); P();
      c.fillStyle = "#333"; c.fillRect(-2, -7, 4, 4); c.fillStyle = "rgba(255,255,255,.5)"; c.fillRect(-4, -1, 2, 6); break;
    case "portatil":
      c.beginPath(); c.roundRect(-8, -7, 16, 10, 1.5); P();
      c.fillStyle = "#123"; c.fillRect(-6, -5.5, 12, 7);
      c.fillStyle = color; c.beginPath(); c.moveTo(-10, 4); c.lineTo(10, 4); c.lineTo(8, 7); c.lineTo(-8, 7); c.closePath(); P(); break;
    default:
      c.beginPath(); c.arc(0, 0, 6, 0, Math.PI * 2); P();
  }
  c.restore();
}

export function createHUD(canvas) {
  const ctx = canvas.getContext("2d");
  let time = 0;
  let prev = null;            // foto del jugador del fotograma anterior (para los avisos)
  let toasts = [];            // avisos de la derecha
  let banner = null;          // cartel grande del centro
  let barrioCard = null, lastBarrio = null;   // cartel con el nombre del barrio al entrar en él
  let money = null, moneyPop = 0, moneyDelta = null;
  const seen = new Map();     // clave de cada tarjeta "en marcha" → { born, max }
  const slotBorn = [];        // cuándo apareció cada hueco de la mochila
  let dlg = null;             // diálogo que se está mostrando (para animarlo)
  let optRects = [];
  let mouse = { x: -1, y: -1 };
  let invLift = 0;            // cuánto sube la mochila cuando hay diálogo

  canvas.addEventListener("mousemove", e => {
    const r = canvas.getBoundingClientRect();
    mouse = { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
  });
  canvas.addEventListener("mouseleave", () => { mouse = { x: -1, y: -1 }; });

  /* ---------- Avisos ---------- */
  function toast(text, { color = NEON.amber, icon = "!", sub = null, life = 3.6 } = {}) {
    // si ya hay uno igual, se refresca en vez de apilar
    const same = toasts.find(t => t.text === text && t.t < t.life - 0.5);
    if (same) { same.t = Math.min(same.t, 0.3); same.n = (same.n || 1) + 1; return; }
    toasts.unshift({ text, color, icon, sub, t: 0, life, y: null });
    if (toasts.length > 5) toasts.length = 5;
  }
  function showBanner(title, sub, color = NEON.amber) { banner = { title, sub, color, t: 0, life: 3.2 }; }

  // Compara con el fotograma anterior y lanza avisos de lo que ha cambiado
  function watch(world, p) {
    const sees = !p.dialog && policeSees(world, p);
    const now = {
      money: p.money, rep: p.rep, heatHigh: p.heat >= CACHEO_HEAT, sees,
      wanted: p.wanted ? p.wanted.kind : null, fichado: p.fichado > 0, jail: !!p.jail,
      orders: new Set((p.orders || []).map(o => o.id ?? `${o.npc}${o.item}`)),
      debts: new Set(Object.keys(p.debts || {})), job: p.job ? p.job.steps[p.job.step].text : null,
      full: invTotal(p) >= invCap(p), day: dayOf(world), night: nightNow(world), title: repTitle(p),
      gang: p.gang || null, turf: p.area === "street" || !p.area ? districtIdOf(p) : null,   // bandas (sim/gangs.js)
      msg: p.movil ? p.movil.seq || 0 : 0,   // mensajes del móvil (sim/movil.js)
    };
    if (money == null) money = p.money;
    if (prev) {
      const dm = now.money - prev.money;
      if (dm) { moneyPop = 1; moneyDelta = { v: dm, t: 0 }; }
      if (now.rep !== prev.rep) toast(`${now.rep > prev.rep ? "+" : ""}${now.rep - prev.rep} reputación`, { color: NEON.violet, icon: now.rep > prev.rep ? "▲" : "▼" });
      if (now.title !== prev.title) showBanner(now.title.toUpperCase(), "ahora en el barrio eres", NEON.violet);
      if (now.heatHigh && !prev.heatHigh) toast("Estás caliente", { color: NEON.red, icon: "🔥", sub: "si la patrulla te ve, te cachea" });
      if (!now.heatHigh && prev.heatHigh) toast("Ya te has enfriado", { color: NEON.cyan, icon: "❄" });
      if (now.sees && !prev.sees && !now.wanted) toast("La patrulla te está viendo", { color: NEON.blue, icon: "🚨", life: 2.6 });
      // Registros y persecuciones (sim/persecucion.js)
      if (now.wanted === "chase" && prev.wanted !== "chase") showBanner("¡PERSECUCIÓN!", "corre y escóndete", NEON.red);
      if (now.wanted === "stop" && !prev.wanted) toast("¡Alto! Te van a registrar", { color: NEON.blue, icon: "🚨", sub: "quieto y te cachean... o corre", life: 3.5 });
      if (!now.wanted && prev.wanted === "chase" && now.fichado) showBanner("¡ESQUINAZO!", "les has dado esquinazo", NEON.green);
      if (now.jail && !prev.jail) showBanner("AL CALABOZO", "a la sombra una temporada", NEON.blue);
      if (!now.jail && prev.jail) showBanner("¡LIBRE!", "otra vez en la calle", NEON.green);
      if (now.fichado && !prev.fichado && !now.wanted) toast("Te tienen fichado", { color: NEON.orange, icon: "👁", sub: "si otra patrulla te ve, va a por ti", life: 4.5 });
      if (now.msg > prev.msg && p.movil) {
        const x = [...p.movil.msgs].reverse().find(x => x.de !== p.id && !x.leido);
        if (x) toast(x.nombre, { color: x.color || NEON.cyan, icon: "📱", sub: `${x.text.slice(0, 46)}${x.text.length > 46 ? "…" : ""}  ·  Q para leer`, life: 5 });
      }
      if (!p.movil) for (const o of p.orders || []) if (!prev.orders.has(o.id ?? `${o.npc}${o.item}`)) {
        const n = npcById(world, o.npc);
        toast(`Mensaje de ${n ? n.name : "un cliente"}`, { color: NEON.cyan, icon: "✉", sub: `quiere ${o.qty} de ${ITEMS[o.item].name.toLowerCase()} · ${mmss(o.left)}`, life: 5 });
      }
      for (const id of now.debts) if (!prev.debts.has(id)) { const n = npcById(world, id); toast(`Le debes a ${n ? n.name : "alguien"}`, { color: NEON.orange, icon: "€" }); }
      if (now.job && now.job !== prev.job) toast(prev.job ? "Siguiente paso" : "Encargo nuevo", { color: NEON.gold, icon: "▶", sub: now.job, life: 4.5 });
      if (!now.job && prev.job) toast("Encargo cumplido", { color: NEON.green, icon: "✔" });
      if (now.full && !prev.full) toast("Mochila llena", { color: NEON.orange, icon: "▣" });
      if (now.gang !== prev.gang) {
        if (now.gang) showBanner(GANGS[now.gang].name.toUpperCase(), "ya eres de la banda", GANGS[now.gang].colors.accent);
        else showBanner("SIN BANDA", `has dejado ${GANGS[prev.gang].name}`, NEON.red);
      }
      if (now.turf && now.turf !== lastBarrio) {
        // al cruzar a otro barrio (no al salir de un local del mismo): su nombre y su lema
        if (lastBarrio) {
          const D = DISTRICTS.find(d => d.id === now.turf);
          if (D) barrioCard = { name: D.name, lema: (BARRIOS[D.id] || {}).lema || "", color: GANGS[D.id] ? GANGS[D.id].colors.accent : NEON.amber, t: 0, life: 4.2 };
        }
        lastBarrio = now.turf;
      }
      if (now.turf !== prev.turf && now.turf && GANGS[now.turf]) {
        const G = GANGS[now.turf];
        const sub = p.gang === now.turf ? "estás en casa" : hostileTo(p, now.turf) ? "zona rival: ojo con sus colores" : repWith(p, now.turf) >= 10 ? "aquí ya te conocen" : `líder: ${G.leader.name}`;
        toast(`Territorio de ${G.name}`, { color: G.colors.accent, icon: "⚑", sub, life: 3.5 });
      }
      if (now.day !== prev.day) showBanner(`DÍA ${now.day}`, "otro día en el barrio", NEON.amber);
      else if (now.night && !prev.night) showBanner("CAE LA NOCHE", "menos ojos, más fiesta", NEON.cyan);
      else if (!now.night && prev.night) showBanner("AMANECE", "la calle se despierta", NEON.gold);
    }
    prev = now;
  }

  /* ---------- Ficha del jugador (arriba a la izquierda) ---------- */
  function drawCard(world, p, dt) {
    const x = 16, y = 14, w = 312, h = 112;
    panel(ctx, x, y, w, h, { k: 12, edge: "rgba(255,106,61,.55)", glow: 8 });
    // franja de color del jugador
    const shirt = p.gang && GANGS[p.gang] ? GANGS[p.gang].colors.accent : (p.look && p.look.shirt) || NEON.cyan;   // con banda, su color
    ctx.save(); skew(ctx, x, y, w, h, 12); ctx.clip();
    ctx.fillStyle = shirt; ctx.globalAlpha = 0.9; ctx.fillRect(x, y, 5 + 12, h); ctx.globalAlpha = 1;
    ctx.restore();

    // nombre como firma de spray
    ctx.save();
    ctx.translate(x + 30, y + 22); ctx.rotate(-0.045);
    ctx.font = `20px ${TAG}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.shadowColor = NEON.cyan; ctx.shadowBlur = 10;
    inked(ctx, p.name || "Tú", 0, 0, NEON.cyan, 3, "#08302c");
    ctx.restore();

    // reputación: insignia a la derecha
    const title = repTitle(p).toUpperCase();
    ctx.font = `bold 11px ${UI}`;
    const repW = ctx.measureText(String(p.rep)).width;
    ctx.font = `11px ${DISPLAY}`;
    const tw = ctx.measureText(`★ ${title}`).width + repW + 28;
    const tx = x + w - tw - 18, ty = y + 11;
    skew(ctx, tx, ty, tw, 22, 6); ctx.fillStyle = "rgba(195,169,255,.16)"; ctx.fill();
    ctx.strokeStyle = "rgba(195,169,255,.6)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = NEON.violet; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(`★ ${title}`, tx + 9, ty + 12);
    ctx.font = `bold 11px ${UI}`; ctx.fillStyle = NEON.ink; ctx.textAlign = "right";
    ctx.fillText(String(p.rep), tx + tw - 9, ty + 12);

    // dinero: cuenta hacia el valor real, con "pop" al cambiar
    money += (p.money - money) * Math.min(1, dt * 7);
    if (Math.abs(p.money - money) < 0.5) money = p.money;
    moneyPop = Math.max(0, moneyPop - dt * 2.2);
    const sc = 1 + 0.22 * Math.sin(moneyPop * Math.PI) * moneyPop;
    const mtext = euros(money);
    ctx.save();
    ctx.translate(x + 30, y + 58); ctx.scale(sc, sc);
    ctx.font = `30px ${DISPLAY}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const mw = ctx.measureText(mtext).width;
    ctx.lineJoin = "round"; ctx.lineWidth = 5; ctx.strokeStyle = "#1b0f14"; ctx.strokeText(mtext, 0, 0);
    ctx.shadowColor = "rgba(255,110,60,.55)"; ctx.shadowBlur = 14;
    ctx.fillStyle = hotV(ctx, -15, 15); ctx.fillText(mtext, 0, 0);
    ctx.restore();
    // cifra que sale volando al ganar o perder
    if (moneyDelta) {
      moneyDelta.t += dt;
      const a = 1 - moneyDelta.t / 1.6;
      if (a <= 0) moneyDelta = null;
      else {
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.font = `14px ${DISPLAY}`; ctx.textAlign = "left";
        const up = moneyDelta.v > 0;
        inked(ctx, `${up ? "+" : "−"}${euros(Math.abs(moneyDelta.v))}`, x + 40 + mw * sc, y + 52 - ease(moneyDelta.t / 1.6) * 16,
          up ? NEON.green : NEON.red, 4);
        ctx.globalAlpha = 1;
      }
    }
    // encargos hechos (pequeño, a la derecha del dinero)
    ctx.font = `bold 10px ${UI}`; ctx.fillStyle = NEON.dim; ctx.textAlign = "right";
    ctx.fillText("ENCARGOS", x + w - 22, y + 50);
    ctx.font = `16px ${DISPLAY}`; ctx.fillStyle = NEON.green; ctx.fillText(String(p.jobsDone || 0), x + w - 22, y + 66);

    // calor: barra por tramos, con la marca del cacheo
    const hx = x + 30, hy = y + 86, hw = w - 64, segs = 14, gap = 3, sw = (hw - gap * (segs - 1)) / segs;
    const hot50 = p.heat >= CACHEO_HEAT;
    ctx.font = `10px ${DISPLAY}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = hot50 ? NEON.red : NEON.dim; ctx.fillText("CALOR", hx, hy - 4);
    if (hot50) {
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 8);
      ctx.font = `bold 10px ${UI}`; ctx.textAlign = "right"; ctx.fillStyle = NEON.red;
      ctx.fillText("¡TE PUEDEN CACHEAR!", hx + hw, hy - 4); ctx.globalAlpha = 1;
    } else {
      ctx.font = `bold 10px ${UI}`; ctx.textAlign = "right"; ctx.fillStyle = NEON.dim;
      ctx.fillText(`${Math.round(p.heat)}%`, hx + hw, hy - 4);
    }
    const filled = p.heat / 100 * segs;
    for (let i = 0; i < segs; i++) {
      const sx = hx + i * (sw + gap), f = Math.max(0, Math.min(1, filled - i));
      const k = i / (segs - 1);
      const col = k < 0.35 ? "#8fe06a" : k < 0.5 ? "#ffd34d" : k < 0.75 ? NEON.orange : NEON.red;
      skew(ctx, sx, hy, sw, 9, 3); ctx.fillStyle = "rgba(244,234,216,.1)"; ctx.fill();
      if (f > 0) {
        ctx.save(); if (hot50) { ctx.shadowColor = NEON.red; ctx.shadowBlur = 6 + 4 * Math.sin(time * 8); }
        ctx.globalAlpha = 0.35 + 0.65 * f; skew(ctx, sx, hy, sw, 9, 3); ctx.fillStyle = col; ctx.fill(); ctx.restore();
      }
    }
    const mx = hx + hw * CACHEO_HEAT / 100 - gap / 2;
    ctx.fillStyle = "rgba(244,234,216,.8)"; ctx.fillRect(mx, hy - 3, 1.5, 15);
  }

  /* ---------- Reloj (arriba en el centro) ---------- */
  function drawClock(world, p) {
    const cx = canvas.width / 2 + (TACTIL ? 34 : 0), y = 12, w = 210, h = 58;
    const night = nightNow(world), hr = hourOf(world);
    panel(ctx, cx - w / 2, y, w, h, { k: 12, edge: night ? "rgba(46,242,220,.5)" : "rgba(255,179,71,.55)", glow: 8 });
    // arco del sol: de 6:00 (izquierda) a 22:00 (derecha); de noche, la luna por el mismo arco
    const ax = cx - w / 2 + 44, ay = y + 40, R = 24;
    ctx.strokeStyle = "rgba(244,234,216,.2)"; ctx.lineWidth = 2; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.arc(ax, ay, R, Math.PI, 0); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "rgba(244,234,216,.25)"; ctx.fillRect(ax - R - 4, ay, R * 2 + 8, 1.5);
    const k = night ? ((hr - 22 + 24) % 24) / 8 : (hr - 6) / 16;   // 0 → 1 a lo largo del arco
    const ang = Math.PI + Math.max(0, Math.min(1, k)) * Math.PI;
    const sx = ax + Math.cos(ang) * R, sy = ay + Math.sin(ang) * R;
    ctx.save();
    if (night) {
      ctx.shadowColor = NEON.cyan; ctx.shadowBlur = 12; ctx.fillStyle = "#dff"; ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.fillStyle = "#1a1220"; ctx.beginPath(); ctx.arc(sx + 3.5, sy - 2.5, 6, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.shadowColor = NEON.amber; ctx.shadowBlur = 16; ctx.fillStyle = NEON.gold;
      ctx.beginPath(); ctx.arc(sx, sy, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = NEON.amber; ctx.lineWidth = 1.5; ctx.shadowBlur = 0;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + time * 0.6; ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * 9, sy + Math.sin(a) * 9); ctx.lineTo(sx + Math.cos(a) * 12, sy + Math.sin(a) * 12); ctx.stroke(); }
    }
    ctx.restore();
    // hora y día
    const tx = cx - w / 2 + 84;
    ctx.font = `26px ${DISPLAY}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const blink = Math.floor(time * 2) % 2 === 0;
    const [hh, mm] = clockText(world).split(":");
    ctx.lineWidth = 4; ctx.strokeStyle = "#1b0f14"; ctx.lineJoin = "round";
    const txt = `${hh}${blink ? ":" : " "}${mm}`;
    ctx.strokeText(txt, tx, y + 26);
    ctx.fillStyle = night ? NEON.cyan : hotV(ctx, y + 12, y + 40);
    ctx.save(); ctx.shadowColor = night ? NEON.cyan : NEON.orange; ctx.shadowBlur = 10; ctx.fillText(txt, tx, y + 26); ctx.restore();
    const part = hr < 6 ? "MADRUGADA" : hr < 12 ? "MAÑANA" : hr < 20 ? "TARDE" : "NOCHE";
    ctx.font = `10px ${DISPLAY}`; ctx.fillStyle = NEON.dim;
    ctx.fillText(`DÍA ${dayOf(world)} · ${part}`, tx + 1, y + 46);

    // chip de calle: visibilidad y patrulla
    const z = playerZone(p);
    let cop = null, best = Infinity;
    const sp = streetPos(p);
    for (const c of world.cars) { if (!c.police || c.hidden > 0) continue; const d = dist(c, sp); if (d < best) { best = d; cop = c; } }
    const sees = policeSees(world, p);
    let pt = "patrulla lejos", pc = NEON.dim;
    if (!cop) { pt = "sin patrulla en el barrio"; pc = NEON.green; }
    else if (sees) { pt = "¡LA PATRULLA TE VE!"; pc = Math.floor(time * 6) % 2 ? NEON.red : NEON.blue; }
    else if (best < 300) { pt = "patrulla cerca"; pc = NEON.amber; }
    const vis = z.inside ? "dentro: no te ven" : `visibilidad ${VIS[z.vis].label}`;
    const chip = `${vis}  ·  ${pt}`;
    ctx.font = `bold 11px ${UI}`;
    const cw = ctx.measureText(chip).width + 30, chy = y + h + 6;
    panel(ctx, cx - cw / 2, chy, cw, 20, { k: 6, fill: sees ? "rgba(40,10,20,.88)" : NEON.panel, edge: sees ? pc : null, glow: sees ? 12 : 0 });
    ctx.fillStyle = z.inside ? NEON.green : VIS[z.vis].color; ctx.beginPath(); ctx.arc(cx - cw / 2 + 14, chy + 10, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillStyle = NEON.ink; ctx.fillText(vis, cx - cw / 2 + 22, chy + 10.5);
    const vw = ctx.measureText(`${vis}  ·  `).width;
    ctx.fillStyle = pc; ctx.fillText(pt, cx - cw / 2 + 22 + vw, chy + 10.5);
    return sees;
  }

  /* ---------- En marcha: encargo, pedidos, deudas, manta (izquierda) ---------- */
  function tasks(world, p) {
    const out = [];
    const m = missionObjective(world, p);   // misión de la historia (sim/missions.js)
    if (m) out.push({ key: `m:${m.n}:${m.step}`, icon: "★", color: NEON.amber, title: `MISIÓN ${m.n}/${m.total} · ${m.title.toUpperCase()}`,
      text: aTactil(m.text), sub: aTactil(m.hint || ""), dots: m.steps > 1 ? [m.step, m.steps] : null, wrap: true });
    const sm = secretObjective(world, p);   // misión secreta (sim/secretas.js)
    if (sm) out.push({ key: `s:${sm.text}`, icon: "✦", color: "#ff9ad5", title: `SECRETA · ${sm.title.toUpperCase()}`, text: sm.text, sub: sm.hint, wrap: true });
    if (p.job) {
      const left = Math.ceil(p.job.limit - p.job.time);
      out.push({ key: "job:" + p.job.steps[p.job.step].text, icon: "▶", color: NEON.gold, title: "ENCARGO",
        text: p.job.steps[p.job.step].text, sub: left > 0 ? `propina si llegas en ${left} s` : "sin propina",
        left: Math.max(0, p.job.limit - p.job.time), max: p.job.limit });
    }
    for (const o of p.orders || []) {
      const n = npcById(world, o.npc), ready = p.inv[o.item] >= o.qty;
      out.push({ key: "o:" + (o.id ?? o.npc + o.item), icon: "✉", color: ready ? NEON.green : NEON.cyan, title: ready ? "PEDIDO · ¡LO TIENES!" : "PEDIDO",
        text: `${n ? n.name : "?"}: ${o.qty} ${ITEMS[o.item].name.toLowerCase()}`, sub: `${o.pay ? o.pay + " € · " : ""}${mmss(o.left)}`, left: o.left, glow: ready });
    }
    for (const id in p.debts || {}) {
      const d = p.debts[id], n = npcById(world, id);
      out.push({ key: "d:" + id, icon: "€", color: d.left < 30 ? NEON.red : NEON.orange, title: "DEUDA",
        text: `Debes ${d.owed} € a ${n ? n.name : "?"}`, sub: mmss(d.left), left: d.left, urgent: d.left < 30 });
    }
    if (p.manta) out.push({ key: "manta", icon: "▦", color: "#e0c28a", title: "MANTA MONTADA", text: `${p.manta.sold} vendidos · ${p.manta.cash} €`, sub: "no te alejes" });
    // Curros de la calle (sim/gigs.js)
    if (p.gig) out.push({ key: "gig", icon: "♪", color: "#e0b070", title: "CURRANDO", text: `+${p.gig.earned} € (${p.gig.n} veces)`, sub: "no te alejes del sitio" });
    if (p.delivery) out.push({ key: "del:" + p.delivery.bid, icon: "▶", color: p.delivery.left < 15 ? NEON.red : "#e0b070", title: "REPARTO",
      text: `Lleva la bolsa a ${p.delivery.name}`, sub: `${p.delivery.pay} € · ${mmss(p.delivery.left)}`, left: p.delivery.left, urgent: p.delivery.left < 15, wrap: true });
    // Carrera de motos y lo que vas montando (sim/transporte.js)
    if (p.carrera) {
      const c = p.carrera, n = CIRCUITO.length - 1, left = c.rival - c.t;
      out.push({ key: "carrera", icon: "»", color: "#ff8a2a", title: "CARRERA ILEGAL", text: c.i >= n ? "¡Vuelve a la salida!" : `Control ${c.i + 1} de ${n}`,
        sub: `${Math.floor(c.t)} s · El Rata hace ${c.rival} s · premio ${c.prize} €`, left: Math.max(0, left), max: c.rival, urgent: left < 8 });
    }
    const v = riding(p);
    if (v) {
      const st = [v.fuel != null ? `${v.vtype === "patin" ? "batería" : "gasolina"} ${Math.round(v.fuel)} %` : null, v.dmg > 0 ? `daños ${Math.round(v.dmg)} %` : null,
        v.vtype === "ciclo" && !p.casco ? "¡sin casco!" : null].filter(Boolean).join(" · ") || "en perfecto estado";
      out.push({ key: "veh:" + v.id, icon: "»", color: v.vtype === "valenbisi" ? "#ff6b6b" : "#9fd6ff", title: `EN ${v.name.toUpperCase()}`, text: st,
        sub: v.vtype === "valenbisi" ? "B: bajarte · déjala en una estación" : "B: bajarte y aparcar", urgent: (v.fuel != null && v.fuel < 15) || v.dmg >= 60 });
    }
    if (!out.length) out.push({ key: "hint", icon: "?", color: NEON.dim, title: "SIN ENCARGO", hint: true,
      text: p.rep >= RAMON_REP ? "Lola (kiosco) o Don Ramón (esquina)" : "Habla con Lola en el kiosco", sub: "o búscate la vida" });
    return out;
  }
  function drawTasks(world, p, top) {
    const list = tasks(world, p);
    const x = 16, w = 300;
    let y = top;
    const live = new Set();
    for (const t of list) {
      live.add(t.key);
      let s = seen.get(t.key);
      if (!s) { s = { born: time, max: t.max || t.left || 1 }; seen.set(t.key, s); }
      if (t.left != null && t.left > s.max) s.max = t.left;
      const a = ease((time - s.born) / 0.45);
      ctx.font = `bold 13px ${UI}`;
      const lines = t.wrap ? wrapText(ctx, t.text, w - 60).slice(0, 3) : [t.text];
      const ox = (1 - a) * -60, h = 34 + lines.length * 15 + (t.sub ? 0 : -10);
      ctx.globalAlpha = (t.hint ? 0.75 : 1) * a;
      const pulse = t.urgent ? 0.5 + 0.5 * Math.sin(time * 9) : 0;
      panel(ctx, x + ox, y, w, h, { k: 8, edge: t.glow || t.urgent ? t.color : null, glow: t.glow ? 10 : t.urgent ? 6 + 8 * pulse : 0 });
      // franja e icono
      ctx.save(); skew(ctx, x + ox, y, w, h, 8); ctx.clip();
      ctx.fillStyle = t.color; ctx.fillRect(x + ox, y, 34, h);
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(x + ox + 30, y, 4, h);
      // barra de tiempo por abajo
      if (t.left != null) {
        const f = Math.max(0, Math.min(1, t.left / s.max));
        ctx.fillStyle = "rgba(244,234,216,.1)"; ctx.fillRect(x + ox + 34, y + h - 3, w - 34, 3);
        ctx.fillStyle = t.color; ctx.fillRect(x + ox + 34, y + h - 3, (w - 34) * f, 3);
      }
      ctx.restore();
      ctx.font = `15px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#1b0f14";
      ctx.fillText(t.icon, x + ox + 19, y + h / 2 + 1);
      ctx.textAlign = "left";
      ctx.font = `9px ${DISPLAY}`; ctx.fillStyle = t.color; ctx.fillText(t.title, x + ox + 44, y + 11, w - 60 - (t.dots ? t.dots[1] * 12 : 0));
      ctx.font = `bold 13px ${UI}`; ctx.fillStyle = NEON.ink;
      lines.forEach((l, i) => ctx.fillText(l, x + ox + 44, y + 26 + i * 15, w - 56));
      if (t.sub) { ctx.font = `11px ${UI}`; ctx.fillStyle = NEON.dim; ctx.fillText(t.sub, x + ox + 44, y + 23 + lines.length * 15, w - 56); }
      if (t.dots) for (let i = 0; i < t.dots[1]; i++) {   // pasos: hecho / actual / pendiente
        ctx.fillStyle = i < t.dots[0] - 1 ? NEON.green : i === t.dots[0] - 1 ? t.color : "rgba(244,234,216,.2)";
        skew(ctx, x + ox + w - 22 - (t.dots[1] - 1 - i) * 12, y + 7, 8, 8, 2); ctx.fill();
      }
      if (time - s.born < 1.2 && t.key[0] === "m") {   // destello al cambiar de objetivo
        ctx.save(); ctx.globalAlpha = (1 - (time - s.born) / 1.2) * 0.8; ctx.shadowColor = t.color; ctx.shadowBlur = 18;
        skew(ctx, x + ox, y, w, h, 8); ctx.strokeStyle = t.color; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      }
      ctx.globalAlpha = 1;
      y += h + 6;
      if (y > canvas.height * 0.62) break;
    }
    for (const k of seen.keys()) if (!live.has(k)) seen.delete(k);
    return y;
  }

  /* ---------- Mochila (abajo a la izquierda) ---------- */
  function drawBag(p, dt, dialogUp) {
    const CAP = invCap(p);   // depende de la mochila que lleve (data/mochilas.js)
    const cell = CAP > 8 ? 36 : 44, gap = CAP > 8 ? 4 : 5, pad = 12;
    const w = pad * 2 + CAP * cell + (CAP - 1) * gap, h = 96;
    invLift += ((dialogUp ? 1 : 0) - invLift) * Math.min(1, dt * 8);
    const x = 16, y = canvas.height - h - 16 - invLift * (dlgH + 34);   // por encima de la etiqueta del nombre
    const used = invTotal(p), full = used >= CAP;
    panel(ctx, x, y, w, h, { k: 10, edge: full ? NEON.orange : "rgba(46,242,220,.35)", glow: full ? 6 + 6 * Math.sin(time * 5) : 4 });
    ctx.font = `12px ${DISPLAY}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillStyle = NEON.ink; ctx.fillText("MOCHILA", x + pad + 4, y + 15);
    ctx.font = `12px ${DISPLAY}`; ctx.textAlign = "right"; ctx.fillStyle = full ? NEON.orange : NEON.cyan;
    ctx.fillText(full ? `LLENA ${used}/${CAP}` : `${used}/${CAP}`, x + w - pad - 4, y + 15);
    // huecos: cada unidad ocupa lo que mida (el tabaco y los portátiles, dos)
    const units = [];
    for (const k of Object.keys(ITEMS)) for (let i = 0; i < (p.inv[k] || 0); i++) units.push(k);
    let slot = 0;
    const sy = y + 30;
    for (let i = 0; i < CAP; i++) {
      const sx = x + pad + i * (cell + gap);
      ctx.fillStyle = "rgba(244,234,216,.06)"; ctx.beginPath(); ctx.roundRect(sx, sy, cell, cell, 6); ctx.fill();
      ctx.strokeStyle = "rgba(244,234,216,.14)"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    }
    const names = {};
    for (const k of units) {
      const size = ITEMS[k].size;
      if (slot + size > CAP + 1) break;
      const id = `${slot}:${k}`;
      if (slotBorn[slot] == null || slotBorn[slot].id !== id) slotBorn[slot] = { id, t: time };
      const pop = back((time - slotBorn[slot].t) / 0.35);
      const sx = x + pad + slot * (cell + gap), cw = Math.min(size, CAP - slot) * cell + (Math.min(size, CAP - slot) - 1) * gap;
      ctx.save();
      ctx.translate(sx + cw / 2, sy + cell / 2); ctx.scale(pop, pop);
      const col = ITEMS[k].color;
      const g = ctx.createLinearGradient(0, -cell / 2, 0, cell / 2);
      g.addColorStop(0, "rgba(255,255,255,.16)"); g.addColorStop(1, "rgba(0,0,0,.25)");
      ctx.fillStyle = col; ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.roundRect(-cw / 2, -cell / 2, cw, cell, 6); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke();
      itemIcon(ctx, k, 0, -1, 26, col);
      ctx.restore();
      names[k] = (names[k] || 0) + 1;
      slot += size;
    }
    for (let i = slot; i < CAP; i++) slotBorn[i] = null;
    // leyenda: qué llevas
    const legend = Object.keys(names).map(k => `${ITEMS[k].name} ×${names[k]}${k === "coca" && p.cut > 0 ? ` (${p.cut} cortada)` : ""}`).join("  ·  ");
    ctx.font = `11px ${UI}`; ctx.textAlign = "left"; ctx.fillStyle = legend ? NEON.ink : NEON.dim;
    ctx.fillText(legend || "vacía: compra, manga o encuentra algo", x + pad + 2, y + h - 10, w - pad * 2);
  }

  /* ---------- Teclas (abajo a la derecha) ---------- */
  function drawKeys(alpha) {
    if (alpha <= 0.01 || TACTIL) return;   // en el móvil están los botones de la pantalla (input/tactil.js)
    const items = [["WASD", "moverse"], ["E", "usar"], ["Q", keysUnread ? `móvil (${keysUnread})` : "móvil"], ["B", "montar"], ["ESPACIO", "pegar"], ["C", "tomar"], ["M", "mapa"], ["V", "2D/3D"], ["F", "pantalla"], ["P", "pausa"]];
    ctx.globalAlpha = alpha * 0.85;
    let x = canvas.width - 16;
    const y = canvas.height - 32;
    for (let i = items.length - 1; i >= 0; i--) {
      const [k, l] = items[i];
      ctx.font = `11px ${UI}`;
      const lw = ctx.measureText(l).width;
      x -= lw; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      inked(ctx, l, x, y + 10, NEON.ink, 3);
      ctx.font = `bold 11px ${UI}`;
      const kw = Math.max(20, ctx.measureText(k).width + 10);
      x -= kw + 5; keycap(ctx, x, y, k); x -= 12;
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- Avisos (derecha, bajo el minimapa) ---------- */
  function drawToasts(dt, top) {
    let y = top;
    for (const t of toasts) {
      t.t += dt;
      const h = t.sub ? 44 : 32, w = 250;
      if (t.y == null) t.y = y;
      t.y += (y - t.y) * Math.min(1, dt * 10);
      const inA = ease(t.t / 0.35), outA = 1 - ease((t.t - (t.life - 0.4)) / 0.4);
      const a = Math.min(inA, outA);
      const x = canvas.width - 16 - w + (1 - inA) * 120 + (1 - outA) * 60;
      ctx.globalAlpha = Math.max(0, a);
      panel(ctx, x, t.y, w, h, { k: 8, edge: t.color, glow: 8 });
      ctx.save(); skew(ctx, x, t.y, w, h, 8); ctx.clip(); ctx.fillStyle = t.color; ctx.globalAlpha *= 0.9; ctx.fillRect(x, t.y, 30, h); ctx.restore();
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `14px ${UI}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#1b0f14";
      ctx.fillText(t.icon, x + 17, t.y + h / 2 + 1);
      ctx.textAlign = "left"; ctx.font = `bold 13px ${UI}`; ctx.fillStyle = NEON.ink;
      ctx.fillText(t.text + (t.n > 1 ? `  ×${t.n}` : ""), x + 40, t.y + (t.sub ? 15 : h / 2 + 1), w - 52);
      if (t.sub) { ctx.font = `11px ${UI}`; ctx.fillStyle = t.color; ctx.fillText(t.sub, x + 40, t.y + 31, w - 52); }
      ctx.globalAlpha = 1;
      y += h + 6;
    }
    toasts = toasts.filter(t => t.t < t.life);
  }

  /* ---------- Cartel grande del centro ---------- */
  function drawBanner(dt) {
    if (!banner) return;
    banner.t += dt;
    const { t, life } = banner;
    if (t > life) { banner = null; return; }
    const inA = back(t / 0.5), outA = 1 - ease((t - (life - 0.5)) / 0.5);
    const cx = canvas.width / 2, cy = canvas.height * 0.3;
    ctx.save();
    ctx.globalAlpha = Math.max(0, outA);
    // franja
    const bw = canvas.width * 0.7 * ease(t / 0.4);
    const g = ctx.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);
    g.addColorStop(0, "rgba(10,5,12,0)"); g.addColorStop(0.2, "rgba(10,5,12,.7)"); g.addColorStop(0.8, "rgba(10,5,12,.7)"); g.addColorStop(1, "rgba(10,5,12,0)");
    ctx.fillStyle = g; ctx.fillRect(cx - bw / 2, cy - 44, bw, 92);
    ctx.translate(cx, cy); ctx.scale(inA, inA); ctx.rotate(-0.02);
    ctx.font = `54px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(banner.title).width;
    ctx.lineJoin = "round"; ctx.lineWidth = 8; ctx.strokeStyle = "#1b0f14"; ctx.strokeText(banner.title, 0, 0);
    ctx.shadowColor = banner.color; ctx.shadowBlur = 24;
    ctx.fillStyle = banner.color === NEON.cyan || banner.color === NEON.violet ? banner.color : hotV(ctx, -27, 27);
    ctx.fillText(banner.title, 0, 0);
    ctx.shadowBlur = 0;
    ctx.font = `22px ${TAG}`; ctx.rotate(-0.06);
    inked(ctx, banner.sub, tw / 2 - 40, 38, NEON.cyan, 4, "#08302c");
    ctx.restore();
  }

  // Nombre del barrio abajo a la derecha, como en las pelis: entra deslizándose y se va
  function drawBarrio(dt, low) {
    if (!barrioCard) return;
    const B = barrioCard;
    B.t += dt;
    if (B.t > B.life) { barrioCard = null; return; }
    const a = Math.min(ease(B.t / 0.5), 1 - ease((B.t - (B.life - 0.7)) / 0.7));
    const x = canvas.width - 28 + (1 - ease(B.t / 0.6)) * 60, y = canvas.height - (low ? 250 : 92);
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.textAlign = "right"; ctx.textBaseline = "alphabetic";
    ctx.font = `38px ${DISPLAY}`;
    const tw = ctx.measureText(B.name.toUpperCase()).width;
    const g = ctx.createLinearGradient(x - tw - 80, 0, x + 10, 0);
    g.addColorStop(0, "rgba(10,5,12,0)"); g.addColorStop(0.35, "rgba(10,5,12,.6)"); g.addColorStop(1, "rgba(10,5,12,.75)");
    ctx.fillStyle = g; ctx.fillRect(x - tw - 80, y - 46, tw + 96, 76);
    ctx.fillStyle = B.color; ctx.fillRect(x + 6, y - 42, 4, 68);
    ctx.lineJoin = "round"; ctx.lineWidth = 7; ctx.strokeStyle = "#1b0f14"; ctx.strokeText(B.name.toUpperCase(), x - 4, y);
    ctx.shadowColor = B.color; ctx.shadowBlur = 18; ctx.fillStyle = B.color;
    ctx.fillText(B.name.toUpperCase(), x - 4, y);
    ctx.shadowBlur = 0;
    ctx.font = `19px ${TAG}`;
    ctx.translate(x - 6, y + 22); ctx.rotate(-0.03);
    inked(ctx, B.lema, 0, 0, "#f4ead8", 3, "#1b0f14");
    ctx.restore();
  }

  /* ---------- Persecución o registro (sim/persecucion.js) ---------- */
  function drawChase(world, p) {
    const w = p.wanted;
    const cx = canvas.width / 2, y = 104;
    if (p.jail) { drawJail(p, cx, y); return; }
    if (!w) {
      if (!(p.fichado > 0)) return;
      // fichado: chip pequeño bajo el reloj
      const txt = `👁 FICHADO · ${mmss(p.fichado)}`;
      ctx.font = `11px ${DISPLAY}`;
      const tw = ctx.measureText(txt).width + 28;
      panel(ctx, cx - tw / 2, y, tw, 22, { k: 6, edge: NEON.orange, glow: 6 });
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = NEON.orange;
      ctx.fillText(txt, cx, y + 12);
      return;
    }
    const flash = Math.floor(time * 6) % 2;
    const chase = w.kind === "chase";
    const pw = 360, ph = chase ? 74 : 54, x = cx - pw / 2;
    const edge = flash ? NEON.red : NEON.blue;
    panel(ctx, x, y, pw, ph, { k: 12, fill: "rgba(28,8,18,.9)", edge, glow: 14 });
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    // sirena: dos luces que se turnan
    for (const [i, c] of [[0, "#ff3b3b"], [1, "#3b7bff"]]) {
      ctx.save(); ctx.globalAlpha = (flash === i ? 1 : 0.25);
      ctx.shadowColor = c; ctx.shadowBlur = flash === i ? 16 : 0;
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + 28 + i * 16, y + 22, 6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.font = `20px ${DISPLAY}`;
    inked(ctx, chase ? "¡PERSECUCIÓN!" : "¡ALTO! REGISTRO", x + 62, y + 30, hot(ctx, x + 62, x + 280), 4);
    ctx.font = `bold 11px ${UI}`;
    if (!chase) {
      ctx.fillStyle = NEON.ink;
      ctx.fillText("Quieto y te cachean... o corre (desobediencia).", x + 26, y + 46);
      return;
    }
    const inside = (p.area || "street") !== "street";
    let st, sc;
    if (w.seen) { st = "¡TE VEN! CORRE"; sc = flash ? NEON.red : NEON.ink; }
    else if (inside && w.sawEnter) { st = "Te esperan en la puerta..."; sc = NEON.amber; }
    else if (inside) { st = "Escondido: no saben dónde estás"; sc = NEON.green; }
    else { st = "Te han perdido de vista"; sc = NEON.cyan; }
    ctx.fillStyle = NEON.dim; ctx.fillText(w.crime ? `por ${w.crime}` : "", x + 26, y + 46);
    ctx.textAlign = "right"; ctx.fillStyle = sc; ctx.fillText(st, x + pw - 22, y + 46);
    // barra: cuánto falta para darles esquinazo
    const bx = x + 26, by = y + 54, bw = pw - 140, bh = 8;
    const k = Math.min(1, w.lost / CHASE.loseT);
    ctx.fillStyle = "rgba(244,234,216,.12)"; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = NEON.green; ctx.fillRect(bx, by, bw * k, bh);
    ctx.strokeStyle = "rgba(244,234,216,.35)"; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.textAlign = "left"; ctx.font = `bold 10px ${UI}`; ctx.fillStyle = NEON.dim;
    ctx.fillText("DESPÍSTALOS", bx, by + 18);
    keycap(ctx, x + pw - 104, by - 4, "G");
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.font = `bold 10px ${UI}`; ctx.fillStyle = NEON.ink;
    ctx.fillText("tirar género", x + pw - 80, by + 8);
  }

  /* ---------- Calabozo (sim/jail.js) ---------- */
  function drawJail(p, cx, y) {
    const j = p.jail;
    const pw = 360, ph = 78, x = cx - pw / 2;
    panel(ctx, x, y, pw, ph, { k: 12, fill: "rgba(14,16,26,.92)", edge: NEON.blue, glow: 10 });
    // barrotes de adorno
    ctx.fillStyle = "rgba(90,168,255,.5)";
    for (let k = 0; k < 4; k++) ctx.fillRect(x + 24 + k * 7, y + 12, 3, 24);
    ctx.fillRect(x + 22, y + 12, 26, 3); ctx.fillRect(x + 22, y + 33, 26, 3);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.font = `20px ${DISPLAY}`;
    inked(ctx, "CALABOZO", x + 60, y + 32, hot(ctx, x + 60, x + 220), 4);
    const left = Math.max(0, j.left);
    const min = Math.round(left / 600 * 24 * 60), hh = Math.floor(min / 60), mm = min % 60;
    ctx.font = `16px ${DISPLAY}`; ctx.textAlign = "right"; ctx.fillStyle = NEON.ink;
    ctx.fillText(mmss(left), x + pw - 22, y + 30);
    ctx.font = `bold 11px ${UI}`; ctx.fillStyle = NEON.dim;
    ctx.fillText(`${hh ? hh + " h " : ""}${mm} min de juego`, x + pw - 22, y + 46);
    ctx.textAlign = "left";
    ctx.fillText(`por ${j.crime}`, x + 26, y + 46);
    const bx = x + 26, by = y + 54, bw = pw - 52, bh = 7;
    const k = 1 - left / Math.max(1, j.total);
    ctx.fillStyle = "rgba(244,234,216,.12)"; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = NEON.blue; ctx.fillRect(bx, by, bw * k, bh);
    ctx.font = `bold 10px ${UI}`; ctx.fillStyle = NEON.dim;
    ctx.fillText("Habla con los presos y el guardia · el catre, a la izquierda", bx, by + 19);
  }

  /* ---------- Bordes de la pantalla: calor alto o patrulla mirando ---------- */
  function drawEdges(p, sees) {
    const hotA = p.heat >= CACHEO_HEAT ? 0.18 + 0.12 * Math.sin(time * 4) : 0;
    const a = sees ? 0.35 : hotA;
    if (a <= 0) return;
    const col = sees ? (Math.floor(time * 6) % 2 ? "255,60,60" : "70,140,255") : "255,60,60";
    const W = canvas.width, H = canvas.height;
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  /* ---------- Diálogo ---------- */
  let dlgH = 0;
  function drawDialog(world, p, dt) {
    optRects = [];
    const d = p.dialog;
    if (!d) { if (dlg) dlg.closing = (dlg.closing || 0) + dt; if (dlg && dlg.closing > 0.2) dlg = null; if (!dlg) { dlgH = 0; return; } }
    const cur = d || dlg.d;
    const id = cur.speaker.name + "|" + cur.text + "|" + (cur.options ? cur.options.map(o => o.label).join("/") : "");
    if (d && (!dlg || dlg.id !== id)) dlg = { id, d, t: 0, fresh: !dlg || !!dlg.closing };
    dlg.t += dt;
    const outA = dlg.closing ? 1 - dlg.closing / 0.2 : 1;
    const inA = dlg.fresh ? ease(dlg.t / 0.3) : 1;
    const a = Math.min(inA, outA);
    // El móvil (sim/movil.js) se dibuja como un teléfono a la derecha (render/movil.js)
    if (cur.speaker.phone) { dlgH = 0; drawPhone(ctx, canvas.width, canvas.height, cur, p, { a, mouse, optRects, time, clock: clockText(world) }); return; }

    const W = canvas.width, bw = Math.min(900, W - 64), bx = (W - bw) / 2;
    const opts = cur.options || [];
    const cols = opts.length <= 1 ? 1 : opts.length <= 4 ? 2 : 3;
    const rows = Math.ceil(opts.length / cols);
    ctx.font = `16px ${UI}`;
    const lines = wrapText(ctx, aTactil(cur.text), bw - 56).slice(0, 6);
    const optH = 34, optGap = 8;
    const bh = 54 + lines.length * 22 + (opts.length ? 14 + rows * (optH + optGap) : 34) + 8;
    dlgH = bh;
    const by = canvas.height - bh - 16 + (1 - a) * 40;
    const col = cur.speaker.color || NEON.amber;

    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    // velo de abajo para que se lea
    const veil = ctx.createLinearGradient(0, by - 80, 0, canvas.height);
    veil.addColorStop(0, "rgba(8,4,10,0)"); veil.addColorStop(1, "rgba(8,4,10,.55)");
    ctx.fillStyle = veil; ctx.fillRect(0, by - 80, W, canvas.height - by + 80);
    panel(ctx, bx, by, bw, bh, { k: 16, fill: "rgba(16,9,18,.92)", edge: col, glow: 14 });
    // raya de neón arriba
    ctx.save(); skew(ctx, bx, by, bw, bh, 16); ctx.clip();
    const top = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    top.addColorStop(0, col); top.addColorStop(0.6, "rgba(232,51,107,.6)"); top.addColorStop(1, "rgba(232,51,107,0)");
    ctx.fillStyle = top; ctx.fillRect(bx, by, bw, 3);
    ctx.restore();

    // etiqueta con el nombre, saliendo del borde
    ctx.save();
    ctx.translate(bx + 34, by - 4); ctx.rotate(-0.035);
    ctx.font = `17px ${DISPLAY}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
    const nw = ctx.measureText(cur.speaker.name.toUpperCase()).width;
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
    skew(ctx, -12, -16, nw + 58, 32, 8); ctx.fillStyle = col; ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.arc(10, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1b0f14"; ctx.font = `12px ${DISPLAY}`; ctx.textAlign = "center"; ctx.fillText(cur.speaker.name[0].toUpperCase(), 10, 1);
    ctx.font = `17px ${DISPLAY}`; ctx.textAlign = "left"; ctx.fillText(cur.speaker.name.toUpperCase(), 28, 1);
    ctx.restore();

    // ayuda arriba a la derecha
    ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.font = `11px ${UI}`; ctx.fillStyle = NEON.dim;
    ctx.fillText(opts.length ? `1-${opts.length} o clic para elegir  ·  Esc: salir` : "", bx + bw - 26, by + 18);

    // texto, como si lo fuera diciendo
    const total = lines.join(" ").length, shown = Math.floor(dlg.t * 110);
    ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.font = `16px ${UI}`; ctx.fillStyle = NEON.ink;
    let left = shown;
    lines.forEach((l, i) => {
      if (left <= 0) return;
      const part = l.slice(0, left); left -= l.length + 1;
      ctx.fillText(part, bx + 32, by + 34 + i * 22);
    });
    const typed = shown >= total;

    // opciones en rejilla
    if (opts.length) {
      const oy0 = by + 40 + lines.length * 22 + 12;
      const ow = (bw - 64 - (cols - 1) * 12) / cols;
      opts.forEach((o, i) => {
        const r = Math.floor(i / cols), c = i % cols;
        const appear = ease((dlg.t - 0.12 - i * 0.05) / 0.25);
        const ox = bx + 30 + c * (ow + 12) - r * 4, oy = oy0 + r * (optH + optGap);
        optRects.push({ x: ox, y: oy, w: ow, h: optH });
        const hover = mouse.x >= ox && mouse.x <= ox + ow && mouse.y >= oy && mouse.y <= oy + optH;
        const lift = hover ? 4 : 0;
        ctx.globalAlpha = Math.max(0, a * appear);
        ctx.save(); ctx.translate((1 - appear) * 20 + lift, 0);
        skew(ctx, ox, oy, ow, optH, 9);
        if (hover) { ctx.fillStyle = hot(ctx, ox, ox + ow); ctx.shadowColor = NEON.pink; ctx.shadowBlur = 14; }
        else ctx.fillStyle = i === 0 ? "rgba(255,106,61,.16)" : "rgba(244,234,216,.07)";
        ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = hover ? "rgba(255,255,255,.6)" : i === 0 ? col : "rgba(244,234,216,.18)"; ctx.lineWidth = 1.2; ctx.stroke();
        // número
        ctx.fillStyle = hover ? "#1b0f14" : i === 0 ? col : "rgba(244,234,216,.85)";
        skew(ctx, ox + 6, oy + 6, 26, optH - 12, 5); ctx.fill();
        ctx.font = `13px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = hover ? "#fff" : "#1b0f14"; ctx.fillText(String(i + 1), ox + 19, oy + optH / 2 + 1);
        ctx.font = `bold 14px ${UI}`; ctx.textAlign = "left";
        ctx.fillStyle = hover ? "#fff" : NEON.ink;
        ctx.fillText(o.label, ox + 42, oy + optH / 2 + 1, ow - 54);
        if (i === 0 && !hover) { ctx.font = `bold 9px ${UI}`; ctx.textAlign = "right"; ctx.fillStyle = col; ctx.fillText("E", ox + ow - 14, oy + optH / 2 + 1); }
        ctx.restore();
      });
    } else {
      ctx.globalAlpha = Math.max(0, a) * (typed ? 0.55 + 0.45 * Math.sin(time * 5) : 0.3);
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      const kw = keycap(ctx, -999, -999, "E");   // medir
      ctx.font = `bold 12px ${UI}`; ctx.fillStyle = NEON.ink;
      const seguir = TACTIL ? "toca para seguir" : "seguir";
      ctx.fillText(seguir, bx + bw - 50, by + bh - 22);
      const tw = ctx.measureText(seguir).width;
      if (!TACTIL) keycap(ctx, bx + bw - 56 - tw - kw, by + bh - 32, "E");
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  let arrestClock = null;
  let keysUnread = 0;   // mensajes sin leer en el móvil (sale junto a la tecla Q)
  /* ---------- Interfaz pública ---------- */
  return {
    reset() { prev = null; toasts = []; banner = null; barrioCard = null; lastBarrio = null; money = null; moneyDelta = null; seen.clear(); slotBorn.length = 0; dlg = null; },
    update(dt) { time += dt; },
    toast, showBanner,
    // Dibuja todo el HUD; mapOpen: con el mapa completo solo quedan diálogo y avisos
    draw(world, p, dt, { mapOpen = false, miniBottom = 240 } = {}) {
      watch(world, p);
      // Detención: unos segundos de "película" (render/detencion.js) y nada más
      if (p.arrest) {
        const a = p.arrest, total = a.total || 6.5;
        if (!arrestClock || arrestClock.n !== a.n) arrestClock = { n: a.n, t0: time - Math.max(0, total - a.left) };
        // en online el servidor manda "left" a saltos: seguimos el reloj propio sin pasarnos
        const t = Math.min(total, Math.max(time - arrestClock.t0, total - a.left - 0.3));
        drawDetencion(ctx, canvas.width, canvas.height, p, t, total);
        return;
      }
      arrestClock = null;
      const dialogUp = !!p.dialog;
      keysUnread = unread(p);
      let sees = false;
      if (!mapOpen) {
        sees = (policeSees(world, p) || (p.wanted && p.wanted.seen)) && !p.dialog;
        drawEdges(p, sees);
        drawCard(world, p, dt);
        drawClock(world, p);
        drawTasks(world, p, 140);
        drawBag(p, dt, dialogUp);
        drawKeys(dialogUp ? 0 : 1);
        drawBanner(dt);
        drawBarrio(dt, dialogUp);
        drawChase(world, p);
      }
      drawToasts(dt, mapOpen ? 16 : miniBottom);
      drawFundido(ctx, canvas.width, canvas.height, p, dt);   // "Un rato después..." (render/fundido.js)
      drawDialog(world, p, dt);
    },
    optionAt(sx, sy) { return optRects.findIndex(o => sx >= o.x && sx <= o.x + o.w && sy >= o.y && sy <= o.y + o.h); },
  };
}
