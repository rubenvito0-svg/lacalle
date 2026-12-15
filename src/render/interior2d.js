/* =====================================================================
   INTERIORES EN 2D
   drawInteriorFloor: el suelo (lo usa también el 3D como textura).
   drawInterior2D:    suelo, paredes y muebles vistos desde arriba.
   Las coordenadas del interior van en casillas desde su esquina (0,0).
   ===================================================================== */
import { T } from "../config.js";
import { hash } from "../util.js";
import { ITEM_LOOK, FLOORS } from "../data/interiors.js";
import { shade, roundRect } from "./util.js";

const GOODS = ["#d45a3a", "#e0c04a", "#5a9a4a", "#4a7ac9", "#e0e0e0", "#a05ac9", "#d48a3a"];

export function drawInteriorFloor(g, I, scale = 1) {
  const F = FLOORS[I.floor] || FLOORS.terrazo;
  g.save();
  g.scale(scale, scale);
  for (let j = 0; j < I.h; j++) for (let i = 0; i < I.w; i++) {
    const x = i * T, y = j * T, r = hash(i + I.bid * 7, j + I.bid * 3);
    g.fillStyle = F.base; g.fillRect(x, y, T, T);
    if (F.check) { if ((i + j) % 2) { g.fillStyle = F.alt; g.fillRect(x, y, T, T); } }
    else if (F.pattern) {   // baldosa hidráulica: rombo y esquinas
      g.fillStyle = F.alt;
      g.beginPath(); g.moveTo(x + 16, y + 4); g.lineTo(x + 28, y + 16); g.lineTo(x + 16, y + 28); g.lineTo(x + 4, y + 16); g.closePath(); g.fill();
      g.fillStyle = shade(F.base, 0.12); g.beginPath(); g.arc(x + 16, y + 16, 4, 0, Math.PI * 2); g.fill();
    } else if (F.planks) {
      g.fillStyle = F.alt; for (let k = 0; k < 4; k++) g.fillRect(x, y + k * 8 + 7, T, 1);
      g.fillRect(x + (r * 30 | 0), y, 1, 8); g.fillRect(x + ((r * 90) % 30 | 0), y + 16, 1, 8);
    } else if (F.slabs) {
      g.strokeStyle = F.alt; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
    } else if (F.veins) {
      g.strokeStyle = F.alt; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
      if (r < 0.4) { g.strokeStyle = "rgba(150,140,130,.35)"; g.beginPath(); g.moveTo(x + 4, y + r * 30); g.lineTo(x + 28, y + 30 - r * 20); g.stroke(); }
    } else if (F.stains) {
      if (r < 0.25) { g.fillStyle = "rgba(30,30,35,.25)"; g.beginPath(); g.ellipse(x + 16, y + 16, 9 + r * 20, 5 + r * 10, r * 4, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = F.alt; g.fillRect(x, y + T - 1, T, 1);
    } else {                // terrazo: motitas
      g.fillStyle = F.dots;
      for (let k = 0; k < 6; k++) g.fillRect(x + hash(k, i * 5 + j) * 30, y + hash(j * 5 + i, k) * 30, 2, 2);
      g.fillStyle = F.alt; g.fillRect(x, y + T - 1, T, 1); g.fillRect(x + T - 1, y, 1, T);
    }
  }
  // alfombras (van pintadas en el suelo)
  for (const it of I.items) {
    if (it.t !== "rug") continue;
    const L = ITEM_LOOK.rug;
    g.fillStyle = L.color; roundRect(g, it.x * T + 2, it.y * T + 4, it.w * T - 4, it.h * T - 8, 3); g.fill();
    g.strokeStyle = "#d9b56a"; g.lineWidth = 2; g.strokeRect(it.x * T + 6, it.y * T + 8, it.w * T - 12, it.h * T - 16);
  }
  g.restore();
}

// Un mueble visto desde arriba
function drawItem(g, it) {
  const L = ITEM_LOOK[it.t];
  if (!L || it.t === "rug") return;
  const x = it.x * T, y = it.y * T, w = it.w * T, h = it.h * T;
  if (L.shape === "cyl") {
    const r = Math.min(w, h) / 2 * (L.size || 0.8);
    g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(x + w / 2 + 2, y + h / 2 + 3, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = L.top; g.strokeStyle = shade(L.color, -0.2); g.lineWidth = 2;
    g.beginPath(); g.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2); g.fill(); g.stroke();
    if (it.t === "plant") { g.fillStyle = "#4e8a3e"; g.beginPath(); g.arc(x + w / 2 - 3, y + h / 2 - 3, r * 0.6, 0, Math.PI * 2); g.fill(); }
    return;
  }
  if (L.bars) {   // rejas: larguero y barrotes vistos desde arriba
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x + 2, y + 3, w, h);
    g.fillStyle = L.color; g.fillRect(x, y + h / 2 - 1.5, w, 3);
    g.fillStyle = L.top; for (let k = 3; k < w; k += 6) { g.beginPath(); g.arc(x + k, y + h / 2, 2.2, 0, Math.PI * 2); g.fill(); }
    return;
  }
  if (L.h > 0.4) { g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x + 3, y + 4, w, h); }
  g.fillStyle = L.color; g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = L.top; g.fillRect(x + 3, y + 3, w - 6, h - 6);
  if (L.goods) {
    for (let k = 0; k < Math.max(2, (w * h) / 90); k++) {
      g.fillStyle = GOODS[Math.floor(hash(k, it.seed * 1000) * GOODS.length)];
      g.fillRect(x + 4 + hash(it.seed * 99, k) * (w - 12), y + 4 + hash(k * 3, it.seed * 50) * (h - 12), 5, 5);
    }
  }
  if (L.front) { g.fillStyle = L.front; g.fillRect(x + 3, y + h - 6, w - 6, 3); }
  if (L.steps) { g.fillStyle = "rgba(0,0,0,.18)"; for (let yy = y + 6; yy < y + h; yy += 7) g.fillRect(x + 2, yy, w - 4, 2); }
  if (L.awning) { for (let k = 0; k < w / 8; k++) { g.fillStyle = k % 2 ? "#f1ece0" : "#b5452f"; g.fillRect(x + k * 8, y - 4, 8, 5); } }
  if (it.t === "pew") { g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(x + 2, y + h - 7, w - 4, 3); }
  if (it.label) {
    g.font = "bold 10px system-ui, sans-serif"; g.fillStyle = "#f2e6c9"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(it.label, x + w / 2, y + h / 2);
  }
}

