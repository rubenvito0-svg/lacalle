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
import { homeLabel, homeLabelColor } from "./homeSigns.js";
import { createMapUI } from "./mapa/index.js";
import { missionTarget } from "../sim/missions.js";
import { drawMissionPanel } from "./missionPanel.js";

export const HUD_H = 80;   // alto de la barra superior de interfaz

// ¿Qué icono lleva cada NPC encima para este jugador? ($ = encargo, € = compraventa)
export function npcIcon(n, target, p) {
  if (target === n) return ["!", "#ffd34d"];
  if (!p.job && (n.id === "lola" || (n.id === "ramon" && p.rep >= RAMON_REP))) return ["$", "#ffd34d"];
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
  for (const id in p.debts || {}) {
    const d = p.debts[id];
    out.push([`Debes ${d.owed} € a ${npcById(world, id).name} (${mmss(d.left)})`, d.left < 30 ? "#ff6b6b" : "#ff8a6b"]);
  }
  return out;
}

// Sin encargo, guía hacia el objetivo de la misión de introducción (sim/missions.js)
export const jobTarget = (world, p) => { const id = jobTargetId(p); return id ? npcById(world, id) : missionTarget(world, p); };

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
  let optRects = [];     // dónde están los botones del diálogo (para el clic)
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
      if (e.kind === "npc" && !e.present) continue;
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
    }

    // Indicador "E" sobre lo que tienes a tu alcance
    const near = p.nearId && entityById(world, p.nearId);
    if (near && !p.dialog && p.status === "playing") {
      const hasIcon = near.kind === "npc" && npcIcon(near, target, p);
      const h = view.head(near);
      drawBubble(h.x, h.y - (hasIcon ? 22 : 2), "E", "#ffffff", "#111");
      // qué hay detrás de la puerta (o cómo se sale)
      if (near.kind === "door" || near.kind === "exit") {
        const f = view.foot(near);
        smallLabel(f.x, f.y, near.kind === "door" ? `Entrar: ${near.name}` : near.name, "#f2e6c9");
      } else if (near.kind === "local" || near.kind === "walker" || near.kind === "hspot" || (near.kind === "home" && near.use === "bed")) {
        const f = view.foot(near);
        smallLabel(f.x, f.y, near.name, "#d8d0c4");
      }
    }

    drawSpeech(world, p, view);

    // Textos flotantes (solo los de tu zona)
    ctx.font = "bold 14px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const myArea = areaOfEntity(p);
    for (const f of floats) {
      if (f.area !== myArea) continue;
      const s = view.point(f.x, f.y);
      const y = s.y - f.rise;
      ctx.globalAlpha = Math.max(0, 1 - f.t / f.life);
      ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillText(f.text, s.x + 1, y + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.text, s.x, y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ---------- HUD ---------- */
  function drawHUD(world, p) {
    ctx.fillStyle = "#1e1b18"; ctx.fillRect(0, 0, canvas.width, HUD_H);
    ctx.fillStyle = "#332e28"; ctx.fillRect(0, HUD_H - 2, canvas.width, 2);
    ctx.textBaseline = "middle";

    // --- Línea 1: estadísticas, calor y objetivo
    let x = 14;
    const stat = (label, value, color, y = 16) => {
      ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#958b7e"; ctx.textAlign = "left";
      ctx.fillText(label, x, y); x += ctx.measureText(label).width + 6;
      ctx.font = "bold 15px system-ui, sans-serif"; ctx.fillStyle = color;
      ctx.fillText(value, x, y); x += ctx.measureText(value).width + 20;
    };
    stat("Dinero", `${p.money} €`, "#ffd34d");
    stat("Reputación", `${p.rep} · ${repTitle(p)}`, "#c3a9ff");
    stat("Encargos", `${p.jobsDone}`, "#7fe08a");

    ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#958b7e"; ctx.fillText("Calor", x, 16);
    x += ctx.measureText("Calor").width + 6;
    ctx.fillStyle = "#3a332c"; roundRect(ctx, x, 10, 90, 12, 4); ctx.fill();
    ctx.fillStyle = p.heat >= CACHEO_HEAT ? "#ff6b6b" : p.heat > 25 ? "#ffb04d" : "#8fbf6a";
    if (p.heat > 0.5) { roundRect(ctx, x, 10, 90 * p.heat / 100, 12, 4); ctx.fill(); }
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.beginPath();
    ctx.moveTo(x + 90 * CACHEO_HEAT / 100, 8); ctx.lineTo(x + 90 * CACHEO_HEAT / 100, 24); ctx.stroke();
    // Hora del día (de noche la droga se paga más, la patrulla ve menos y los pisos tienen gente)
    x += 110;
    const night = nightNow(world);
    ctx.font = "bold 15px system-ui, sans-serif"; ctx.fillStyle = night ? "#9fb6ff" : "#ffe08a"; ctx.textAlign = "left";
    ctx.fillText(`${night ? "☾" : "☀"} ${clockText(world)}`, x, 16);

    // A la derecha, el día de la partida (el juego es abierto: no hay objetivo final)
    ctx.textAlign = "right"; ctx.font = "bold 13px system-ui, sans-serif"; ctx.fillStyle = "#b9b0a3";
    ctx.fillText(`Día ${dayOf(world)}${night ? " · noche" : ""}`, canvas.width - 14, 16);

    // --- Línea 2: encargo actual y controles
    ctx.textAlign = "left"; ctx.font = "13px system-ui, sans-serif";
    const deals = dealsSummary(world, p);
    if (p.job) {
      const left = Math.ceil(p.job.limit - p.job.time);
      const main = `▶ ${p.job.steps[p.job.step].text}`;
      ctx.fillStyle = "#ffd34d"; ctx.fillText(main, 14, 40);
      const w = ctx.measureText(main).width;
      ctx.fillStyle = left > 0 ? "#b9b0a3" : "#d77";
      ctx.fillText(left > 0 ? `  ·  propina si llegas en ${left} s` : "  ·  sin propina", 14 + w, 40);
    } else if (!deals.length) {
      ctx.fillStyle = "#958b7e";
      ctx.fillText(p.rep >= RAMON_REP
        ? "Sin encargo: Lola (kiosco) o Don Ramón (esquina del cruce). O búscate la vida."
        : "Sin encargo: habla con Lola en el kiosco de la plaza. O búscate la vida.", 14, 40);
    }
    // Pedidos de clientes y deudas (a continuación, o en lugar de la pista si no hay encargo)
    if (deals.length) {
      ctx.font = "bold 13px system-ui, sans-serif";
      let dx = p.job ? 14 + ctx.measureText(`▶ ${p.job.steps[p.job.step].text}  ·  propina si llegas en 00 s`).width + 18 : 14;
      for (const [t, c] of deals) {
        if (dx > canvas.width * 0.62) break;
        ctx.fillStyle = c; ctx.fillText(t, dx, 40); dx += ctx.measureText(t).width + 16;
      }
    }
    ctx.textAlign = "right"; ctx.fillStyle = "#6b6359"; ctx.font = "12px system-ui, sans-serif";
    ctx.fillText("WASD · E/clic: usar · Espacio: pegar · M: mapa · V: vista 2D/3D · F: pantalla completa · R: reiniciar", canvas.width - 14, 40);

    // --- Línea 3: mochila, zona y patrulla
    x = 14;
    ctx.textAlign = "left"; ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#958b7e";
    ctx.fillText("Mochila", x, 64); x += ctx.measureText("Mochila").width + 6;
    ctx.font = "bold 13px system-ui, sans-serif"; ctx.fillStyle = invTotal(p) >= INV_CAP ? "#ff8a6b" : "#e6e6e6";
    const cap = `${invTotal(p)}/${INV_CAP}`; ctx.fillText(cap, x, 64); x += ctx.measureText(cap).width + 14;
    // Solo lo que llevas (hay muchas mercancías y no caben todas)
    const carried = Object.keys(ITEMS).filter(k => p.inv[k] > 0);
    if (!carried.length) {
      ctx.font = "13px system-ui, sans-serif"; ctx.fillStyle = "#6b6359";
      ctx.fillText("vacía", x, 64); x += ctx.measureText("vacía").width + 14;
    }
    for (const k of carried) {
      ctx.fillStyle = ITEMS[k].color; ctx.beginPath(); ctx.arc(x + 4, 64, 4, 0, Math.PI * 2); ctx.fill();
      x += 12;
      ctx.font = "13px system-ui, sans-serif"; ctx.fillStyle = "#e6e6e6";
      const t = `${ITEMS[k].name} ${p.inv[k]}${k === "coca" && p.cut > 0 ? ` (${p.cut} cortada)` : ""}`; ctx.fillText(t, x, 64); x += ctx.measureText(t).width + 12;
    }
    const z = playerZone(p);
    x += 10;
    ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#958b7e"; ctx.fillText("Zona", x, 64);
    x += ctx.measureText("Zona").width + 6;
    ctx.font = "bold 13px system-ui, sans-serif"; ctx.fillStyle = "#e6e6e6"; ctx.fillText(z.name, x, 64);
    x += ctx.measureText(z.name).width + 6;
    if (z.district) {
      ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#958b7e";
      const d = `(${z.district})`; ctx.fillText(d, x, 64); x += ctx.measureText(d).width + 6;
    }
    ctx.font = "13px system-ui, sans-serif"; ctx.fillStyle = VIS[z.vis].color;
    ctx.fillText(z.inside ? `· dentro, la patrulla no te ve` : `· visibilidad ${VIS[z.vis].label}`, x, 64);

    // La patrulla más cercana de las que están en el barrio
    let cop = null, best = Infinity;
    const sp = streetPos(p);   // si estás dentro, cuenta desde la puerta
    for (const c of world.cars) {
      if (!c.police || c.hidden > 0) continue;
      const d = dist(c, sp);
      if (d < best) { best = d; cop = c; }
    }
    let pText = "Patrulla: lejos", pCol = "#958b7e";
    if (!cop) { pText = "Patrulla: fuera del barrio"; pCol = "#7fe08a"; }
    else if (policeSees(world, p)) { pText = "Patrulla: te puede ver"; pCol = "#ff6b6b"; }
    else if (best < 300) { pText = "Patrulla: cerca"; pCol = "#ffb04d"; }
    ctx.textAlign = "right"; ctx.font = "bold 13px system-ui, sans-serif"; ctx.fillStyle = pCol;
    ctx.fillText(pText, canvas.width - 14, 64);
  }

  /* ---------- Diálogo y pantalla final ---------- */
  function drawDialog(p) {
    optRects = [];
    const dialog = p.dialog;
    if (!dialog) return;
    // Opciones: en una fila; si no caben, en dos (el cuadro crece hacia arriba)
    const bx = 40, bw = canvas.width - 80;
    const layout = [];
    if (dialog.options) {
      ctx.font = "bold 14px system-ui, sans-serif";
      let ox = bx + 20, row = 0;
      dialog.options.forEach((o, i) => {
        const label = `[${i + 1}] ${o.label}`;
        const w = ctx.measureText(label).width + 24;
        if (ox + w > bx + bw - 20 && ox > bx + 20) { row++; ox = bx + 20; }
        layout.push({ label, w, ox, row });
        ox += w + 10;
      });
    }
    const rows = layout.length ? layout[layout.length - 1].row + 1 : 1;
    ctx.font = "15px system-ui, sans-serif";
    const lines = wrapText(ctx, dialog.text, bw - 40).slice(0, 6);   // textos largos: el cuadro crece
    const bh = 150 + (rows - 1) * 34 + Math.max(0, lines.length - 3) * 20, by = canvas.height - bh - 16;
    const col = dialog.speaker.color;

    ctx.fillStyle = "rgba(22,19,16,.95)";
    roundRect(ctx, bx, by, bw, bh, 10); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();

    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(bx + 26, by + 26, 10, 0, Math.PI * 2); ctx.fill();
    ctx.font = "bold 16px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(dialog.speaker.name, bx + 44, by + 26);

    ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#7b7468"; ctx.textAlign = "right";
    ctx.fillText(dialog.options ? `1-${dialog.options.length} / clic: elegir · Esc: salir` : "E / Espacio / clic para continuar", bx + bw - 16, by + 26);

    ctx.textAlign = "left"; ctx.font = "15px system-ui, sans-serif"; ctx.fillStyle = "#ece6dc"; ctx.textBaseline = "top";
    lines.forEach((l, i) => ctx.fillText(l, bx + 20, by + 46 + i * 20));

    ctx.textBaseline = "middle";
    if (dialog.options) {
      layout.forEach(({ label, w, ox, row }, i) => {
        ctx.font = "bold 14px system-ui, sans-serif";
        const oy = by + bh - 38 - (rows - 1 - row) * 34;
        ctx.fillStyle = i === 0 ? col : "#3d3730";
        roundRect(ctx, ox, oy, w, 26, 6); ctx.fill();
        ctx.fillStyle = i === 0 ? "#141414" : "#eee";
        ctx.fillText(label, ox + 12, oy + 13);
        optRects.push({ x: ox, y: oy, w, h: 26 });
      });
    }
  }

  /* ---------- Interfaz pública ---------- */
  return {
    reset() { floats = []; map.reset(); },

    // Recoge los eventos que ha generado la simulación
    consume(events) {
      for (const e of events) {
        if (e.type === "float") floats.push({ x: e.x, y: e.y, area: e.area || "street", text: e.text, color: e.color, t: 0, life: 1.8, rise: 0 });
      }
    },

    // Animaciones puramente visuales (siguen aunque el mundo esté en pausa)
    update(dt) {
      time += dt;
      for (const f of floats) { f.t += dt; f.rise += 22 * dt; }
      floats = floats.filter(f => f.t < f.life);
    },

    clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); },
    drawLabels,
    drawUI(world, p) {
      const target = jobTarget(world, p);
      const area = { x: 0, y: HUD_H, w: canvas.width, h: canvas.height - HUD_H };
      if (map.open) map.drawFull(world, p, target, area);
      else map.drawMini(world, p, target);
      drawHUD(world, p);
      if (!map.open) drawMissionPanel(ctx, world, p, 14, HUD_H + 10);   // objetivo de la misión
      drawDialog(p);
    },
    toggleMap() { map.toggle(); },
    get mapOpen() { return map.open; },

    // Coordenadas del evento de ratón → coordenadas del canvas (960×720)
    eventToCanvas(e) {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height };
    },
    optionAt(sx, sy) { return optRects.findIndex(o => sx >= o.x && sx <= o.x + o.w && sy >= o.y && sy <= o.y + o.h); },
  };
}
