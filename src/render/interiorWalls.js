/* =====================================================================
   PARED DEL FONDO DE LOS INTERIORES
   Pinta en un canvas la pared norte de un local, la que se ve de frente
   desde la cámara: pintura, zócalo (azulejo valenciano, azulejo blanco,
   madera, ladrillo, piedra...), rodapié, moldura y lo que cuelga de ella
   (cuadros, carteles, pizarra del menú, reloj, retablo de azulejos...).
   La usan el 3D (textura de la pared) y el 2D (la franja de la pared).
   Lo que se pinta depende del tipo de local (DECOR en data/interiors.js)
   y del propio local (siempre igual para el mismo edificio).
   ===================================================================== */
import { hash } from "../util.js";
import { ITEM_LOOK, decorFor, roomLamps } from "../data/interiors.js";
import { shade } from "./util.js";

export const WALL_H = 2.6, WALL_T = 0.3;

// Ancho de cada adorno en metros (el alto lo decide su dibujo)
const DECO_W = {
  cuadro: 0.9, cartel: 0.6, reloj: 0.4, pizarra: 1.0, senyera: 0.9, precios: 1.3, calendario: 0.38,
  retablo: 0.8, plafon: 0.8, extintor: 0.3, ventana: 0.9, cruz: 0.6, titulo: 0.5, mapamundi: 1.3,
  ofertas: 1.6, fotos: 1.3, neon: 1.5, herramientas: 1.4, peligro: 0.45, grafiti: 1.4, estampa: 0.6,
  vidriera: 0.8, buzonera: 0.8,
};

const POSTERS = ["FALLES", "ORXATA", "PAELLA", "CONCERT", "NIT D'ESTIU", "SE ALQUILA", "CORREFOC", "FESTA", "MASCLETÀ", "TARDEO"];
const POSTER_C = [["#c9302c", "#f4e2b0"], ["#1f6f8a", "#f2d14b"], ["#2f7d4f", "#f1ece0"], ["#5a3a8a", "#ff9fd0"], ["#e0782a", "#1d1d1d"], ["#1d1d1d", "#3fc1c9"]];

/* Pinta la pared norte. g: contexto 2D; s: píxeles por metro.
   El canvas cubre (I.w - 2 + 2·WALL_T) × WALL_H metros: x = 0 es la cara de la pared oeste. */
