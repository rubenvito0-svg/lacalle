/* =====================================================================
   CONOS DE VISIÓN DE LA POLICÍA (comunes a la vista 2D y la 3D)
   Lo que dibujan sale de la misma regla que usa la simulación
   (sim/police.js: CONE, inCone, policeRange), así que lo que ves es
   exactamente lo que ven ellos:
     - un cono hacia delante con degradado y el borde en neón, más un
       círculo pequeño alrededor del coche (lo de al lado también lo ven)
     - el color cambia con la alerta:
         azul     patrullando tranquilos
         ámbar    vas caliente: si entras en el cono, te paran
         rojo     te están viendo
         rojo/azul (parpadeo) te persiguen: miran a todas partes (círculo entero)
     - los agentes a pie llevan su propio cono, más corto
   ===================================================================== */
import { CACHEO_HEAT } from "../config.js";
import { CONE, headingOf, inCone, policeRange, COP_SIGHT } from "../sim/police.js";
import { sightR } from "../sim/persecucion.js";
import { isInside } from "../sim/areas.js";

export const VISION_COLORS = { calm: "#4d8dff", hot: "#ffb347", sees: "#ff3b5c", chaseA: "#ff3b5c", chaseB: "#3b7bff" };

// Todos los conos que hay que dibujar cerca del jugador: { x, y, R, ang, full, color, state, near }
export function visionCones(world, p, time, near = e => true) {
  const out = [];
  if (!p || isInside(p)) return out;
  const R = policeRange(world, p);
  const flash = Math.floor(time * 5) % 2;
  const chasing = p.wanted && p.wanted.kind === "chase";
  const hot = p.heat >= CACHEO_HEAT || p.fichado > 0;
  const pick = (seen, chase) => chase ? (flash ? VISION_COLORS.chaseA : VISION_COLORS.chaseB)
    : seen ? VISION_COLORS.sees : hot ? VISION_COLORS.hot : VISION_COLORS.calm;
  for (const c of world.cars) {
    if (!c.police || c.hidden > 0 || !near(c, R)) continue;
    const chase = c.mode === "chase" && c.target === p.id;
    const r = chase ? sightR(world, p) : R;
    const seen = !chase && inCone(c, p, R);
    out.push({ x: c.x, y: c.y, R: r, ang: headingOf(c), full: chase, color: pick(seen, chase), state: chase ? "chase" : seen ? "sees" : hot ? "hot" : "calm", near: CONE.near });
  }
  for (const k of world.cops || []) {
    if (k.mode === "back" || k.mode === "boarding" || k.delay > 0 || !near(k, COP_SIGHT)) continue;
    const chase = k.mode === "chase" && chasing;
    const seen = inCone(k, p, COP_SIGHT);
    out.push({ x: k.x, y: k.y, R: COP_SIGHT, ang: headingOf(k), full: false, color: pick(seen, chase), state: chase ? "chase" : seen ? "sees" : "hot", near: CONE.near, cop: true });
  }
  return out;
}

// Dibuja la forma del cono (o el círculo) en un canvas 2D, centrado en (0,0) y mirando a +x.
// Se usa para la vista 2D y para la textura de la 3D (en blanco, y el color lo pone el material).
export function paintCone(ctx, R, color, { full = false, near = CONE.near, alpha = 1, time = 0, line = 2 } = {}) {
  const H = CONE.half;
  ctx.save();
  ctx.globalAlpha = alpha;
  const rgba = a => color.startsWith("#") ? hexA(color, a) : color;
  // relleno con degradado: fuerte cerca, se desvanece hacia el borde
  const g = ctx.createRadialGradient(0, 0, R * 0.05, 0, 0, R);
  const f = full ? 0.6 : 1;     // el círculo de persecución es enorme: más suave
  g.addColorStop(0, rgba(0.5 * f)); g.addColorStop(0.5, rgba(0.32 * f)); g.addColorStop(0.85, rgba(0.2 * f)); g.addColorStop(1, rgba(0.08 * f));
  ctx.fillStyle = g;
  ctx.beginPath();
  if (full) ctx.arc(0, 0, R, 0, Math.PI * 2);
  else { ctx.moveTo(0, 0); ctx.arc(0, 0, R, -H, H); ctx.closePath(); ctx.moveTo(R * near, 0); ctx.arc(0, 0, R * near, 0, Math.PI * 2); }
  ctx.fill();
  // anillos de "radar" muy suaves
  ctx.lineWidth = Math.max(1, line * 0.5);
  for (const k of [0.33, 0.66]) {
    ctx.strokeStyle = rgba(0.12);
    ctx.beginPath(); if (full) ctx.arc(0, 0, R * k, 0, Math.PI * 2); else ctx.arc(0, 0, R * k, -H, H); ctx.stroke();
  }
  // borde de neón: arco exterior brillante, lados que se apagan hacia fuera
  ctx.shadowColor = rgba(0.9); ctx.shadowBlur = line * 5;
  ctx.strokeStyle = rgba(0.95); ctx.lineWidth = line;
  ctx.beginPath(); if (full) ctx.arc(0, 0, R - line, 0, Math.PI * 2); else ctx.arc(0, 0, R - line, -H, H); ctx.stroke();
  if (!full) {
    ctx.shadowBlur = 0;
    for (const s of [-1, 1]) {
      const lg = ctx.createLinearGradient(0, 0, Math.cos(H) * R, s * Math.sin(H) * R);
      lg.addColorStop(0, rgba(0.05)); lg.addColorStop(1, rgba(0.7));
      ctx.strokeStyle = lg; ctx.lineWidth = line * 0.75;
      ctx.beginPath(); ctx.moveTo(Math.cos(H) * R * near, s * Math.sin(H) * R * near); ctx.lineTo(Math.cos(H) * (R - line), s * Math.sin(H) * (R - line)); ctx.stroke();
    }
    // el círculo pequeño de alrededor, en discontinua
    ctx.setLineDash([line * 3, line * 3]); ctx.strokeStyle = rgba(0.45); ctx.lineWidth = line * 0.6;
    ctx.beginPath(); ctx.arc(0, 0, R * near, H, Math.PI * 2 - H); ctx.stroke();
    ctx.setLineDash([]);
  }
  // barrido de radar que gira despacio dentro del cono
  if (time) {
    const span = full ? Math.PI * 2 : 2 * H;
    const a = (full ? 0 : -H) + ((time * 0.45) % 1) * span;
    const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    sg.addColorStop(0, rgba(0)); sg.addColorStop(0.7, rgba(0.16)); sg.addColorStop(1, rgba(0));
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 0.98, a - 0.12, a); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
