/* =====================================================================
   CAPA DE INTERFAZ (Canvas 2D por encima del mundo)
   La comparten el render 2D y el 3D:
     - HUD y diálogos
     - etiquetas sobre el mundo (iconos, nombres, "E", textos flotantes)
   Cada render le pasa una "vista" que convierte posiciones del mundo en
   píxeles de pantalla:
     view.head(e)    → punto sobre la cabeza de una entidad
     view.foot(e)    → punto bajo sus pies
     view.point(x,y) → punto genérico (textos flotantes)
   ===================================================================== */
import { INV_CAP, CACHEO_HEAT, RAMON_REP } from "../config.js";
import { dist } from "../util.js";
import { VIS } from "../data/map.js";
import { ITEMS } from "../data/economy.js";
import { npcById, entityById } from "../sim/world.js";
import { repTitle, invTotal, playerZone, nightNow } from "../sim/player.js";
import { dayOf, clockText } from "../sim/clock.js";
import { policeSees } from "../sim/police.js";
import { jobTargetId } from "../sim/jobs.js";
import { canSellTo, sellsTo } from "../sim/trade.js";
import { getStash, stashDef, stashContents } from "../sim/stashes.js";
import { sameArea, interiorOf, streetPos, areaOfEntity } from "../sim/areas.js";
import { roundRect, wrapText } from "./util.js";
import { homeLabel, homeLabelColor, homeLines } from "./homeSigns.js";
import { createMapUI } from "./mapa/index.js";
import { createHUD, DISPLAY, keycap } from "./hud.js";
import { drawColocon } from "./colocon.js";
import { missionTarget } from "../sim/missions.js";
import { secretTarget } from "../sim/secretas.js";
import { carreraTarget } from "../sim/transporte.js";
import { gpsTarget } from "../sim/movil.js";
import { DOORS } from "../data/interiorgen.js";
import { hostileTo, isRival } from "../sim/gangs.js";
import { GANGS } from "../data/gangs.js";

export const HUD_H = 0;    // ya no hay barra superior: el HUD flota sobre el mundo (render/hud.js)

// ¿Qué icono lleva cada NPC encima para este jugador? ($ = encargo, € = compraventa)
export function npcIcon(n, target, p) {
  if (target === n) return ["!", "#ffd34d"];
  if (!p.job && (n.id === "lola" || (n.id === "ramon" && p.rep >= RAMON_REP))) return ["$", "#ffd34d"];
  if (n.gang && GANGS[n.gang]) return !p.job && !hostileTo(p, n.gang) && (!p.gang || p.gang === n.gang) ? ["$", GANGS[n.gang].colors.accent] : null;   // líder de banda
  if (canSellTo(n, p)) return ["€", "#7fe08a"];          // te compra algo que llevas
  if (sellsTo(n, p) && p.known[n.id]) return ["€", "#9fd6c0"];   // te vende (si ya lo conoces)
  return null;
}