export function paintBackWall(g, I, s = 64) {
  const D = decorFor(I.kind);
  const W = (I.w - 2 + 2 * WALL_T) * s, H = WALL_H * s;
  const X = m => (m - 1 + WALL_T) * s;     // metros del local → píxeles del canvas
  const Y = m => H - m * s;                 // altura en metros → píxeles (0 arriba)
  const seed = I.bid * 31 + 7;
  const R = k => hash(seed + k * 13, 4471);

  // Pintura de arriba con algo de textura (manchas suaves de humedad, polvo)
  g.fillStyle = I.wall; g.fillRect(0, 0, W, H);
  for (let k = 0; k < W * H / 900; k++) {
    g.fillStyle = R(k) < 0.5 ? "rgba(0,0,0,.025)" : "rgba(255,255,255,.035)";
    const rx = R(k + 500) * W, ry = R(k + 900) * H, rr = 6 + R(k + 1300) * 22;
    g.beginPath(); g.arc(rx, ry, rr, 0, Math.PI * 2); g.fill();
  }

  // Parte baja (o toda la pared en ladrillo y piedra)
  const lowH = Math.min(WALL_H, D.lowH || 0.9), ly = Y(lowH);
  const t = D.tiles || ["#7a6a5a"];
  if (D.low === "azulejo") paintAzulejo(g, 0, ly, W, H - ly, s, t);
  else if (D.low === "blanco") paintMetro(g, 0, ly, W, H - ly, s, t);
  else if (D.low === "madera") paintWood(g, 0, ly, W, H - ly, s, t[0]);
  else if (D.low === "ladrillo") paintBrick(g, 0, ly, W, H - ly, s, t, R);
  else if (D.low === "piedra") paintStone(g, 0, ly, W, H - ly, s, t, R);
  else if (D.low === "marmol") paintMarble(g, 0, ly, W, H - ly, s, t[0], R);
  else { g.fillStyle = t[0]; g.fillRect(0, ly, W, H - ly); g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(0, ly, W, 2); }
  // remate del zócalo, rodapié y moldura de arriba
  if (lowH < WALL_H - 0.1) {
    g.fillStyle = shade(t[0], -0.35); g.fillRect(0, ly - 3, W, 4);
    g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(0, ly - 3, W, 1);
  }
  g.fillStyle = shade(t[0], -0.5); g.fillRect(0, H - 0.1 * s, W, 0.1 * s);
  g.fillStyle = "rgba(255,255,255,.15)"; g.fillRect(0, H - 0.1 * s, W, 1);
  if (D.low !== "ladrillo" && D.low !== "piedra") {
    g.fillStyle = shade(I.wall, 0.12); g.fillRect(0, 0, W, 0.08 * s);
    g.fillStyle = shade(I.wall, -0.2); g.fillRect(0, 0.08 * s, W, 2);
  }

  // Luz de las lámparas sobre la pared (las de pared mucho; las del techo cercanas, un poco)
  const lamps = roomLamps(I);
  g.save(); g.globalCompositeOperation = "lighter";
  for (const L of lamps) {
    const near = L.hang ? Math.max(0, 1 - (L.z - 1) / 3) * 0.5 : 1;
    if (near <= 0.02) continue;
    const cx = X(L.x), cy = Y(L.hang ? 2.4 : L.y), r = (L.hang ? 1.6 : 1.3) * s;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, rgba(L.color, 0.32 * near)); gr.addColorStop(1, rgba(L.color, 0));
    g.fillStyle = gr; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  }
  g.restore();
  // un poco de sombra arriba y en las esquinas (la luz viene de dentro)
  const top = g.createLinearGradient(0, 0, 0, H * 0.5);
  top.addColorStop(0, "rgba(0,0,0,.22)"); top.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = top; g.fillRect(0, 0, W, H * 0.5);
  for (const [x0, dir] of [[0, 1], [W, -1]]) {
    const sg = g.createLinearGradient(x0, 0, x0 + dir * 0.5 * s, 0);
    sg.addColorStop(0, "rgba(0,0,0,.22)"); sg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = sg; g.fillRect(dir > 0 ? 0 : W - 0.5 * s, 0, 0.5 * s, H);
  }

  // Huecos libres de la pared: lo que va pegado a ella o es alto y está cerca la tapa
  const blocked = [];
  for (const it of I.items) {
    const L = ITEM_LOOK[it.t];
    if (!L || L.shape === "flat") continue;
    const top = (L.onTop || (L.wall > 0 ? L.wall : 0)) + L.h;
    if (it.y < 1 || (it.y < 1.8 && top > 1.25) || (it.y < 2.6 && top > 1.7)) blocked.push([it.x - 0.1, it.x + it.w + 0.1]);
  }
  for (const L of lamps) if (!L.hang) blocked.push([L.x - 0.3, L.x + 0.3]);
  const free = (a, b) => a >= 1.05 && b <= I.w - 1.05 && !blocked.some(([c, d]) => a < d && b > c);
  // Adornos: se recorren los de la lista y se meten donde quepan, de izquierda a derecha
  const list = (D.deco || []).slice();
  if (!list.length) return;
  let x = 1.2 + R(1) * 0.4, k = 0, guard = 0, placed = 0;
  while (x < I.w - 1.2 && guard++ < 60) {
    const name = list[(k + Math.floor(R(2) * 2)) % list.length];
    const w = DECO_W[name] || 0.8;
    if (!free(x, x + w)) { x += 0.25; continue; }
    drawDeco(g, name, X(x), w * s, s, I, R(30 + placed), Y);
    placed++; k++;
    x += w + 0.45 + R(40 + placed) * 0.9;
  }
}

