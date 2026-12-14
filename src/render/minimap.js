/* =====================================================================
   MINIMAPA Y MAPA COMPLETO
   Una imagen pequeña del barrio (2 px por casilla) generada una sola vez.
   drawMinimap pinta un recorte alrededor del jugador en una esquina;
   drawFullMap pinta todo el barrio (tecla M) con calles y lugares clave.
   Solo muestra lo que un vecino sabría: personajes conocidos, tus
   escondites y el objetivo del encargo. La policía no aparece.
   ===================================================================== */
import { T, COLS, ROWS } from "../config.js";
import { GRID, ROAD, WALK, BUILD, PLAZA, TREE, WATER, PROP, DIRT, GRASS, MEDIAN, BUILDINGS, STREETS, BLOCKS, ZONES, CORE, DISTRICTS } from "../data/map.js";
import { getStash } from "../sim/stashes.js";
import { TRADERS } from "../data/economy.js";
import { streetPos } from "../sim/areas.js";
import { roundRect } from "./util.js";

const PX = 2;   // píxeles por casilla en la imagen base
const TILE_COLOR = {
  [ROAD]: "#45434a", [WALK]: "#9c968a", [BUILD]: "#7a6a58", [PLAZA]: "#cdbf9f", [TREE]: "#3f6b35",
  [WATER]: "#5a9fbf", [PROP]: "#6b6359", [DIRT]: "#a08762", [GRASS]: "#6f8f4a", [MEDIAN]: "#56703f",
};

let base = null;
function baseImage() {
  if (base) return base;
  base = document.createElement("canvas");
  base.width = COLS * PX; base.height = ROWS * PX;
  const g = base.getContext("2d");
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    g.fillStyle = TILE_COLOR[GRID[j][i]] || "#888";
    g.fillRect(i * PX, j * PX, PX, PX);
  }
  for (const b of BUILDINGS) {
    g.fillStyle = b.name ? "#9a7a58" : "#7a6a58";
    g.fillRect(b.x * PX, b.y * PX, b.w * PX, b.h * PX);
    g.fillStyle = "rgba(0,0,0,.25)";
    g.fillRect(b.x * PX, (b.y + b.h) * PX - 1, b.w * PX, 1);
  }
  // zonas poco vigiladas, en un tono frío
  g.fillStyle = "rgba(40,40,110,.28)";
  for (const z of ZONES) if (z.vis === "baja") g.fillRect(z.x * PX, z.y * PX, z.w * PX, z.h * PX);
  return base;
}

// Lugares que conviene ver en el mapa
// Todo se sitúa en la calle: quien está dentro de un local sale en su puerta
function markers(world, p, target) {
  const out = [];
  const at = (e, m) => { const s = streetPos(e); out.push({ ...m, x: s.x, y: s.y }); };
  for (const n of world.npcs) {
    // los contactos de compraventa solo salen cuando ya los conoces
    if (TRADERS.has(n.id) && !p.known[n.id] && n !== target) continue;
    const trader = TRADERS.has(n.id);
    at(n, { color: n === target ? "#ffd34d" : n.color, r: n === target ? 4 : trader ? 3.5 : 2.5, diamond: trader && n !== target });
  }
  for (const pt of world.stashPoints) {
    if (getStash(world, pt.id, p.id)) at(pt, { color: "#8fbf6a", r: 3, square: true });
  }
  // Casas: verde = en venta, azul = tuyas (ver sim/properties.js)
  for (const pt of world.homePoints || []) {
    if (pt.use !== "sign" || (!pt.forSale && pt.owner !== p.id)) continue;
    at(pt, { color: pt.forSale ? "#2e9d57" : "#4fc3f7", r: pt.forSale ? 2.5 : 3.5, house: true });
  }
  for (const q of Object.values(world.players)) {
    at(q, { color: q === p ? "#1fd6c4" : "#d6a21f", r: 4, ring: true });
  }
  return out;
}