export function drawInterior2D(g, I, time) {
  drawInteriorFloor(g, I);
  // paredes: borde grueso con el color del local
  const W = I.w * T, H = I.h * T;
  g.fillStyle = shade(I.wall, -0.45); g.fillRect(0, 0, W, T); g.fillRect(0, 0, T, H); g.fillRect(W - T, 0, T, H); g.fillRect(0, H - T, W, T);
  g.fillStyle = shade(I.wall, -0.15);
  g.fillRect(T - 6, T - 6, W - 2 * T + 12, 6); g.fillRect(T - 6, T - 6, 6, H - 2 * T + 12); g.fillRect(W - T, T - 6, 6, H - 2 * T + 12);
  g.fillRect(T - 6, H - T, W - 2 * T + 12, 6);
  // salida: hueco con luz de la calle
  const [dx, dy] = I.door;
  g.fillStyle = "#e8d8b0"; g.fillRect(dx * T + 4, dy * T, T - 8, 10);
  g.fillStyle = "rgba(255,240,200,.25)"; g.fillRect(dx * T + 2, dy * T - 8, T - 4, 8);
  for (const it of I.items) drawItem(g, it);
  // un poco de vida en las máquinas con luz
  const k = (Math.sin(time * 3) + 1) / 2;
  for (const it of I.items) {
    const L = ITEM_LOOK[it.t];
    if (!L || !L.glow) continue;
    if (it.t === "pista") {   // pista de baile (data/ocio.js): baldosas que se encienden al ritmo
      const beat = Math.floor(time * 2.1);
      for (let j = 0; j < it.h; j++) for (let i = 0; i < it.w; i++) {
        if ((i + j + beat) % 2) continue;
        g.fillStyle = `hsla(${((i + j) * 35 + beat * 47) % 360},100%,55%,.55)`;
        g.fillRect((it.x + i) * T + 2, (it.y + j) * T + 2, T - 4, T - 4);
      }
      continue;
    }
    g.fillStyle = `rgba(255,255,255,${0.08 + k * 0.12})`;
    g.fillRect(it.x * T + 2, it.y * T + 2, it.w * T - 4, it.h * T - 4);
  }
}