/* ---------- Zócalos ---------- */
function paintAzulejo(g, x, y, w, h, s, [c1, c2, base]) {
  const t = 0.2 * s;   // azulejo de 20 cm
  g.fillStyle = base || "#f2ece0"; g.fillRect(x, y, w, h);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let j = 0; j * t < h; j++) for (let i = 0; i * t < w; i++) {
    const tx = x + i * t, ty = y + h - (j + 1) * t;
    if (j === Math.floor(h / t) - 1 || (j + 1) * t > h - t * 0.5) {   // cenefa de arriba
      g.fillStyle = c2; g.fillRect(tx, ty, t, t);
      g.fillStyle = c1; g.beginPath(); g.moveTo(tx, ty + t / 2); g.lineTo(tx + t / 2, ty); g.lineTo(tx + t, ty + t / 2); g.lineTo(tx + t / 2, ty + t); g.fill();
    } else {
      // un cuarto de flor en cada esquina: cuatro azulejos forman una flor
      g.fillStyle = c1;
      const cx = (i % 2) ? tx : tx + t, cy = (j % 2) ? ty + t : ty;
      g.beginPath(); g.arc(cx, cy, t * 0.55, 0, Math.PI * 2); g.fill();
      g.fillStyle = c2; g.beginPath(); g.arc(cx, cy, t * 0.25, 0, Math.PI * 2); g.fill();
      g.fillStyle = c1; g.beginPath(); g.arc(tx + t / 2, ty + t / 2, t * 0.07, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(tx, ty, t, 1); g.fillRect(tx, ty, 1, t);
  }
  g.restore();
}
function paintMetro(g, x, y, w, h, s, [c1, c2]) {
  const tw = 0.2 * s, th = 0.1 * s;
  g.fillStyle = c1; g.fillRect(x, y, w, h);
  for (let j = 0; j * th < h; j++) {
    const yy = y + h - (j + 1) * th;
    g.fillStyle = "rgba(0,0,0,.1)"; g.fillRect(x, yy, w, 1);
    for (let i = -1; i * tw < w; i++) g.fillRect(x + i * tw + (j % 2 ? tw / 2 : 0), yy, 1, th);
    g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x, yy + 1, w, 1);
  }
  if (c2) { g.fillStyle = c2; g.fillRect(x, y, w, 0.06 * s); }   // filo de color
}
function paintWood(g, x, y, w, h, s, c) {
  g.fillStyle = c; g.fillRect(x, y, w, h);
  const pw = 0.45 * s;
  for (let i = 0; i * pw < w; i++) {
    g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(x + i * pw, y, 2, h);
    g.strokeStyle = "rgba(0,0,0,.12)"; g.lineWidth = 2; g.strokeRect(x + i * pw + 6, y + 8, pw - 12, h - 18);
    g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(x + i * pw + 7, y + 9, pw - 14, 2);
  }
}
function paintBrick(g, x, y, w, h, s, [c1, c2], R) {
  const bw = 0.24 * s, bh = 0.075 * s;
  g.fillStyle = "#cfc6b4"; g.fillRect(x, y, w, h);   // mortero
  let k = 0;
  for (let j = 0; j * bh < h; j++) for (let i = -1; i * bw < w; i++) {
    const r = R(900 + k++);
    g.fillStyle = r < 0.15 ? shade(c1, -0.15) : r > 0.85 ? c2 : c1;
    g.fillRect(x + i * bw + (j % 2 ? bw / 2 : 0) + 1, y + h - (j + 1) * bh + 1, bw - 2, bh - 2);
  }
  g.fillStyle = "rgba(0,0,0,.08)"; g.fillRect(x, y + h * 0.75, w, h * 0.25);   // suciedad abajo
}
function paintStone(g, x, y, w, h, s, [c1, c2], R) {
  const bh = 0.4 * s;
  g.fillStyle = shade(c1, -0.25); g.fillRect(x, y, w, h);
  let k = 0;
  for (let j = 0; j * bh < h; j++) {
    let xx = x - (j % 2) * 0.3 * s;
    while (xx < w) {
      const bw = (0.5 + R(700 + k) * 0.5) * s;
      g.fillStyle = R(800 + k++) < 0.5 ? c1 : c2;
      g.fillRect(xx + 2, y + h - (j + 1) * bh + 2, bw - 4, bh - 4);
      xx += bw;
    }
  }
}
function paintMarble(g, x, y, w, h, s, c, R) {
  g.fillStyle = c; g.fillRect(x, y, w, h);
  g.strokeStyle = "rgba(120,100,80,.25)"; g.lineWidth = 1;
  for (let k = 0; k < w / 30; k++) {
    g.beginPath(); g.moveTo(x + R(k) * w, y); g.bezierCurveTo(x + R(k + 1) * w, y + h * 0.3, x + R(k + 2) * w, y + h * 0.6, x + R(k + 3) * w, y + h); g.stroke();
  }
  for (let i = 0; i * 0.6 * s < w; i++) { g.fillStyle = "rgba(0,0,0,.1)"; g.fillRect(x + i * 0.6 * s, y, 1, h); }
}