function drawMarker(ctx, m, sx, sy) {
  ctx.fillStyle = m.color; ctx.strokeStyle = "#111"; ctx.lineWidth = 1;
  if (m.house) {   // casita: tejado y cuerpo
    ctx.beginPath(); ctx.moveTo(sx, sy - m.r * 1.5); ctx.lineTo(sx + m.r * 1.3, sy - m.r * 0.2); ctx.lineTo(sx + m.r, sy - m.r * 0.2);
    ctx.lineTo(sx + m.r, sy + m.r); ctx.lineTo(sx - m.r, sy + m.r); ctx.lineTo(sx - m.r, sy - m.r * 0.2); ctx.lineTo(sx - m.r * 1.3, sy - m.r * 0.2);
    ctx.closePath(); ctx.fill(); ctx.stroke(); return;
  }
  if (m.square) { ctx.fillRect(sx - m.r, sy - m.r, m.r * 2, m.r * 2); ctx.strokeRect(sx - m.r, sy - m.r, m.r * 2, m.r * 2); return; }
  if (m.diamond) {   // contacto de compraventa
    ctx.beginPath(); ctx.moveTo(sx, sy - m.r); ctx.lineTo(sx + m.r, sy); ctx.lineTo(sx, sy + m.r); ctx.lineTo(sx - m.r, sy); ctx.closePath();
    ctx.fill(); ctx.stroke(); return;
  }
  ctx.beginPath(); ctx.arc(sx, sy, m.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (m.ring) { ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(sx, sy, m.r + 2, 0, Math.PI * 2); ctx.stroke(); }
}

// Recorte alrededor del jugador. rect = {x, y, w, h} en píxeles del canvas; zoom = px de pantalla por casilla
export function drawMinimap(ctx, world, p, target, rect, zoom = 3) {
  const img = baseImage();
  const me = streetPos(p), goal = target && streetPos(target);   // posiciones vistas desde la calle
  const tilesW = rect.w / zoom, tilesH = rect.h / zoom;
  const cx = Math.max(tilesW / 2, Math.min(COLS - tilesW / 2, me.x / T));
  const cy = Math.max(tilesH / 2, Math.min(ROWS - tilesH / 2, me.y / T));
  const sx0 = cx - tilesW / 2, sy0 = cy - tilesH / 2;

  ctx.save();
  ctx.fillStyle = "rgba(20,17,14,.85)"; roundRect(ctx, rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6, 6); ctx.fill();
  ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.w, rect.h); ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, sx0 * PX, sy0 * PX, tilesW * PX, tilesH * PX, rect.x, rect.y, rect.w, rect.h);
  const toS = (x, y) => [rect.x + (x / T - sx0) * zoom, rect.y + (y / T - sy0) * zoom];
  for (const m of markers(world, p, target)) {
    const [sx, sy] = toS(m.x, m.y);
    if (sx < rect.x - 5 || sy < rect.y - 5 || sx > rect.x + rect.w + 5 || sy > rect.y + rect.h + 5) continue;
    drawMarker(ctx, m, sx, sy);
  }
  // Si el objetivo queda fuera del recorte, una flecha en el borde
  if (goal) {
    const [tx, ty] = toS(goal.x, goal.y);
    if (tx < rect.x || ty < rect.y || tx > rect.x + rect.w || ty > rect.y + rect.h) {
      const [px, py] = toS(me.x, me.y);
      const a = Math.atan2(ty - py, tx - px);
      const ex = Math.max(rect.x + 7, Math.min(rect.x + rect.w - 7, px + Math.cos(a) * rect.w));
      const ey = Math.max(rect.y + 7, Math.min(rect.y + rect.h - 7, py + Math.sin(a) * rect.h));
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
      ctx.fillStyle = "#ffd34d"; ctx.strokeStyle = "#111";
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 1;
  ctx.strokeRect(rect.x - 0.5, rect.y - 0.5, rect.w + 1, rect.h + 1);
}

// Mapa completo del barrio, centrado en el área de juego
export function drawFullMap(ctx, world, p, target, area) {
  const img = baseImage();
  const zoom = Math.min((area.w - 40) / COLS, (area.h - 60) / ROWS);
  const w = COLS * zoom, h = ROWS * zoom;
  const x0 = area.x + (area.w - w) / 2, y0 = area.y + (area.h - h) / 2 + 10;

  ctx.save();
  ctx.fillStyle = "rgba(14,12,10,.92)"; ctx.fillRect(area.x, area.y, area.w, area.h);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x0, y0, w, h);
  ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.strokeRect(x0 - 0.5, y0 - 0.5, w + 1, h + 1);

  // Barrios: nombre grande y discreto en el centro de cada uno
  ctx.font = "bold 20px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255,233,176,.22)";
  for (const d of DISTRICTS) ctx.fillText(d.name.toUpperCase(), x0 + (d.x + d.w / 2) * zoom, y0 + (d.y + d.h / 2 + 3) * zoom);

  // Nombres de calles (una vez cada una) y de lugares especiales
  ctx.font = "10px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255,255,255,.75)";
  for (const s of STREETS) {
    if (s.axis === "h") ctx.fillText(s.name, x0 + w * 0.13 + (s.y % 3) * w * 0.3, y0 + (s.y + s.h / 2) * zoom);
    else { ctx.save(); ctx.translate(x0 + (s.x + s.w / 2) * zoom, y0 + h * 0.1 + (s.x % 4) * h * 0.22); ctx.rotate(-Math.PI / 2); ctx.fillText(s.name, 0, 0); ctx.restore(); }
  }
  ctx.font = "bold 11px system-ui, sans-serif"; ctx.fillStyle = "#ffe9b0";
  for (const b of BLOCKS) {
    const z = b.core ? null : ZONES.find(z => z.x === b.x + 1 && z.y === b.y + 1 && z.name && b.type !== "normal");
    if (z) ctx.fillText(z.name, x0 + (b.x + b.w / 2) * zoom, y0 + (b.y + b.h / 2) * zoom);
  }
  ctx.fillText("Plaça de la Llum", x0 + (CORE.x + 23) * zoom, y0 + (CORE.y + 3) * zoom);

  for (const m of markers(world, p, target)) drawMarker(ctx, { ...m, r: m.r + 1 }, x0 + m.x / T * zoom, y0 + m.y / T * zoom);

  ctx.font = "bold 16px system-ui, sans-serif"; ctx.fillStyle = "#f2e6c9"; ctx.textAlign = "left";
  ctx.fillText("El barri", area.x + 20, area.y + 22);
  ctx.font = "12px system-ui, sans-serif"; ctx.fillStyle = "#958b7e"; ctx.textAlign = "right";
  ctx.fillText("Tú  ·  vecinos  ·  ◆ contactos  ·  ■ tus escondites · ⌂ casas (verde: en venta)  ·  zona azulada = poco vigilada  ·  M: cerrar", area.x + area.w - 20, area.y + 22);
  ctx.restore();
}
