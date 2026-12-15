/* =====================================================================
   INTERIORES EN 2D
   drawInteriorFloor: el suelo (lo usa también el 3D como textura).
   drawInterior2D:    suelo, paredes y muebles vistos desde arriba.
   Las coordenadas del interior van en casillas desde su esquina (0,0).
   ===================================================================== */
import { T } from "../config.js";
import { hash } from "../util.js";
import { ITEM_LOOK, FLOORS, roomLamps } from "../data/interiors.js";
import { shade, roundRect } from "./util.js";
import { paintBackWall, rgba, WALL_T } from "./interiorWalls.js";

// Baldosa hidráulica: cada local tiene su combinación de colores y su dibujo
const HIDRAULIC = [["#c9a88a", "#8a5a4a", "#e8dcc4"], ["#d9d0c0", "#3a5a7a", "#c9a44a"], ["#e0d4bc", "#2f6a4a", "#b5452f"],
  ["#d6c6a8", "#7a3a3a", "#2f5f6a"], ["#d8d2c4", "#2a2a2a", "#a8643a"], ["#e6dccb", "#a8643a", "#3a5a7a"]];

const GOODS = ["#d45a3a", "#e0c04a", "#5a9a4a", "#4a7ac9", "#e0e0e0", "#a05ac9", "#d48a3a"];

