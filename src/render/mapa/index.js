/* =====================================================================
   MAPA Y MINIMAPA (la capa de interfaz los llama desde overlay.js)

   Mapa grande (M): plano del barrio con estilo de plano antiguo de
   València enmarcado en azulejos. Rueda = zoom, arrastrar = moverse,
   clic = marcar destino (con ruta), clic derecho = quitarlo,
   C = centrar en ti, T = ver todo, +/- = zoom. La leyenda se puede
   tocar para ocultar o mostrar cada tipo de icono.
   Minimapa: redondo, con la ruta, los iconos cercanos, el sol o la luna
   dando la vuelta al anillo y la patrulla cuando la tienes encima.
   De noche todo cambia a azul marino con las farolas encendidas.

   Todo esto es solo dibujo: la niebla, el destino y la ruta viven aquí,
   no en "world" (no viajan al servidor ni cambian la partida).
   ===================================================================== */
import { T, COLS, ROWS } from "../../config.js";
import { STREETS, BLOCKS, ZONES, DISTRICTS, DISTRICT_GRID, CORE, VIS, coreAt, ox as oldX, oy as oldY } from "../../data/map.js";
import { SPECIAL_BLOCKS } from "../../data/district.js";
import { streetPos, isInside } from "../../sim/areas.js";
import { playerZone } from "../../sim/player.js";
import { daylight, hourOf, clockText, dayOf } from "../../sim/clock.js";
import { hash, clamp } from "../../util.js";
import { planoImage, PALETTE, mix, S } from "./plano.js";
import { createFog } from "./niebla.js";
import { findRoute, nearestOnRoute, remainingRoute, snapTile } from "./ruta.js";
import { CATS, collectMarkers, drawIcon, drawMe, drawPin } from "./iconos.js";
import { GANGS } from "../../data/gangs.js";