/* ---------- Adornos ---------- */
function frame(g, x, y, w, h, c = "#5a3a22", inner = "#f2ece0") {
  g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x + 3, y + 4, w, h);
  g.fillStyle = c; g.fillRect(x, y, w, h);
  g.fillStyle = shade(c, 0.25); g.fillRect(x, y, w, 2);
  g.fillStyle = inner; g.fillRect(x + 4, y + 4, w - 8, h - 8);
}
function txt(g, str, x, y, size, color, weight = "bold", font = "system-ui, sans-serif") {
  g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(str, x, y);
}

function drawDeco(g, name, x, w, s, I, r, Y) {
  switch (name) {
    case "cuadro": {          // paisaje: la Albufera al atardecer o un campo de naranjos
      const h = 0.6 * s, y = Y(1.95);
      frame(g, x, y, w, h, r < 0.5 ? "#6b4a2e" : "#b08a3a");
      const ix = x + 5, iy = y + 5, iw = w - 10, ih = h - 10;
      const sky = g.createLinearGradient(0, iy, 0, iy + ih);
      sky.addColorStop(0, r < 0.5 ? "#f2a65a" : "#8ec5e8"); sky.addColorStop(1, r < 0.5 ? "#f6dca0" : "#e8f2f4");
      g.fillStyle = sky; g.fillRect(ix, iy, iw, ih);
      if (r < 0.5) {
        g.fillStyle = "#f8e08a"; g.beginPath(); g.arc(ix + iw * 0.7, iy + ih * 0.5, ih * 0.14, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#5a7a8a"; g.fillRect(ix, iy + ih * 0.62, iw, ih * 0.38);
        g.fillStyle = "#2a3a3a"; g.fillRect(ix + iw * 0.2, iy + ih * 0.55, iw * 0.25, 3);   // barca
        g.fillRect(ix + iw * 0.3, iy + ih * 0.3, 1, ih * 0.27);
      } else {
        g.fillStyle = "#6a8a3a"; g.fillRect(ix, iy + ih * 0.6, iw, ih * 0.4);
        for (let k = 0; k < 5; k++) {
          const tx = ix + iw * (0.1 + k * 0.2);
          g.fillStyle = "#2f5f2a"; g.beginPath(); g.arc(tx, iy + ih * 0.62, ih * 0.14, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#f0902a"; g.fillRect(tx - 2, iy + ih * 0.58, 3, 3); g.fillRect(tx + 3, iy + ih * 0.65, 3, 3);
        }
      }
      break;
    }
    case "cartel": {
      const h = 0.85 * s, y = Y(2.05), [bg, fg] = POSTER_C[Math.floor(r * POSTER_C.length)];
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(x + 2, y + 3, w, h);
      g.fillStyle = bg; g.fillRect(x, y, w, h);
      g.fillStyle = fg; g.beginPath(); g.arc(x + w / 2, y + h * 0.38, w * 0.28, 0, Math.PI * 2); g.fill();
      g.fillStyle = bg; g.beginPath(); g.arc(x + w / 2 + w * 0.1, y + h * 0.33, w * 0.16, 0, Math.PI * 2); g.fill();
      txt(g, POSTERS[Math.floor(r * 97) % POSTERS.length], x + w / 2, y + h * 0.75, Math.max(7, w / 6), fg);
      g.fillStyle = fg; g.fillRect(x + w * 0.2, y + h * 0.86, w * 0.6, 2);
      g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(x + w - 6, y, 6, 6);   // esquina despegada
      break;
    }
    case "reloj": {
      const cx = x + w / 2, cy = Y(2.1), rr = w * 0.42;
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(cx + 2, cy + 3, rr, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#2a2a2a"; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#f4f2ea"; g.beginPath(); g.arc(cx, cy, rr - 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#2a2a2a";
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.fillRect(cx + Math.cos(a) * (rr - 6) - 1, cy + Math.sin(a) * (rr - 6) - 1, 2, 2); }
      g.strokeStyle = "#1a1a1a"; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + rr * 0.45 * Math.cos(r * 6), cy + rr * 0.45 * Math.sin(r * 6)); g.stroke();
      g.lineWidth = 1; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, cy - rr * 0.7); g.stroke();
      break;
    }
    case "pizarra": {         // menú del día escrito con tiza
      const h = 0.7 * s, y = Y(2.0);
      frame(g, x, y, w, h, "#7a5a3a", "#243028");
      txt(g, "MENÚ DEL DÍA", x + w / 2, y + 13, 9, "#f2efe4");
      g.fillStyle = "rgba(242,239,228,.7)";
      for (let k = 0; k < 4; k++) g.fillRect(x + 10, y + 24 + k * 7, (w - 20) * (0.5 + hash(k, r * 99) * 0.4), 2);
      txt(g, `${10 + Math.floor(r * 5)},50 €`, x + w - 22, y + h - 11, 9, "#f2d14b");
      break;
    }
    case "senyera": {         // bandera valenciana
      const h = 0.6 * s, y = Y(2.05);
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(x + 2, y + 3, w, h);
      g.fillStyle = "#f2c230"; g.fillRect(x, y, w, h);
      g.fillStyle = "#c9302c"; for (let k = 0; k < 4; k++) g.fillRect(x, y + h * (k * 2 + 1) / 9, w, h / 9);
      g.fillStyle = "#2a4fa0"; g.fillRect(x, y, w * 0.22, h);
      g.fillStyle = "#c9302c"; g.fillRect(x + w * 0.22, y, 2, h);
      break;
    }
    case "precios": case "ofertas": {
      const offer = name === "ofertas", h = (offer ? 0.4 : 0.55) * s, y = Y(offer ? 2.25 : 2.1);
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(x + 2, y + 3, w, h);
      g.fillStyle = offer ? "#c9302c" : "#f4f2ea"; g.fillRect(x, y, w, h);
      if (offer) { txt(g, "OFERTAS", x + w * 0.4, y + h / 2, 15, "#f2d14b", "900"); txt(g, "-30%", x + w * 0.82, y + h / 2, 12, "#ffffff", "900"); break; }
      g.fillStyle = "#2a2a2a";
      for (let k = 0; k < 3; k++) {
        const yy = y + 9 + k * 10;
        g.fillRect(x + 8, yy, w * 0.45, 3);
        txt(g, `${1 + Math.floor(hash(k, r * 77) * 9)},${Math.floor(hash(r * 55, k) * 9)}0`, x + w - 22, yy + 1, 8, "#c9302c");
      }
      break;
    }
    case "calendario": {
      const h = 0.5 * s, y = Y(1.9);
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(x + 2, y + 3, w, h);
      g.fillStyle = "#f4f2ea"; g.fillRect(x, y, w, h);
      g.fillStyle = r < 0.5 ? "#c9302c" : "#2a6fa8"; g.fillRect(x, y, w, h * 0.45);
      g.fillStyle = "#9a9a9a";
      for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) g.fillRect(x + 3 + i * (w - 6) / 5, y + h * 0.52 + j * 5, 2, 2);
      break;
    }
    case "retablo": {         // panel de azulejos pintados a mano, como en los zaguanes antiguos
      const h = 1.0 * s, y = Y(2.25), t = 0.2 * s;
      g.fillStyle = "#f2ece0"; g.fillRect(x, y, w, h);
      g.fillStyle = "#e8c84a"; g.fillRect(x, y, w, 0.1 * s); g.fillRect(x, y + h - 0.1 * s, w, 0.1 * s);
      g.fillStyle = "#2f5f9a";
      g.beginPath(); g.arc(x + w / 2, y + h * 0.42, w * 0.3, Math.PI, 0); g.lineTo(x + w * 0.8, y + h * 0.85); g.lineTo(x + w * 0.2, y + h * 0.85); g.closePath(); g.fill();
      g.fillStyle = "#f2ece0"; g.beginPath(); g.arc(x + w / 2, y + h * 0.42, w * 0.22, Math.PI, 0); g.lineTo(x + w * 0.72, y + h * 0.82); g.lineTo(x + w * 0.28, y + h * 0.82); g.closePath(); g.fill();
      g.fillStyle = "#2f5f9a"; g.beginPath(); g.arc(x + w / 2, y + h * 0.4, w * 0.07, 0, Math.PI * 2); g.fill();
      g.fillRect(x + w * 0.44, y + h * 0.47, w * 0.12, h * 0.3);
      g.strokeStyle = "#e8c84a"; g.lineWidth = 2; g.beginPath(); g.arc(x + w / 2, y + h * 0.4, w * 0.1, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "rgba(0,0,0,.1)";
      for (let k = 1; k * t < w; k++) g.fillRect(x + k * t, y, 1, h);
      for (let k = 1; k * t < h; k++) g.fillRect(x, y + k * t, w, 1);
      break;
    }
    case "plafon": case "buzonera": {   // tablón de la comunidad con avisos
      const h = 0.6 * s, y = Y(1.9);
      frame(g, x, y, w, h, "#6b4a2e", "#c9a06a");
      for (let k = 0; k < 5; k++) {
        g.fillStyle = ["#f4f2ea", "#f2e08a", "#bfe0ea"][k % 3];
        const px = x + 7 + hash(k, r * 31) * (w - 30), py = y + 7 + hash(r * 17, k) * (h - 28);
        g.fillRect(px, py, 18, 20);
        g.fillStyle = "#c9302c"; g.fillRect(px + 8, py + 1, 2, 2);
      }
      break;
    }
    case "extintor": {
      const y = Y(1.3);
      g.fillStyle = "#c9302c"; g.fillRect(x + w * 0.3, y, w * 0.4, 0.55 * s);
      g.fillStyle = "#1a1a1a"; g.fillRect(x + w * 0.35, y - 6, w * 0.3, 6);
      g.fillStyle = "#c9302c"; g.fillRect(x + w * 0.1, Y(1.85), w * 0.8, 0.25 * s);
      g.fillStyle = "#ffffff"; g.fillRect(x + w * 0.3, Y(1.76), w * 0.4, 0.08 * s);
      break;
    }
    case "ventana": {         // ventana alta con rejas y luz de la calle
      const h = 0.9 * s, y = Y(2.3);
      g.fillStyle = shade(I.wall, -0.3); g.fillRect(x - 4, y - 4, w + 8, h + 8);
      const gl = g.createLinearGradient(0, y, 0, y + h);
      gl.addColorStop(0, "#f8f2d8"); gl.addColorStop(1, "#c9d6da");
      g.fillStyle = gl; g.fillRect(x, y, w, h);
      g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x + 4, y + 4, w * 0.3, h - 8);
      g.fillStyle = "#3a3a3a";
      for (let k = 1; k < 5; k++) g.fillRect(x + k * w / 5 - 1, y, 2, h);
      g.fillRect(x, y + h / 2 - 1, w, 2);
      break;
    }
    case "cruz": {            // cruz verde de farmacia
      const c = 0.6 * s, y = Y(2.25), u = c / 3;
      g.fillStyle = "rgba(60,200,100,.25)"; g.fillRect(x - 4, y - 4, c + 8, c + 8);
      g.fillStyle = "#2fbf5a"; g.fillRect(x + u, y, u, c); g.fillRect(x, y + u, c, u);
      g.fillStyle = "#b8f5c8"; g.fillRect(x + u + 3, y + 3, u - 6, c - 6); g.fillRect(x + 3, y + u + 3, c - 6, u - 6);
      break;
    }
    case "titulo": {
      const h = 0.4 * s, y = Y(1.9);
      frame(g, x, y, w, h, "#2a2a2a", "#f4efe0");
      g.fillStyle = "#8a7a5a"; for (let k = 0; k < 3; k++) g.fillRect(x + 8, y + 9 + k * 4, w - 16, 1);
      g.fillStyle = "#c9302c"; g.beginPath(); g.arc(x + w - 11, y + h - 9, 4, 0, Math.PI * 2); g.fill();
      break;
    }
    case "mapamundi": {
      const h = 0.7 * s, y = Y(2.05);
      frame(g, x, y, w, h, "#3a3a3a", "#9ecae0");
      g.fillStyle = "#8ab06a";
      for (const [a, b2, c] of [[0.2, 0.35, 0.12], [0.3, 0.7, 0.09], [0.52, 0.4, 0.1], [0.55, 0.68, 0.11], [0.75, 0.4, 0.14], [0.85, 0.75, 0.06]]) {
        g.beginPath(); g.ellipse(x + w * a, y + h * b2, w * c, h * c * 1.3, a * 3, 0, Math.PI * 2); g.fill();
      }
      break;
    }
    case "fotos": {           // fotos de peinados
      const h = 0.45 * s, y = Y(2.0), n = 3, fw = (w - 16) / n;
      for (let k = 0; k < n; k++) {
        const fx = x + k * (fw + 8);
        frame(g, fx, y, fw, h, "#1a1a1a", ["#f2d6c9", "#d6e2f2", "#e8d6f2"][k]);
        g.fillStyle = "#e0b090"; g.beginPath(); g.arc(fx + fw / 2, y + h * 0.55, fw * 0.17, 0, Math.PI * 2); g.fill();
        g.fillStyle = ["#2a1a10", "#c9a040", "#8a2a2a"][(k + Math.floor(r * 3)) % 3];
        g.beginPath(); g.arc(fx + fw / 2, y + h * 0.48, fw * 0.21, Math.PI, 0); g.fill();
      }
      break;
    }
    case "neon": {            // letrero de neón
      const h = 0.45 * s, y = Y(2.25), word = I.kind === "apuestas" ? "APUESTAS" : "OPEN";
      g.fillStyle = "#14121a"; g.fillRect(x, y, w, h);
      g.save(); g.shadowColor = "#ff4fa0"; g.shadowBlur = 12;
      txt(g, word, x + w / 2, y + h / 2, Math.min(h * 0.6, w / word.length * 1.3), "#ff9fd0", "900");
      g.shadowColor = "#3fc1c9"; g.strokeStyle = "#8af0f0"; g.lineWidth = 2; g.strokeRect(x + 4, y + 4, w - 8, h - 8);
      g.restore();
      break;
    }
    case "herramientas": {    // panel perforado con siluetas de herramientas
      const h = 0.8 * s, y = Y(2.1);
      g.fillStyle = "#c9b48a"; g.fillRect(x, y, w, h);
      g.fillStyle = "rgba(0,0,0,.25)";
      for (let j = 6; j < h; j += 9) for (let i = 6; i < w; i += 9) g.fillRect(x + i, y + j, 1.5, 1.5);
      g.fillStyle = "#4a4a4a";
      for (let k = 0; k < 6; k++) {
        const tx = x + 10 + k * (w - 20) / 6, th = 20 + hash(k, r * 9) * 24;
        g.fillRect(tx, y + 10, 4, th); g.fillRect(tx - 3, y + 10, 10, 6);
      }
      g.fillStyle = "#c9302c"; g.fillRect(x + w - 26, y + h - 22, 18, 14);
      break;
    }
    case "peligro": {
      const c = w, y = Y(1.95);
      g.fillStyle = "#f2c230"; g.beginPath(); g.moveTo(x + c / 2, y); g.lineTo(x + c, y + c * 0.88); g.lineTo(x, y + c * 0.88); g.closePath(); g.fill();
      g.strokeStyle = "#1a1a1a"; g.lineWidth = 2; g.stroke();
      txt(g, "!", x + c / 2, y + c * 0.55, c * 0.5, "#1a1a1a", "900");
      break;
    }
    case "grafiti": {
      const y = Y(1.5), cols = ["#e0559b", "#3fc1c9", "#f2d14b", "#7ad44a", "#ffffff"];
      g.save(); g.lineCap = "round"; g.lineJoin = "round";
      g.strokeStyle = "#1d1d1d"; g.lineWidth = 7; scribble(g, x, y, w, r);
      g.strokeStyle = cols[Math.floor(r * cols.length)]; g.lineWidth = 4; scribble(g, x, y, w, r);
      g.restore();
      break;
    }
    case "estampa": {
      const h = 0.9 * s, y = Y(2.3);
      frame(g, x, y, w, h, "#b08a3a", "#3a2a4a");
      g.fillStyle = "rgba(255,220,140,.8)"; g.beginPath(); g.arc(x + w / 2, y + h * 0.3, w * 0.18, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e0c0a0"; g.beginPath(); g.arc(x + w / 2, y + h * 0.3, w * 0.1, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#2a4fa0"; g.beginPath(); g.moveTo(x + w / 2, y + h * 0.38); g.lineTo(x + w * 0.75, y + h * 0.88); g.lineTo(x + w * 0.25, y + h * 0.88); g.closePath(); g.fill();
      break;
    }
    case "vidriera": {        // vidriera de colores en arco
      const h = 1.4 * s, y = Y(2.5);
      g.save(); g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); g.clip();
      const cols = ["#c9302c", "#2a4fa0", "#f2c230", "#2f7d4f", "#7a3a8a", "#e8e0c0"];
      for (let j = 0; j < h; j += 12) for (let i = 0; i < w; i += 12) { g.fillStyle = cols[Math.floor(hash(i + j * 7, r * 50) * cols.length)]; g.fillRect(x + i, y + j, 12, 12); }
      g.fillStyle = "#1a1a1a"; for (let i = 0; i < w; i += 12) g.fillRect(x + i, y, 1.5, h); for (let j = 0; j < h; j += 12) g.fillRect(x, y + j, w, 1.5);
      g.restore();
      g.strokeStyle = "#6a6050"; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.stroke();
      break;
    }
  }
}
function scribble(g, x, y, w, r) {
  g.beginPath();
  let px = x + 4, py = y + 10;
  g.moveTo(px, py);
  for (let k = 0; k < 9; k++) {
    px = x + 4 + (k + 1) * (w - 8) / 9;
    py = y + 4 + hash(k, r * 333) * 28;
    g.quadraticCurveTo(px - 6, y + hash(r * 21, k) * 34, px, py);
  }
  g.stroke();
}

// "#rrggbb" + alfa → "rgba(...)"
export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