// Textos cortos de pedidos y deudas para el HUD: [texto, color]
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, "0")}`;
export function dealsSummary(world, p) {
  const out = [];
  for (const o of p.orders || []) {
    const n = npcById(world, o.npc);
    const ready = p.inv[o.item] >= o.qty;
    out.push([`✉ ${n.name}: ${o.qty} ${ITEMS[o.item].name.toLowerCase()} (${mmss(o.left)})`, ready ? "#7fe08a" : "#9fd6c0"]);
  }
  if (p.manta) out.push([`Manta montada: ${p.manta.sold} vendidos, ${p.manta.cash} €`, "#c9b48a"]);
  if (p.gig) out.push([`Currando: +${p.gig.earned} €`, "#e0b070"]);
  if (p.delivery) out.push([`🛵 Reparto a ${p.delivery.name} (${mmss(p.delivery.left)})`, p.delivery.left < 15 ? "#ff6b6b" : "#e0b070"]);
  for (const id in p.debts || {}) {
    const d = p.debts[id];
    out.push([`Debes ${d.owed} € a ${npcById(world, id).name} (${mmss(d.left)})`, d.left < 30 ? "#ff6b6b" : "#ff8a6b"]);
  }
  return out;
}

// Sin encargo, guía hacia el objetivo de la misión de introducción (sim/missions.js)
export const jobTarget = (world, p) => { const id = jobTargetId(p); return id ? npcById(world, id) || entityById(world, id) : deliveryTarget(p) || carreraTarget(p) || missionTarget(world, p) || secretTarget(world, p) || gpsTarget(world, p); };
// Un reparto en marcha (sim/gigs.js) guía hacia la puerta de destino
const deliveryTarget = p => p.delivery ? DOORS[p.delivery.bid] || null : null;

// Hacia dónde guiar al jugador en SU zona: el objetivo si está con él; si está dentro
// de un local, la puerta de ese local; y si el jugador está dentro, la salida.
export function jobGuide(world, p) {
  const t = jobTarget(world, p);
  if (!t) return null;
  if (sameArea(t, p)) return t;
  const I = interiorOf(p);
  return I ? I.exit : streetPos(t);
}

export function createOverlay(canvas) {
  const ctx = canvas.getContext("2d");
  let floats = [];       // textos flotantes (solo visuales, no son estado del juego)
  let time = 0;          // reloj de animación
  let lastDt = 0;
  const hud = createHUD(canvas);   // dinero, calor, reloj, misión, mochila, avisos y diálogo: ver render/hud.js
  const map = createMapUI(canvas, { top: HUD_H });   // minimapa y mapa completo (tecla M): ver render/mapa/

  function drawBubble(x, y, text, bg, fg) {
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const w = Math.max(18, ctx.measureText(text).width + 10);
    ctx.fillStyle = bg; roundRect(ctx, x - w / 2, y - 9, w, 18, 5); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = fg; ctx.fillText(text, x, y + 1);
  }

  function smallLabel(x, y, text, color = "#fff") {
    ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "top";
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = "rgba(0,0,0,.6)"; roundRect(ctx, x - w / 2, y, w, 15, 4); ctx.fill();
    ctx.fillStyle = color; ctx.fillText(text, x, y + 2);
  }

  /* ---------- Bocadillos y vida (roces y peleas, ver sim/brawl.js) ---------- */
  const MOOD = {
    greet:  { bg: "#fffdf5", fg: "#1a1a1a", edge: "rgba(0,0,0,.45)" },
    insult: { bg: "#ffcf8a", fg: "#3a1a00", edge: "#b25a00" },
    fight:  { bg: "#ff6b5a", fg: "#ffffff", edge: "#7a1010" },
    help:   { bg: "#d6ecff", fg: "#10304a", edge: "#3a6a9a" },
    chat:   { bg: "#e9fffb", fg: "#0b2b2a", edge: "#4fe0d0" },   // lo que escriben los jugadores (sim/social.js)
  };
  function speechBubble(x, y, text, mood) {
    const m = MOOD[mood] || MOOD.greet;
    const loud = mood === "fight" || mood === "insult";
    ctx.font = `${loud ? "bold " : ""}12px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const w = Math.min(190, ctx.measureText(text).width + 14), h = 20;
    const bx = x - w / 2, by = y - h - 8;
    ctx.fillStyle = m.bg; ctx.strokeStyle = m.edge; ctx.lineWidth = loud ? 2 : 1;
    roundRect(ctx, bx, by, w, h, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 5, by + h - 1); ctx.lineTo(x + 1, y - 1); ctx.lineTo(x + 5, by + h - 1); ctx.closePath();
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 5, by + h); ctx.lineTo(x + 1, y - 1); ctx.lineTo(x + 5, by + h); ctx.stroke();
    ctx.fillStyle = m.fg; ctx.fillText(text, x, by + h / 2 + 1, w - 8);
  }
  function hpBar(x, y, hp) {
    const w = 30;
    ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
    ctx.fillStyle = hp > 50 ? "#7fe08a" : hp > 25 ? "#ffd34d" : "#ff6b6b";
    ctx.fillRect(x - w / 2, y, w * Math.max(0, hp) / 100, 4);
  }
  function drawSpeech(world, p, view) {
    const t = world.time, area = areaOfEntity(p), R = 520;
    const people = [world.walkers, world.locals, world.npcs, Object.values(world.players)];
    for (const list of people) for (const e of list) {
      if (e.x == null || areaOfEntity(e) !== area || Math.abs(e.x - p.x) > R || Math.abs(e.y - p.y) > R) continue;
      if ((e.kind === "npc" && !e.present) || e.off) continue;
      const a = e.act && e.act.until > t ? e.act : null;
      const h = view.head(e);
      // vida: solo mientras hay pelea o justo después de un golpe
      if (e.hp != null && e.hp < 100 && a && (a.type === "fight" || a.type === "punch" || a.type === "down" || (a.hurtAt && t - a.hurtAt < 3)))
        hpBar(h.x, h.y - 4, e.hp);
      if (a && a.type === "down") {   // estrellitas dando vueltas
        ctx.font = "13px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#ffe27a";
        for (let k = 0; k < 3; k++) { const ang = time * 4 + k * 2.1; ctx.fillText("✦", h.x + Math.cos(ang) * 12, h.y + 8 + Math.sin(ang) * 4); }
      }
      const s = e.say;
      if (s && s.until > t && (s.at == null || s.at <= t)) speechBubble(h.x, h.y - 6, s.text, s.mood);
    }
  }

  /* ---------- Etiquetas sobre el mundo ---------- */
  function drawLabels(world, p, view) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, HUD_H, canvas.width, canvas.height - HUD_H); ctx.clip();
    const target = jobTarget(world, p);

    // Iconos y nombres (solo cerca, para no saturar). Solo lo que está en tu zona.
    // Si alguien con icono está dentro de un local, el icono sale sobre su puerta.
    const inside = !!interiorOf(p);
    for (const n of world.npcs) {
      if (!n.present) continue;
      const here = sameArea(n, p);
      const icon = npcIcon(n, target, p);
      if (icon && (here || (!inside && dist(streetPos(n), p) < 400))) {
        const at = here ? n : streetPos(n);
        const h = view.head(at);
        drawBubble(h.x, h.y + Math.sin(time * 3 + n.x) * 2, icon[0], icon[1], "#1a1a1a");
      }
      if (here && dist(n, p) < 100) { const f = view.foot(n); smallLabel(f.x, f.y, n.name); }
    }

    // Nombre y contenido de los escondites cercanos
    for (const pt of world.stashPoints) {
      if (!sameArea(pt, p) || dist(pt, p) >= 80) continue;
      const s = getStash(world, pt.id, p.id);
      const def = stashDef(pt.id);
      const rent = s && def.access.type === "rent" ? (s.rentLeft > 0 ? ` · ${Math.ceil(s.rentLeft)} s` : " · impagado") : "";
      const f = view.foot(pt);
      smallLabel(f.x, f.y, s ? `${pt.name}: ${stashContents(s)}${rent}` : pt.name, "#f2e6c9");
    }

    // Carteles de las casas en venta (o ya compradas) cercanas: ver sim/properties.js
    for (const pt of world.homePoints || []) {
      if (pt.use !== "sign" || !sameArea(pt, p) || dist(pt, p) >= 110) continue;
      const f = view.foot(pt);
      smallLabel(f.x, f.y, homeLabel(pt, p), homeLabelColor(pt, p));
      // muy cerca: de quién es cada vivienda del portal
      if (dist(pt, p) < 60) homeLines(pt, p).forEach((l, i) => smallLabel(f.x, f.y + 17 * (i + 1), l.text, l.color));
    }

    // Bandas (sim/gangs.js): sus miembros cerca, con el color de la banda (en rojo si van a por ti),
    // y las paredes y esquinas de los encargos
    for (const l of world.locals) {
      if (!l.gang || !sameArea(l, p) || dist(l, p) >= 90) continue;
      const f = view.foot(l);
      smallLabel(f.x, f.y, l.name, hostileTo(p, l.gang) ? "#ff6b6b" : GANGS[l.gang].colors.accent);
    }
    // Trabajadoras de la noche y el chulo (sim/nocturnas.js): su nombre cuando estás cerca
    for (const l of world.locals) {
      if ((l.role !== "nocturna" && l.role !== "chulo") || l.off || !sameArea(l, p) || dist(l, p) >= 90) continue;
      const f = view.foot(l);
      smallLabel(f.x, f.y, l.name, l.role === "chulo" ? "#ff6b6b" : l.color);
    }
    // Iñaki en su moto azul (sim/inaki.js): su nombre cuando lo tienes cerca
    if (!inside) for (const c of world.cars) {
      if (c.kind !== "rider" || c.hidden > 0 || dist(c, p) >= 130) continue;
      const f = view.foot(c);
      smallLabel(f.x, f.y, `${c.name} · moto azul`, "#6fa8ff");
    }
    for (const s of world.gangSpots || []) {
      if (!sameArea(s, p)) continue;
      const d = dist(s, p);
      if (target === s && d < 500) { const h = view.head(s); drawBubble(h.x, h.y + Math.sin(time * 3) * 2, "!", "#ffd34d", "#1a1a1a"); }
      if (d >= 100 || (target !== s && !(s.type === "wall" && p.gang && isRival(p.gang, s.district)))) continue;
      const tag = world.graffiti && world.graffiti[s.id];
      const f = view.foot(s);
      smallLabel(f.x, f.y, tag && GANGS[tag.gang] ? `${s.name} · firma de ${GANGS[tag.gang].tag}` : s.name, tag && GANGS[tag.gang] ? GANGS[tag.gang].colors.accent : "#d8d0c4");
    }

    // Indicador "E" sobre lo que tienes a tu alcance
    const near = p.nearId && entityById(world, p.nearId);
    if (near && !p.dialog && p.status === "playing") {
      const hasIcon = near.kind === "npc" && npcIcon(near, target, p);
      const h = view.head(near);
      // tecla "E" que late un poco, como en el HUD
      const by = h.y - (hasIcon ? 30 : 12) + Math.sin(time * 5) * 1.5;
      ctx.save(); ctx.shadowColor = "#ffb347"; ctx.shadowBlur = 10;
      keycap(ctx, h.x - 11, by, "E", { h: 22, color: "#1b0f14", bg: "#ffe08a" });
      ctx.restore();
      // qué hay detrás de la puerta (o cómo se sale)
      if (near.kind === "door" || near.kind === "exit") {
        const f = view.foot(near);
        smallLabel(f.x, f.y, near.kind === "door" ? `Entrar: ${near.name}` : near.name, "#f2e6c9");
      } else if ((near.kind === "local" && !near.gang) || near.kind === "walker" || near.kind === "hspot" || (near.kind === "home" && near.use === "bed")) {
        const f = view.foot(near);
        smallLabel(f.x, f.y, near.name, "#d8d0c4");
      }
    }

    drawSpeech(world, p, view);

    // Textos flotantes (solo los de tu zona)
    // (salen con un pequeño rebote y se desvanecen subiendo, con contorno como el HUD)
    ctx.font = `15px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    const myArea = areaOfEntity(p);
    for (const f of floats) {
      if (f.area !== myArea) continue;
      const s = view.point(f.x, f.y);
      const y = s.y - f.rise;
      const pop = f.t < 0.25 ? 0.6 + 0.6 * f.t / 0.25 : 1 + 0.2 * Math.max(0, 1 - (f.t - 0.25) / 0.2);
      ctx.globalAlpha = Math.max(0, Math.min(1, (f.life - f.t) / 0.6));
      ctx.save(); ctx.translate(s.x, y); ctx.scale(pop, pop);
      ctx.lineWidth = 4; ctx.strokeStyle = "rgba(20,10,16,.85)"; ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ---------- Interfaz pública ---------- */
  return {
    reset() { floats = []; map.reset(); hud.reset(); },

    // Recoge los eventos que ha generado la simulación
    consume(events) {
      for (const e of events) {
        if (e.type === "float") floats.push({ x: e.x, y: e.y, area: e.area || "street", text: e.text, color: e.color, t: 0, life: 1.8, rise: 0 });
      }
    },

    // Animaciones puramente visuales (siguen aunque el mundo esté en pausa)
    update(dt) {
      time += dt; lastDt = dt; hud.update(dt);
      for (const f of floats) { f.t += dt; f.rise += 22 * dt; }
      floats = floats.filter(f => f.t < f.life);
    },

    clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); },
    drawLabels,
    drawUI(world, p) {
      const target = jobTarget(world, p);
      const area = { x: 0, y: HUD_H, w: canvas.width, h: canvas.height - HUD_H };
      if (p.arrest) { /* escena de la detención: sin mapa */ }
      else if (map.open) map.drawFull(world, p, target, area);
      else map.drawMini(world, p, target);
      if (!map.open && !p.arrest) drawColocon(ctx, canvas, p, lastDt, { dialogUp: !!p.dialog });   // bolsa y efectos (render/colocon.js)
      hud.draw(world, p, lastDt, { mapOpen: map.open, miniBottom: HUD_H + 240 });   // HUD, misión, avisos y diálogo
    },
    toggleMap() { map.toggle(); },
    get mapOpen() { return map.open; },

    // Coordenadas del evento de ratón → coordenadas del canvas (960×720)
    eventToCanvas(e) {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
    },
    optionAt(sx, sy) { return hud.optionAt(sx, sy); },
  };
}