export function drawInteriorFloor(g, I, scale = 1) {
  let F = FLOORS[I.floor] || FLOORS.terrazo;
  const hv = Math.floor(hash(I.bid, 313) * 3);   // dibujo de la hidráulica
  if (F.pattern) { const [base, alt, acc] = HIDRAULIC[Math.floor(hash(I.bid, 919) * HIDRAULIC.length)]; F = { ...F, base, alt, acc }; }
  g.save();
  g.scale(scale, scale);
  for (let j = 0; j < I.h; j++) for (let i = 0; i < I.w; i++) {
    const x = i * T, y = j * T, r = hash(i + I.bid * 7, j + I.bid * 3);
    g.fillStyle = F.base; g.fillRect(x, y, T, T);
    if (F.check) { if ((i + j) % 2) { g.fillStyle = F.alt; g.fillRect(x, y, T, T); } }
    else if (F.pattern) hidraulic(g, x, y, i, j, F, hv); else if (F.planks) {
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
  // juntas, desgaste y sombra de contacto junto a las paredes y bajo los muebles
  g.fillStyle = "rgba(0,0,0,.05)";
  for (let k = 0; k < I.w * I.h / 3; k++) {
    const r = hash(k, I.bid * 5 + 1);
    g.beginPath(); g.ellipse(T + hash(I.bid, k) * (I.w - 2) * T, T + r * (I.h - 2) * T, 3 + r * 8, 2 + r * 5, r * 6, 0, Math.PI * 2); g.fill();
  }
  const ao = (x0, y0, x1, y1, w, h) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, "rgba(0,0,0,.32)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), w, h);
  };
  const W = I.w * T, H = I.h * T, A = 14;
  ao(T, T, T, T + A, W - 2 * T, A); ao(T, T, T + A, T, A, H - 2 * T);
  ao(W - T, T, W - T - A, T, A, H - 2 * T); ao(T, H - T, T, H - T - A * 0.6, W - 2 * T, A * 0.6);
  for (const it of I.items) {
    const L = ITEM_LOOK[it.t];
    if (!L || L.shape === "flat" || L.onTop || (L.wall > 0) || L.h < 0.3 || it.y < 1) continue;
    g.fillStyle = "rgba(0,0,0,.16)";
    roundRect(g, it.x * T - 3, it.y * T - 2, it.w * T + 6, it.h * T + 6, 6); g.fill();
  }
  // alfombras (van pintadas en el suelo)
  for (const it of I.items) {
    if (it.t !== "rug") continue;
    const L = ITEM_LOOK.rug;
    const rc = ["#7a3a2a", "#2f4f6a", "#5a3a5a", "#3a5a3a"][Math.floor(hash(I.bid, it.x * 7 + it.y) * 4)];
    g.fillStyle = "rgba(0,0,0,.2)"; roundRect(g, it.x * T + 3, it.y * T + 6, it.w * T - 4, it.h * T - 8, 3); g.fill();
    g.fillStyle = rc; roundRect(g, it.x * T + 2, it.y * T + 4, it.w * T - 4, it.h * T - 8, 3); g.fill();
    g.strokeStyle = "#d9b56a"; g.lineWidth = 2; g.strokeRect(it.x * T + 6, it.y * T + 8, it.w * T - 12, it.h * T - 16);
    g.strokeStyle = rgba("#d9b56a", 0.5); g.lineWidth = 1; g.strokeRect(it.x * T + 10, it.y * T + 12, it.w * T - 20, it.h * T - 24);
    g.fillStyle = "#d9b56a";   // flecos
    for (let fx = it.x * T + 4; fx < (it.x + it.w) * T - 4; fx += 3) { g.fillRect(fx, it.y * T + 2, 1, 2); g.fillRect(fx, (it.y + it.h) * T - 4, 1, 2); }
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
  if (it.t === "shelf" || it.t === "bookshelf" || it.t === "bottles") {   // baldas llenas: filas de género
    const along = w >= h, n = Math.floor((along ? w : h) / 4);
    for (let row = 0; row < 2; row++) for (let k = 0; k < n; k++) {
      g.fillStyle = (it.t === "bottles" ? ["#2f6a3a", "#7a4a1a", "#d9e6e0", "#a0601a"] : GOODS)[Math.floor(hash(k + row * 50, it.seed * 1000) * (it.t === "bottles" ? 4 : GOODS.length))];
      if (along) g.fillRect(x + 3 + k * 4, y + 3 + row * (h - 6) / 2, 3, (h - 6) / 2 - 1);
      else g.fillRect(x + 3 + row * (w - 6) / 2, y + 3 + k * 4, (w - 6) / 2 - 1, 3);
    }
  } else if (L.goods) {
    for (let k = 0; k < Math.max(2, (w * h) / 90); k++) {
      g.fillStyle = GOODS[Math.floor(hash(k, it.seed * 1000) * GOODS.length)];
      g.fillRect(x + 4 + hash(it.seed * 99, k) * (w - 12), y + 4 + hash(k * 3, it.seed * 50) * (h - 12), 5, 5);
    }
  }
  if (L.front) { g.fillStyle = L.front; g.fillRect(x + 3, y + h - 6, w - 6, 3); }
  if (it.t === "washer") {
    g.fillStyle = "#9aa4aa"; g.beginPath(); g.arc(x + w / 2, y + h / 2 + 1, Math.min(w, h) * 0.32, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#5a7a9a"; g.beginPath(); g.arc(x + w / 2, y + h / 2 + 1, Math.min(w, h) * 0.22, 0, Math.PI * 2); g.fill();
  }
  if (it.t === "fridge") { g.fillStyle = "rgba(220,240,250,.55)"; for (let k = 0; k < w / 26; k++) g.fillRect(x + 4 + k * 26, y + 4, 22, h - 10); }
  if (it.t === "counter" || it.t === "glass") { g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(x + 3, y + 3, w - 6, 2); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x + 1, y + h - 3, w - 2, 2); }
  if (it.t === "bed") { g.fillStyle = "#f4f2ea"; g.fillRect(x + 4, y + 4, w - 8, 9); g.fillStyle = L.color; g.fillRect(x + 3, y + h * 0.4, w - 6, h * 0.55); }
  if (it.t === "sofa") { g.fillStyle = shade(L.color, -0.2); g.fillRect(x + 1, y + h - 9, w - 2, 8); g.fillRect(x + 1, y + 1, 6, h - 2); g.fillRect(x + w - 7, y + 1, 6, h - 2); }
  if (L.steps) { g.fillStyle = "rgba(0,0,0,.18)"; for (let yy = y + 6; yy < y + h; yy += 7) g.fillRect(x + 2, yy, w - 4, 2); }
  if (L.awning) { for (let k = 0; k < w / 8; k++) { g.fillStyle = k % 2 ? "#f1ece0" : "#b5452f"; g.fillRect(x + k * 8, y - 4, 8, 5); } }
  if (it.t === "pew") { g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(x + 2, y + h - 7, w - 4, 3); }
  if (it.label) {
    g.font = "bold 10px system-ui, sans-serif"; g.fillStyle = "#f2e6c9"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(it.label, x + w / 2, y + h / 2);
  }
}

const wallFaces = new WeakMap();   // pared del fondo ya pintada, por interior
function backWall(I) {
  let c = wallFaces.get(I);
  if (!c) {
    c = document.createElement("canvas");
    const s = 40;
    c.width = Math.round((I.w - 2 + 2 * WALL_T) * s); c.height = Math.round(2.6 * s);
    paintBackWall(c.getContext("2d"), I, s);
    wallFaces.set(I, c);
  }
  return c;
}

export function drawInterior2D(g, I, time) {
  drawInteriorFloor(g, I);
  // paredes: borde grueso con el color del local
  const W = I.w * T, H = I.h * T;
  g.fillStyle = shade(I.wall, -0.45); g.fillRect(0, 0, W, T); g.fillRect(0, 0, T, H); g.fillRect(W - T, 0, T, H); g.fillRect(0, H - T, W, T);
  g.fillStyle = shade(I.wall, -0.15);
  g.fillRect(T - 6, T - 6, W - 2 * T + 12, 6); g.fillRect(T - 6, T - 6, 6, H - 2 * T + 12); g.fillRect(W - T, T - 6, 6, H - 2 * T + 12);
  g.fillRect(T - 6, H - T, W - 2 * T + 12, 6);
  // la pared del fondo se ve de frente, como en los juegos de vista cenital de siempre
  const face = backWall(I);
  g.drawImage(face, T - WALL_T * T, 3, (I.w - 2 + 2 * WALL_T) * T, T - 3);
  g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(T - WALL_T * T, T - 2, (I.w - 2 + 2 * WALL_T) * T, 2);
  // salida: hueco con luz de la calle
  const [dx, dy] = I.door;
  g.fillStyle = "#e8d8b0"; g.fillRect(dx * T + 4, dy * T, T - 8, 10);
  g.fillStyle = "rgba(255,240,200,.25)"; g.fillRect(dx * T + 2, dy * T - 8, T - 4, 8);
  for (const it of I.items) drawItem(g, it);
  // lámparas: charco de luz en el suelo y la lámpara vista desde arriba
  g.save(); g.globalCompositeOperation = "lighter";
  for (const L of roomLamps(I)) {
    const lx = L.x * T, ly = (L.hang ? L.z : L.z + 0.8) * T, r = (L.hang ? 2.4 : 1.8) * T;
    const gr = g.createRadialGradient(lx, ly, 0, lx, ly, r);
    gr.addColorStop(0, rgba(L.color, L.type === "fluor" ? 0.1 : 0.16)); gr.addColorStop(1, rgba(L.color, 0));
    g.fillStyle = gr; g.fillRect(lx - r, ly - r, 2 * r, 2 * r);
  }
  g.restore();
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

// Una baldosa hidráulica (32×32): cuatro baldosas juntas forman el dibujo completo
function hidraulic(g, x, y, i, j, F, v) {
  const fx = i % 2, fy = j % 2;            // esquina del dibujo grande en la que cae esta baldosa
  const cx = x + (fx ? 0 : T), cy = y + (fy ? 0 : T);   // centro del dibujo de 2×2
  g.save(); g.beginPath(); g.rect(x, y, T, T); g.clip();
  if (v === 0) {          // rombo con un círculo y esquinas
    g.fillStyle = F.alt;
    g.beginPath(); g.moveTo(x + 16, y + 4); g.lineTo(x + 28, y + 16); g.lineTo(x + 16, y + 28); g.lineTo(x + 4, y + 16); g.closePath(); g.fill();
    g.fillStyle = F.acc; g.beginPath(); g.arc(x + 16, y + 16, 4, 0, Math.PI * 2); g.fill();
  } else if (v === 1) {   // flor de cuatro pétalos repartida en cuatro baldosas
    g.fillStyle = F.alt;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.ellipse(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, 11, 5, a, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = F.acc; g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = F.alt; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, T - 2, T - 2);
    g.fillStyle = F.acc; g.fillRect(x + (fx ? T - 5 : 1), y + (fy ? T - 5 : 1), 4, 4);
  } else {                // estrella de ocho puntas y cenefa
    g.fillStyle = F.alt;
    g.beginPath();
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r = k % 2 ? 6 : 13; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    g.closePath(); g.fill();
    g.fillStyle = F.acc; g.beginPath(); g.arc(cx, cy, 3.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = F.alt; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, 22, 0, Math.PI * 2); g.stroke();
    g.fillStyle = F.acc; g.beginPath(); g.arc(x + (fx ? T : 0), y + (fy ? T : 0), 4, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = "rgba(0,0,0,.08)"; g.fillRect(x, y + T - 1, T, 1); g.fillRect(x + T - 1, y, 1, T);
  g.restore();
}