// Color del territorio de una banda sobre el plano: de día, oscurecido para que se lea sobre el papel
function shadeTerritory(hex, night) {
  if (night) return hex;
  const n = parseInt(hex.slice(1), 16), k = 0.55;
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.round(v * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

const METERS = 3;               // metros por casilla (para las distancias)
const SERIF = "Georgia, 'Times New Roman', serif";
const meters = tiles => { const m = tiles * METERS; return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`; };

/* ---------- Territorios de las bandas (data/gangs.js) ----------
   Cada barrio teñido con el color de su banda y con su frontera marcada.
   Se calcula una vez a partir de la rejilla de barrios (1 píxel = 1 casilla). */
let terrImg = null, terrEdges = null;
function territoryImage() {
  if (terrImg) return terrImg;
  terrImg = document.createElement("canvas"); terrImg.width = COLS; terrImg.height = ROWS;
  const q = terrImg.getContext("2d"), data = q.createImageData(COLS, ROWS);
  const rgb = DISTRICTS.map(d => { const G = GANGS[d.id]; const n = G ? parseInt(G.colors.accent.slice(1), 16) : 0; return G ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : null; });
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const c = rgb[DISTRICT_GRID[j][i]]; if (!c) continue;
    const k = (j * COLS + i) * 4;
    data.data[k] = c[0]; data.data[k + 1] = c[1]; data.data[k + 2] = c[2]; data.data[k + 3] = 255;
  }
  q.putImageData(data, 0, 0);
  return terrImg;
}
// Fronteras: tramos de borde de casilla entre barrios distintos, por barrio, con hacia dónde queda "dentro"
function territoryEdges() {
  if (terrEdges) return terrEdges;
  terrEdges = DISTRICTS.map(() => []);
  const at = (i, j) => (i < 0 || j < 0 || i >= COLS || j >= ROWS) ? -1 : DISTRICT_GRID[j][i];
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const k = at(i, j);
    if (at(i + 1, j) !== k && at(i + 1, j) >= 0) terrEdges[k].push([i + 1, j, i + 1, j + 1, -1, 0]);
    if (at(i - 1, j) !== k && at(i - 1, j) >= 0) terrEdges[k].push([i, j, i, j + 1, 1, 0]);
    if (at(i, j + 1) !== k && at(i, j + 1) >= 0) terrEdges[k].push([i, j + 1, i + 1, j + 1, 0, -1]);
    if (at(i, j - 1) !== k && at(i, j - 1) >= 0) terrEdges[k].push([i, j, i + 1, j, 0, 1]);
  }
  return terrEdges;
}
// mine: id de la banda del jugador (su territorio se marca más fuerte)
function drawTerritories(g, ox, oy, s, night, mine, mini = false) {
  g.save();
  g.imageSmoothingEnabled = false;
  g.globalAlpha = (mini ? 0.16 : 0.2) + night * 0.06;
  g.drawImage(territoryImage(), ox, oy, COLS * s, ROWS * s);
  g.globalAlpha = 1;
  const edges = territoryEdges();
  const lw = mini ? 2 : clamp(s * 0.45, 2.5, 6);
  DISTRICTS.forEach((d, k) => {
    const G = GANGS[d.id]; if (!G) return;
    const off = lw / 2;
    const path = () => {
      g.beginPath();
      for (const [x0, y0, x1, y1, nx, ny] of edges[k]) {
        g.moveTo(ox + x0 * s + nx * off, oy + y0 * s + ny * off);
        g.lineTo(ox + x1 * s + nx * off, oy + y1 * s + ny * off);
      }
    };
    g.lineCap = "square";
    path(); g.strokeStyle = night > 0.5 ? "rgba(0,0,0,.55)" : "rgba(40,25,10,.45)"; g.lineWidth = lw + 2; g.stroke();
    path(); g.strokeStyle = shadeTerritory(G.colors.accent, night > 0.5); g.lineWidth = lw * (d.id === mine ? 1.4 : 1);
    g.setLineDash(d.id === mine ? [] : [lw * 3, lw * 1.6]); g.stroke(); g.setLineDash([]);
  });
  g.restore();
}

export function createMapUI(canvas, { top = 0 } = {}) {
  const ctx = canvas.getContext("2d");
  const fog = createFog();
  let open = false, time = 0, lastNow = performance.now(), dt = 0;
  const cam = { cx: COLS / 2, cy: ROWS / 2, s: 6, ts: 6 };   // centro (casillas) y escala (px por casilla), animada
  let dest = null;            // destino marcado: { x, y, name }
  let route = null, routeKey = "", rerouteT = 0;
  let hits = [], legendRects = [], hover = null, mouse = null, drag = null;
  const hiddenCats = new Set();
  let toast = null;           // { text, t }
  let vp = null;              // ventana del mapa grande en el canvas
  let fogLayer = null, fogPat = null, fogPatKey = "", tranqPat = null;

  /* ---------- Entrada (solo con el mapa abierto) ---------- */
  const toCanvas = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height }; };
  const inVp = m => vp && m.x >= vp.x && m.y >= vp.y && m.x <= vp.x + vp.w && m.y <= vp.y + vp.h;
  const screenToTile = (sx, sy) => [cam.cx + (sx - vp.x - vp.w / 2) / cam.s, cam.cy + (sy - vp.y - vp.h / 2) / cam.s];
  function zoomAt(sx, sy, f) {
    const ns = clamp(cam.ts * f, fitScale() * 0.9, 30);
    if (sx != null && vp) {   // que el punto bajo el ratón no se mueva
      const [tx, ty] = screenToTile(sx, sy);
      cam.cx = tx - (sx - vp.x - vp.w / 2) / ns; cam.cy = ty - (sy - vp.y - vp.h / 2) / ns;
      cam.s = ns;
    }
    cam.ts = ns;
  }
  const fitScale = () => vp ? Math.min(vp.w / COLS, vp.h / ROWS) : 5;

  canvas.addEventListener("wheel", e => {
    if (!open) return;
    e.preventDefault();
    const m = toCanvas(e);
    zoomAt(m.x, m.y, e.deltaY < 0 ? 1.18 : 1 / 1.18);
  }, { passive: false });
  canvas.addEventListener("contextmenu", e => { if (open) e.preventDefault(); });
  canvas.addEventListener("mousedown", e => {
    if (!open) return;
    const m = toCanvas(e);
    if (e.button === 2) { dest = null; route = null; return; }
    const L = legendRects.find(r => m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h);
    if (L) { hiddenCats.has(L.id) ? hiddenCats.delete(L.id) : hiddenCats.add(L.id); return; }
    if (inVp(m)) drag = { x: m.x, y: m.y, cx: cam.cx, cy: cam.cy, moved: false };
  });
  window.addEventListener("mousemove", e => {
    mouse = toCanvas(e);
    if (!drag) return;
    const dx = mouse.x - drag.x, dy = mouse.y - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) { cam.cx = drag.cx - dx / cam.s; cam.cy = drag.cy - dy / cam.s; }
  });
  window.addEventListener("mouseup", () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved || !open) return;
    // Clic: en un icono, ir allí; en tu destino, quitarlo; en cualquier otro sitio, marcarlo
    if (dest) {
      const ds = tileToScreen(dest.x / T, dest.y / T);
      if (Math.hypot(ds[0] - d.x, ds[1] - d.y) < 12) { dest = null; route = null; return; }
    }
    if (hover) setDest(hover.x, hover.y, hover.name);
    else {
      const [tx, ty] = screenToTile(d.x, d.y);
      const [i, j] = snapTile(tx - 0.5, ty - 0.5);
      setDest((i + 0.5) * T, (j + 0.5) * T, zoneName(i, j));
    }
  });
  window.addEventListener("keydown", e => {
    if (!open || e.repeat) return;
    if (e.code === "Equal" || e.code === "NumpadAdd" || e.key === "+") zoomAt(vp && vp.x + vp.w / 2, vp && vp.y + vp.h / 2, 1.4);
    else if (e.code === "Minus" || e.code === "NumpadSubtract" || e.key === "-") zoomAt(vp && vp.x + vp.w / 2, vp && vp.y + vp.h / 2, 1 / 1.4);
    else if (e.code === "KeyC") { follow = true; cam.ts = Math.max(cam.ts, 9); }
    else if (e.code === "KeyT" || e.code === "Digit0") { cam.ts = fitScale(); cam.cx = COLS / 2; cam.cy = ROWS / 2; follow = false; }
    else if (e.code === "Delete" || e.code === "Backspace" || e.code === "KeyX") { dest = null; route = null; }
  });
  let follow = false;   // centrar la cámara en el jugador (al abrir y con C)

  function zoneName(i, j) {
    const z = ZONES.find(z => i >= z.x && i < z.x + z.w && j >= z.y && j < z.y + z.h && z.name);
    return z ? z.name : "Aquí";
  }
  function setDest(x, y, name) { dest = { x, y, name }; route = null; routeKey = ""; toast = { text: `Destino: ${name}`, t: 0 }; }
  const tileToScreen = (tx, ty) => [vp.x + vp.w / 2 + (tx - cam.cx) * cam.s, vp.y + vp.h / 2 + (ty - cam.cy) * cam.s];

  /* ---------- Cada fotograma: niebla, ruta y llegada ---------- */
  let lastFrame = -1, lastWaypoint = null;
  function step(world, p, target) {
    const now = performance.now();
    if (now === lastFrame) return; lastFrame = now;
    dt = Math.min(0.1, (now - lastNow) / 1000); lastNow = now; time += dt;
    const me = streetPos(p);
    fog.update(world, p, me, dt);
    if (toast) { toast.t += dt; if (toast.t > 2.6) toast = null; }
    // Un sitio que te han indicado hablando con la gente (sim/charla.js: p.waypoint) se marca como destino
    if (p.waypoint && p.waypoint.n !== lastWaypoint) { lastWaypoint = p.waypoint.n; setDest(p.waypoint.x, p.waypoint.y, p.waypoint.name); }
    // La ruta: a tu destino o, si no tienes, al objetivo del encargo
    const goal = dest || (target ? { ...streetPos(target), name: target.name, job: true } : null);
    if (!goal) { route = null; return; }
    if (dest && Math.hypot(me.x - dest.x, me.y - dest.y) < 1.6 * T) {
      toast = { text: `¡Has llegado a ${dest.name}!`, t: 0 }; dest = null; route = null; return;
    }
    const key = `${goal.x | 0},${goal.y | 0}`;
    rerouteT -= dt;
    const off = route ? nearestOnRoute(route, me.x / T, me.y / T).d : Infinity;
    if (key !== routeKey || (off > 2.5 && rerouteT <= 0)) {
      route = findRoute(me, goal); routeKey = key; rerouteT = 0.5;
      if (route) route.job = !!goal.job;
    }
  }

  /* ---------- Piezas comunes ---------- */
  // Mezcla día/noche de un color de la paleta
  const pal = (k, night) => mix(PALETTE.day[k], PALETTE.night[k], night);

  function drawBase(g, ox, oy, s, night) {
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = s < S ? "high" : "low";
    if (night < 1) g.drawImage(planoImage("day"), ox, oy, COLS * s, ROWS * s);
    if (night > 0) { g.globalAlpha = night; g.drawImage(planoImage("night"), ox, oy, COLS * s, ROWS * s); g.globalAlpha = 1; }
  }

  // Zonas poco vigiladas: rayado azul
  function tranqPattern(g) {
    if (!tranqPat) {
      const c = document.createElement("canvas"); c.width = c.height = 8;
      const q = c.getContext("2d"); q.strokeStyle = "rgba(60,90,220,.35)"; q.lineWidth = 2;
      q.beginPath(); q.moveTo(-2, 10); q.lineTo(10, -2); q.stroke(); q.beginPath(); q.moveTo(6, 10); q.lineTo(10, 6); q.stroke(); q.beginPath(); q.moveTo(-2, 2); q.lineTo(2, -2); q.stroke();
      tranqPat = g.createPattern(c, "repeat");
    }
    return tranqPat;
  }
  function drawTranquilas(g, ox, oy, s) {
    g.fillStyle = tranqPattern(g);
    for (const z of ZONES) if (z.vis === "baja") g.fillRect(ox + z.x * s, oy + z.y * s, z.w * s, z.h * s);
  }

  // La niebla: papel rayado (o noche cerrada) donde aún no has estado, con bordes suaves
  function drawFog(g, x, y, w, h, ox, oy, s, night) {
    if (!fogLayer || fogLayer.width !== w || fogLayer.height !== h) { fogLayer = document.createElement("canvas"); fogLayer.width = w; fogLayer.height = h; }
    const f = fogLayer.getContext("2d");
    f.globalCompositeOperation = "source-over"; f.clearRect(0, 0, w, h);
    f.imageSmoothingEnabled = true; f.imageSmoothingQuality = "high";
    f.drawImage(fog.mask(), ox - x, oy - y, COLS * s, ROWS * s);
    // fuera del mapa también es niebla
    f.fillStyle = "#fff";
    if (ox > x) f.fillRect(0, 0, ox - x, h);
    if (oy > y) f.fillRect(0, 0, w, oy - y);
    if (ox + COLS * s < x + w) f.fillRect(ox + COLS * s - x, 0, w, h);
    if (oy + ROWS * s < y + h) f.fillRect(0, oy + ROWS * s - y, w, h);
    const pk = Math.round(night * 8);
    if (pk + "" !== fogPatKey) {
      const c = document.createElement("canvas"); c.width = c.height = 10;
      const q = c.getContext("2d"); const nt = pk / 8;
      q.fillStyle = pal("fog", nt); q.fillRect(0, 0, 10, 10);
      q.strokeStyle = nt > 0.5 ? PALETTE.night.hatch : PALETTE.day.hatch; q.lineWidth = 1;
      q.beginPath(); q.moveTo(0, 10); q.lineTo(10, 0); q.stroke();
      if (nt > 0.5 && Math.random() < 1) { q.fillStyle = "rgba(200,210,255,.25)"; q.fillRect(7, 3, 1, 1); }
      fogPat = f.createPattern(c, "repeat"); fogPatKey = pk + "";
    }
    f.globalCompositeOperation = "source-in";
    f.fillStyle = fogPat; f.fillRect(0, 0, w, h);
    g.globalAlpha = 0.97; g.drawImage(fogLayer, x, y); g.globalAlpha = 1;
  }

  function haloText(g, text, x, y, night, fill) {
    g.lineJoin = "round"; g.lineWidth = 3; g.strokeStyle = night > 0.5 ? PALETTE.night.halo : PALETTE.day.halo;
    g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y);
  }

  function drawRoute(g, toS, me, width, night) {
    if (!route) return;
    const rem = remainingRoute(route, me.x / T, me.y / T);
    if (rem.pts.length < 2) return;
    g.save();
    g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); rem.pts.forEach(([x, y], k) => { const [sx, sy] = toS(x, y); k ? g.lineTo(sx, sy) : g.moveTo(sx, sy); });
    g.strokeStyle = night > 0.5 ? "rgba(10,14,30,.85)" : "rgba(255,255,255,.9)"; g.lineWidth = width + 3; g.stroke();
    g.strokeStyle = route.job ? "#f0b400" : "#d8352a"; g.lineWidth = width;
    g.setLineDash([width * 1.6, width * 1.4]); g.lineDashOffset = -time * width * 6; g.stroke();
    g.restore();
    return rem;
  }

  /* ---------- MINIMAPA ---------- */
  function drawMini(world, p, target) {
    step(world, p, target);
    const R = 82, cx = canvas.width - R - 16, cy = top + R + 20;
    const zoom = 4.2;
    const me = streetPos(p);
    const night = 1 - daylight(world);
    const ox = cx - (me.x / T) * zoom, oy = cy - (me.y / T) * zoom;
    const toS = (tx, ty) => [ox + tx * zoom, oy + ty * zoom];
    const chased = !!(p.wanted && p.wanted.kind === "chase");     // te persigue la Local (sim/persecucion.js)
    const police = chased || (!isInside(p) && world.cars.some(c => c.police && !(c.hidden > 0) && Math.hypot(c.x - me.x, c.y - me.y) < 11 * T));

    ctx.save();
    // sombra y fondo
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.arc(cx + 2, cy + 3, R + 8, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = pal("paper", night); ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    drawBase(ctx, ox, oy, zoom, night);
    if (!hiddenCats.has("tranquilas")) drawTranquilas(ctx, ox, oy, zoom);
    if (!hiddenCats.has("bandas")) drawTerritories(ctx, ox, oy, zoom, night, p.gang, true);
    drawFog(ctx, cx - R, cy - R, R * 2, R * 2, ox, oy, zoom, night);
    const rem = drawRoute(ctx, toS, me, 3, night);
    for (const m of collectMarkers(world, p, target, fog, { mini: true })) {
      if (hiddenCats.has(m.cat)) continue;
      const [sx, sy] = toS(m.x / T, m.y / T);
      if (Math.hypot(sx - cx, sy - cy) > R + 6) continue;
      drawIcon(ctx, m, sx, sy, 4.2, time);
    }
    if (dest) { const [sx, sy] = toS(dest.x / T, dest.y / T); if (Math.hypot(sx - cx, sy - cy) < R) drawPin(ctx, sx, sy, 4, time); }
    drawMe(ctx, cx, cy, p.fx, p.fy, 5.5, time);
    // viñeta suave en el borde
    const vg = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, night > 0.5 ? "rgba(0,0,20,.45)" : "rgba(90,60,30,.25)");
    ctx.fillStyle = vg; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.restore();

    // Anillo de azulejo (rojo y azul si hay patrulla cerca)
    const flash = police ? (Math.floor(time * 5) % 2 ? "#d22b2b" : "#2a55d8") : null;
    ctx.lineWidth = 9; ctx.strokeStyle = flash || "#1f4e9c";
    ctx.beginPath(); ctx.arc(cx, cy, R + 4.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#f6f1e4";
    for (let k = 0; k < 32; k++) {
      const a = k / 32 * Math.PI * 2, x = cx + Math.cos(a) * (R + 4.5), y = cy + Math.sin(a) * (R + 4.5);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 4);
      if (k % 2) ctx.fillRect(-1.6, -1.6, 3.2, 3.2); else { ctx.beginPath(); ctx.arc(0, 0, 1.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    ctx.lineWidth = 1.5; ctx.strokeStyle = "#f6f1e4";
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(10,20,50,.8)"; ctx.beginPath(); ctx.arc(cx, cy, R + 9, 0, Math.PI * 2); ctx.stroke();
    // La N
    ctx.fillStyle = "#f6f1e4"; ctx.beginPath(); ctx.arc(cx, cy - R - 4.5, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#1f4e9c"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#1f4e9c"; ctx.font = `bold 11px ${SERIF}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("N", cx, cy - R - 4);
    // El sol (o la luna) da la vuelta al anillo: arriba a mediodía, abajo a medianoche
    const h = hourOf(world), a = (h - 12) / 24 * Math.PI * 2 - Math.PI / 2;
    const sx = cx + Math.cos(a) * (R + 4.5), sy = cy + Math.sin(a) * (R + 4.5);
    if (night < 0.5) {
      ctx.fillStyle = "#ffc93c"; ctx.strokeStyle = "#a8650f"; ctx.lineWidth = 1;
      for (let k = 0; k < 8; k++) { const b = k * Math.PI / 4 + time * 0.5; ctx.beginPath(); ctx.moveTo(sx + Math.cos(b) * 6, sy + Math.sin(b) * 6); ctx.lineTo(sx + Math.cos(b) * 9, sy + Math.sin(b) * 9); ctx.strokeStyle = "#ffc93c"; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(sx, sy, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#a8650f"; ctx.lineWidth = 1; ctx.stroke();
    } else {
      ctx.fillStyle = "#f4f0d8"; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1f4e9c"; ctx.beginPath(); ctx.arc(sx + 2.5, sy - 1.5, 5, 0, Math.PI * 2); ctx.fill();
    }

    // Flecha al destino (o al encargo) si queda fuera, con la distancia
    const goal = dest || (target ? streetPos(target) : null);
    if (goal) {
      const [gx, gy] = toS(goal.x / T, goal.y / T);
      const d = Math.hypot(gx - cx, gy - cy);
      const left = rem ? rem.len : Math.hypot(goal.x - me.x, goal.y - me.y) / T;
      if (d > R - 4) {
        const ang = Math.atan2(gy - cy, gx - cx), ex = cx + Math.cos(ang) * (R - 12), ey = cy + Math.sin(ang) * (R - 12);
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
        ctx.fillStyle = dest ? "#d8352a" : "#ffd34d"; ctx.strokeStyle = "#111"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -6); ctx.lineTo(-2, 0); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      pill(`${dest ? "◉ " + dest.name : "★ " + (target ? target.name : "")} · ${meters(left)}`, cx, cy + R + 36, dest ? "#d8352a" : "#b08a00");
    }

    // Dónde estás
    const z = playerZone(p);
    const vis = VIS[z.vis] || VIS.media;
    pill(`${z.name}${z.district && !z.inside ? " · " + z.district : ""}`, cx, cy + R + 16, null, vis.color);
    if (police) { ctx.font = "bold 11px system-ui, sans-serif"; pill(chased ? "¡TE PERSIGUEN!" : "¡PATRULLA CERCA!", cx, cy - R + 20, flash); }
    if (toast) {
      ctx.globalAlpha = clamp(2.6 - toast.t, 0, 1);
      pill(toast.text, cx, cy - R * 0.45, "#1f4e9c");
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // Etiqueta redondeada bajo el minimapa
  function pill(text, x, y, bg, dot) {
    ctx.font = "bold 11px system-ui, sans-serif";
    let w = ctx.measureText(text).width + 16 + (dot ? 10 : 0);
    const maxW = 210; let t = text;
    while (w > maxW && t.length > 4) { t = t.slice(0, -2); w = ctx.measureText(t + "…").width + 16 + (dot ? 10 : 0); }
    if (t !== text) t += "…";
    const x0 = Math.min(canvas.width - 6 - w, x - w / 2);
    ctx.fillStyle = bg || "rgba(20,17,14,.85)"; ctx.beginPath(); ctx.roundRect(x0, y - 8, w, 17, 8.5); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 1; ctx.stroke();
    if (dot) { ctx.fillStyle = dot; ctx.beginPath(); ctx.arc(x0 + 10, y + 0.5, 3.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(t, x0 + 8 + (dot ? 10 : 0), y + 1);
  }

  /* ---------- MAPA GRANDE ---------- */
  let border = null;
  function azulejoBorder(x, y, w, h, B) {
    const key = `${x},${y},${w},${h}`;
    if (border && border.key === key) return border.c;
    const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height;
    const g = c.getContext("2d");
    const tileAt = (tx, ty, k) => {
      g.fillStyle = "#f4efe2"; g.fillRect(tx, ty, B, B);
      g.fillStyle = "#1f4e9c";
      g.beginPath(); g.moveTo(tx + B / 2, ty + 2); g.lineTo(tx + B - 2, ty + B / 2); g.lineTo(tx + B / 2, ty + B - 2); g.lineTo(tx + 2, ty + B / 2); g.closePath(); g.fill();
      g.fillStyle = k % 2 ? "#f2b632" : "#f4efe2";
      g.beginPath(); g.arc(tx + B / 2, ty + B / 2, B * 0.16, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#1f4e9c";
      for (const [qx, qy] of [[0, 0], [B, 0], [0, B], [B, B]]) { g.beginPath(); g.arc(tx + qx, ty + qy, B * 0.22, 0, Math.PI * 2); g.fill(); }
    };
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    let k = 0;
    for (let tx = x; tx < x + w; tx += B) { tileAt(tx, y, k); tileAt(tx, y + h - B, k++); }
    for (let ty = y + B; ty < y + h - B; ty += B) { tileAt(x, ty, k); tileAt(x + w - B, ty, k++); }
    g.restore();
    g.strokeStyle = "#173b78"; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2); g.strokeRect(x + B - 1, y + B - 1, w - 2 * B + 2, h - 2 * B + 2);
    border = { key, c };
    return c;
  }

  function compass(g, x, y, r, night) {
    g.save(); g.translate(x, y);
    const ink = night > 0.5 ? "#cdd8ff" : "#5b3a22", fill = night > 0.5 ? "#2a3a6a" : "#f6ecd2";
    g.fillStyle = fill; g.strokeStyle = ink; g.lineWidth = 1;
    g.beginPath(); g.arc(0, 0, r * 0.62, 0, Math.PI * 2); g.fill(); g.stroke();
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 - Math.PI / 2, L = k % 2 ? r * 0.55 : r;
      g.beginPath(); g.moveTo(Math.cos(a) * L, Math.sin(a) * L);
      g.lineTo(Math.cos(a + 0.35) * r * 0.18, Math.sin(a + 0.35) * r * 0.18); g.lineTo(0, 0); g.closePath();
      g.fillStyle = k === 0 ? "#c0392b" : ink; g.fill();
      g.beginPath(); g.moveTo(Math.cos(a) * L, Math.sin(a) * L);
      g.lineTo(Math.cos(a - 0.35) * r * 0.18, Math.sin(a - 0.35) * r * 0.18); g.lineTo(0, 0); g.closePath();
      g.fillStyle = fill; g.fill(); g.stroke();
    }
    g.fillStyle = ink; g.font = `bold ${Math.round(r * 0.4)}px ${SERIF}`; g.textAlign = "center"; g.textBaseline = "bottom";
    g.fillText("N", 0, -r - 1);
    g.restore();
  }

  function drawFull(world, p, target, area) {
    step(world, p, target);
    const night = 1 - daylight(world);
    const B = 14, M = 8;
    const frame = { x: area.x + M, y: area.y + M, w: area.w - 2 * M, h: area.h - 2 * M };
    vp = { x: frame.x + B, y: frame.y + B, w: frame.w - 2 * B, h: frame.h - 2 * B };
    const me = streetPos(p);
    // Cámara: sigue al jugador al abrir (con C); si no, se queda donde la dejes
    if (follow) { cam.cx += (me.x / T - cam.cx) * Math.min(1, dt * 6); cam.cy += (me.y / T - cam.cy) * Math.min(1, dt * 6); if (drag && drag.moved) follow = false; }
    if (drag && drag.moved) follow = false;
    cam.s += (cam.ts - cam.s) * Math.min(1, dt * 7);
    const s = cam.s, halfW = vp.w / 2 / s, halfH = vp.h / 2 / s;
    cam.cx = COLS * s <= vp.w ? COLS / 2 : clamp(cam.cx, halfW - 4, COLS - halfW + 4);
    cam.cy = ROWS * s <= vp.h ? ROWS / 2 : clamp(cam.cy, halfH - 4, ROWS - halfH + 4);
    const ox = vp.x + vp.w / 2 - cam.cx * s, oy = vp.y + vp.h / 2 - cam.cy * s;
    const toS = (tx, ty) => [ox + tx * s, oy + ty * s];

    ctx.save();
    ctx.fillStyle = "rgba(10,8,6,.82)"; ctx.fillRect(area.x, area.y, area.w, area.h);
    ctx.save();
    ctx.beginPath(); ctx.rect(vp.x, vp.y, vp.w, vp.h); ctx.clip();
    ctx.fillStyle = pal("paper", night); ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
    drawBase(ctx, ox, oy, s, night);
    if (!hiddenCats.has("tranquilas")) drawTranquilas(ctx, ox, oy, s);
    if (!hiddenCats.has("bandas")) drawTerritories(ctx, ox, oy, s, night, p.gang);

    // Nombres: barrios, plazas y calles (solo lo que has visto)
    const ink = pal("ink", night);
    // barrios
    const dAlpha = clamp(1.6 - s / 12, 0.25, 1);
    let dragons = null;
    for (const d of DISTRICTS) {
      const seenAny = fog.anySeen(d.x, d.y, d.w, d.h, 3);
      const [x, y] = toS(d.x + d.w / 2, d.y + d.h / 2);
      ctx.font = `bold ${Math.round(clamp(s * 2.3, 14, 30))}px ${SERIF}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const name = d.name.toUpperCase().split("").join(" ");
      ctx.globalAlpha = seenAny ? 0.42 * dAlpha : 0;
      ctx.fillStyle = ink; if (seenAny) ctx.fillText(name, x, y);
      // territorio de su banda (data/gangs.js), debajo del nombre del barrio
      const G = GANGS[d.id];
      if (G && seenAny && !hiddenCats.has("bandas")) {   // insignia con los colores de la banda
        const fs = Math.round(clamp(s * 1.5, 12, 19));
        ctx.font = `bold ${fs}px ${SERIF}`;
        const rel = p.gang === d.id ? " · el teu" : p.gang && (G.rivals.includes(p.gang) || GANGS[p.gang].rivals.includes(d.id)) ? " · rival" : "";
        const txt = `⚑ ${G.name}${rel}`, tw = ctx.measureText(txt).width;
        const bw = tw + 18, bh = fs + 10, by = y + clamp(s * 2.3, 14, 30) * 0.55 + bh / 2 + 6;
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = G.colors.shirt === "#f2f2f2" ? G.colors.jacket : G.colors.shirt;
        ctx.beginPath(); ctx.roundRect(x - bw / 2, by - bh / 2, bw, bh, bh / 2); ctx.fill();
        ctx.strokeStyle = G.colors.accent; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = G.colors.accent; ctx.fillText(txt, x, by + 1);
        ctx.font = `bold ${Math.round(clamp(s * 2.3, 14, 30))}px ${SERIF}`;
      }
      ctx.globalAlpha = 1;
      if (!seenAny && (!dragons || d.w * d.h > dragons.d.w * dragons.d.h)) dragons = { d, x, y };
    }
    // plazas, mercado, jardín y solares
    ctx.font = `italic bold ${Math.round(clamp(s * 1.25, 10, 16))}px ${SERIF}`;
    for (const key in SPECIAL_BLOCKS) {
      const [bx, by] = key.split(",").map(Number), [ix, iy] = [oldX(bx + 1), oldY(by + 1)];   // claves con el trazado de antes
      const b = BLOCKS.find(b => ix >= b.x && ix < b.x + b.w && iy >= b.y && iy < b.y + b.h);
      if (!b || !fog.anySeen(b.x, b.y, b.w, b.h, 1)) continue;
      const [x, y] = toS(b.x + b.w / 2, b.y + b.h / 2);
      haloText(ctx, SPECIAL_BLOCKS[key].name, x, y, night, ink);
    }
    if (fog.anySeen(...coreAt(16, 0), 14, 8, 1)) { const [x, y] = toS(...coreAt(23, 4.5)); haloText(ctx, "Plaça de la Llum", x, y, night, ink); }
    // calles: el nombre se repite a lo largo, solo en los tramos que conoces
    if (s >= 4.5) {
      for (const st of STREETS) {
        const av = st.kind === "avenida";
        ctx.font = `${av ? "bold " : ""}italic ${Math.round(clamp(s * (av ? 1.15 : 0.95), 9, av ? 16 : 13))}px ${SERIF}`;
        const tw = ctx.measureText(st.name).width / s;   // largo del texto en casillas
        const gap = Math.max(tw + 12, 36), len = st.axis === "h" ? COLS : ROWS;
        for (let a = 6 + (hash(st.x, st.y) * 14 | 0); a + tw < len; a += gap) {
          const mid = a + tw / 2;
          const ti = st.axis === "h" ? mid : st.x + st.w / 2, tj = st.axis === "h" ? st.y + st.h / 2 : mid;
          if (!fog.seen(ti, tj) || !fog.seen(st.axis === "h" ? a : ti, st.axis === "h" ? tj : a)) continue;
          const [x, y] = toS(ti, tj);
          if (x < vp.x - 200 || x > vp.x + vp.w + 200 || y < vp.y - 200 || y > vp.y + vp.h + 200) continue;
          ctx.save(); ctx.translate(x, y); if (st.axis === "v") ctx.rotate(-Math.PI / 2);
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          haloText(ctx, st.name, 0, 0, night, night > 0.5 ? "#e8eeff" : "#4a2e1a");
          ctx.restore();
        }
      }
    }

    // Niebla por encima del plano (los nombres que no conoces quedan debajo)
    drawFog(ctx, vp.x, vp.y, vp.w, vp.h, ox, oy, s, night);
    if (dragons) {   // en el barrio que aún no has pisado...
      ctx.font = `bold ${Math.round(clamp(s * 2, 13, 26))}px ${SERIF}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = night > 0.5 ? "rgba(205,216,255,.35)" : "rgba(91,58,34,.38)";
      ctx.fillText(dragons.d.name.toUpperCase(), dragons.x, dragons.y - 10);
      ctx.font = `italic ${Math.round(clamp(s * 1.4, 11, 18))}px ${SERIF}`;
      ctx.fillText("~ Ací hi ha dracs ~", dragons.x, dragons.y + 12);
    }

    // Ruta, iconos, destino y tú
    const rem = drawRoute(ctx, toS, me, clamp(s * 0.45, 3, 6), night);
    hits = [];
    const r = clamp(s * 0.62, 4.5, 9);
    const ms = collectMarkers(world, p, target, fog).filter(m => !hiddenCats.has(m.cat) && !(m.type === "shop" && s < 8.5));
    hover = null;
    if (mouse && inVp(mouse) && !(drag && drag.moved)) {
      let best = 14;
      for (const m of ms) { const [x, y] = toS(m.x / T, m.y / T); const d = Math.hypot(x - mouse.x, y - mouse.y); if (d < best) { best = d; hover = m; } }
    }
    const order = { shop: 0, vecino: 1, stashFree: 2, manta: 2, sale: 3 };
    ms.sort((a, b) => (order[a.type] ?? 5) - (order[b.type] ?? 5));
    for (const m of ms) {
      const [x, y] = toS(m.x / T, m.y / T);
      if (x < vp.x - 20 || y < vp.y - 20 || x > vp.x + vp.w + 20 || y > vp.y + vp.h + 20) continue;
      drawIcon(ctx, m, x, y, m.small ? r * 0.8 : r, time, m === hover);
      // con zoom, el nombre de los contactos debajo
      if (s >= 11 && (m.cat === "contactos" || m.cat === "encargos")) {
        ctx.font = `bold 11px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "top";
        haloText(ctx, m.name, x, y + r + 4, night, night > 0.5 ? "#fff" : "#2a1a0e");
      }
    }
    if (dest) {
      const [x, y] = toS(dest.x / T, dest.y / T);
      drawPin(ctx, x, y, clamp(s * 0.55, 5, 9), time);
    }
    const [px, py] = toS(me.x / T, me.y / T);
    drawMe(ctx, px, py, p.fx, p.fy, 7, time);
    if (s >= 7) { ctx.font = "bold 11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "top"; haloText(ctx, p.name || "Tú", px, py + 13, night, "#0f8a7e"); }
    ctx.restore();

    // Marco de azulejos
    ctx.drawImage(azulejoBorder(frame.x, frame.y, frame.w, frame.h, B), 0, 0);

    // Cartela del título
    const cw = 250, chh = 62, cx0 = vp.x + 12, cy0 = vp.y + 12;
    ctx.fillStyle = night > 0.5 ? "rgba(16,24,48,.92)" : "rgba(246,236,210,.94)";
    ctx.beginPath(); ctx.roundRect(cx0, cy0, cw, chh, 6); ctx.fill();
    ctx.strokeStyle = "#1f4e9c"; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = night > 0.5 ? "rgba(205,216,255,.35)" : "rgba(91,58,34,.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(cx0 + 4, cy0 + 4, cw - 8, chh - 8, 4); ctx.stroke();
    ctx.fillStyle = ink; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.font = `bold 20px ${SERIF}`; ctx.fillText("Plànol del Barri", cx0 + 14, cy0 + 27);
    ctx.font = `italic 12px ${SERIF}`;
    ctx.fillText(`València · Dia ${dayOf(world)} · ${clockText(world)} · explorat ${Math.round(fog.percent * 100)} %`, cx0 + 14, cy0 + 47);

    compass(ctx, vp.x + vp.w - 40, vp.y + 48, 24, night);

    // Escala
    const mPer = cam.s / METERS;   // px por metro
    const sb = [25, 50, 100, 200, 500].find(v => v * mPer > 60) || 500;
    const sbw = sb * mPer, sbx = vp.x + vp.w - sbw - 22, sby = vp.y + vp.h - 22;
    ctx.fillStyle = night > 0.5 ? "rgba(16,24,48,.85)" : "rgba(246,236,210,.9)"; ctx.fillRect(sbx - 8, sby - 18, sbw + 16, 28);
    ctx.fillStyle = ink; ctx.fillRect(sbx, sby, sbw, 3);
    ctx.fillStyle = night > 0.5 ? "#f6ecd2" : "#fff"; ctx.fillRect(sbx + sbw / 2, sby, sbw / 2, 3);
    ctx.strokeStyle = ink; ctx.strokeRect(sbx, sby, sbw, 3);
    ctx.font = `11px ${SERIF}`; ctx.textAlign = "center"; ctx.fillStyle = ink; ctx.textBaseline = "bottom";
    ctx.fillText(`${sb} m`, sbx + sbw / 2, sby - 2);

    // Leyenda (se puede tocar)
    legendRects = [];
    const lx = vp.x + 12, ly0 = vp.y + vp.h - 12 - (CATS.length * 19 + 30);
    ctx.fillStyle = night > 0.5 ? "rgba(16,24,48,.9)" : "rgba(246,236,210,.94)";
    ctx.beginPath(); ctx.roundRect(lx, ly0, 190, CATS.length * 19 + 30, 6); ctx.fill();
    ctx.strokeStyle = "#1f4e9c"; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = `bold 12px ${SERIF}`; ctx.fillStyle = ink; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText("Llegenda", lx + 10, ly0 + 13);
    ctx.font = "8px system-ui, sans-serif"; ctx.globalAlpha = 0.7; ctx.textAlign = "right"; ctx.fillText("toca para ocultar", lx + 182, ly0 + 13); ctx.globalAlpha = 1;
    const sample = { encargos: { type: "job", color: "#ffd34d" }, contactos: { type: "proveedor", color: "#3fb6a8" }, bandas: { type: "gang", glyph: "B", color: "#ff4a55", dark: "#141414" }, tiendas: { type: "shop", glyph: "cup", color: "#b5532e" },
      transporte: { type: "shop", glyph: "V", color: "#d8262f" }, casas: { type: "sale", color: "#ff9f43" }, escondites: { type: "stash", color: "#8fbf6a" }, gente: { type: "vecino", color: "#e86f9a" } };
    CATS.forEach((c, k) => {
      const y = ly0 + 31 + k * 19, off = hiddenCats.has(c.id);
      ctx.globalAlpha = off ? 0.35 : 1;
      if (c.id === "tranquilas") { ctx.fillStyle = tranqPattern(ctx); ctx.fillRect(lx + 10, y - 6, 16, 12); ctx.strokeStyle = "#3a5ad8"; ctx.lineWidth = 1; ctx.strokeRect(lx + 10, y - 6, 16, 12); }
      else if (sample[c.id]) drawIcon(ctx, sample[c.id], lx + 18, y, 5.5, time);   // categoría sin muestra: sin icono, pero sin romper el mapa
      ctx.fillStyle = ink; ctx.font = `12px system-ui, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(c.label, lx + 34, y + 1);
      if (off) { ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(lx + 32, y + 1); ctx.lineTo(lx + 34 + ctx.measureText(c.label).width, y + 1); ctx.stroke(); }
      ctx.globalAlpha = 1;
      legendRects.push({ id: c.id, x: lx + 4, y: y - 9, w: 182, h: 18 });
    });

    // Ayuda y destino
    ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const help = "Rueda: zoom · Arrastra: mover · Clic: ir aquí · Clic dcho/X: quitar destino · C: centrar · T: ver todo · M: cerrar";
    const hw = ctx.measureText(help).width + 20, hx = area.x + area.w / 2;
    ctx.fillStyle = "rgba(20,17,14,.85)"; ctx.beginPath(); ctx.roundRect(hx - hw / 2, frame.y + frame.h - 11, hw, 18, 9); ctx.fill();
    ctx.fillStyle = "#f2e6c9"; ctx.fillText(help, hx, frame.y + frame.h - 2);
    const goal = dest || (target ? { name: target.name } : null);
    if (goal) {
      const left = rem ? rem.len : 0;
      const t = `${dest ? "Destino" : "Encargo"}: ${goal.name}${rem ? " · " + meters(left) + " · ~" + Math.max(1, Math.round(left * T / 150)) + " s andando" : ""}`;
      ctx.font = "bold 12px system-ui, sans-serif";
      const w = ctx.measureText(t).width + 24;
      ctx.fillStyle = dest ? "#d8352a" : "#b08a00"; ctx.beginPath(); ctx.roundRect(hx - w / 2, frame.y + 4, w, 20, 10); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(t, hx, frame.y + 14.5);
    }

    // Ficha del icono bajo el ratón
    if (hover && mouse) {
      ctx.font = "bold 12px system-ui, sans-serif";
      const l1 = hover.name, l2 = hover.sub || "", l3 = "Clic: marcar como destino";
      const w = Math.max(ctx.measureText(l1).width, (ctx.font = "11px system-ui, sans-serif", ctx.measureText(l2).width), ctx.measureText(l3).width) + 20;
      const h = l2 ? 52 : 38;
      const tx = Math.min(mouse.x + 14, vp.x + vp.w - w - 4), ty = Math.min(mouse.y + 14, vp.y + vp.h - h - 4);
      ctx.fillStyle = "rgba(20,17,14,.94)"; ctx.beginPath(); ctx.roundRect(tx, ty, w, h, 6); ctx.fill();
      ctx.strokeStyle = hover.color || "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = "#fff"; ctx.font = "bold 12px system-ui, sans-serif"; ctx.fillText(l1, tx + 10, ty + 6);
      ctx.font = "11px system-ui, sans-serif";
      if (l2) { ctx.fillStyle = "#d8ccb0"; ctx.fillText(l2, tx + 10, ty + 22); }
      ctx.fillStyle = "#8fa0c0"; ctx.fillText(l3, tx + 10, ty + h - 16);
    }
    if (toast && !toast.text.startsWith("Destino")) {   // el destino ya sale arriba
      ctx.globalAlpha = clamp(2.6 - toast.t, 0, 1);
      ctx.font = "bold 14px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const w = ctx.measureText(toast.text).width + 30;
      ctx.fillStyle = "#1f4e9c"; ctx.beginPath(); ctx.roundRect(hx - w / 2, vp.y + 40, w, 26, 13); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(toast.text, hx, vp.y + 53);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  return {
    get open() { return open; },
    toggle() {
      open = !open; drag = null; hover = null;
      if (open) { follow = true; cam.s = Math.max(4, cam.s * 0.6); cam.ts = 9; }   // se abre acercándose a ti
      else fog.save();
    },
    reset() { dest = null; route = null; routeKey = ""; toast = null; },
    drawMini, drawFull,
  };
}
