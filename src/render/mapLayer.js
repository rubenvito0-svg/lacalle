/* =====================================================================
   DIBUJO ESTÁTICO DEL MAPA
   El barrio es demasiado grande para un único canvas, así que se pinta
   por regiones (trozos) que groundChunks.js genera y guarda bajo demanda.
   drawMapRegion(g, x0, y0, w, h, {flat}) pinta las casillas [x0, x0+w) ×
   [y0, y0+h) en un contexto cuyo origen ya es la esquina de la región.
     flat = true  → vista 2D: edificios, árboles y mobiliario pintados
     flat = false → solo el suelo, como textura del render 3D
   ===================================================================== */
import { T } from "../config.js";
import { hash, tc } from "../util.js";
import {
  GRID, ROAD, WALK, PLAZA, TREE, WATER, DIRT, BUILD, GRASS, MEDIAN,
  BUILDINGS, TREES, BENCHES, PROPS, ZONES, FOUNTAINS, LABELS, INTERSECTIONS, STREETS, CORE, coreAt,
  LAMPS, STOPS, districtAt,
} from "../data/map.js";
import { tileAt } from "../sim/map.js";
import { SCENE_PROPS } from "../data/scenes.js";
import { CAMPO, PORTERIA, PORTERIA_CRIOS } from "../data/plaza.js";
import { shade, roundRect } from "./util.js";

export function drawBuilding(g, b) {
  const px = b.x * T, py = b.y * T, pw = b.w * T, ph = b.h * T;
  const r0 = hash(b.x, b.y);

  // sombra, fachada (borde) y azotea (terrat)
  g.fillStyle = "rgba(0,0,0,.30)"; g.fillRect(px + 6, py + 6, pw, ph);
  g.fillStyle = shade(b.color, -0.28); g.fillRect(px, py, pw, ph);
  g.fillStyle = b.color; g.fillRect(px + 3, py + 3, pw - 6, ph - 6);
  g.fillStyle = shade(b.color, 0.28); g.fillRect(px + 8, py + 8, pw - 16, ph - 16);

  // Cubiertas según el barrio (los edificios del núcleo mantienen su terrat)
  if (!b.core && b.style === "antic" && r0 < 0.6) {
    // tejado de teja árabe
    g.fillStyle = "#a8583a"; g.fillRect(px + 3, py + 3, pw - 6, ph - 6);
    g.fillStyle = "#94492f";
    for (let yy = py + 6; yy < py + ph - 4; yy += 6) g.fillRect(px + 3, yy, pw - 6, 2);
    g.fillStyle = "#b86a4a"; g.fillRect(px + 3, py + ph / 2 - 2, pw - 6, 4);   // cumbrera
    return drawDoorAndSign(g, b, px, py, pw, ph);
  }
  if (b.style === "industrial") {
    // chapa ondulada de nave
    g.fillStyle = "#8c9196"; g.fillRect(px + 2, py + 2, pw - 4, ph - 4);
    g.fillStyle = "#7a7f84";
    for (let xx = px + 4; xx < px + pw - 2; xx += 6) g.fillRect(xx, py + 2, 2, ph - 4);
    g.fillStyle = "rgba(140,80,40,.25)"; g.fillRect(px + 2 + r0 * (pw - 30), py + 6, 24, ph * 0.4);   // óxido
    g.fillStyle = "rgba(200,230,240,.35)"; g.fillRect(px + pw / 2 - 6, py + 6, 12, ph - 12);          // lucernario
    return drawDoorAndSign(g, b, px, py, pw, ph);
  }

  // manchas de humedad y desgaste
  for (let k = 0; k < 5; k++) {
    const r = hash(b.x * 7 + k, b.y * 13 + k);
    g.fillStyle = `rgba(70,45,25,${0.06 + r * 0.08})`;
    g.beginPath();
    g.ellipse(px + 12 + r * (pw - 24), py + 12 + hash(k, b.x) * (ph - 24), 5 + r * 10, 3 + r * 6, r * 3, 0, Math.PI * 2);
    g.fill();
  }

  // persianas verdes en los bordes que dan a la calle
  for (let i = b.x; i < b.x + b.w; i++) {
    for (let j = b.y; j < b.y + b.h; j++) {
      const x = i * T, y = j * T;
      const isDoor = (i === b.door[0] && j === b.door[1]);
      g.fillStyle = hash(i, j) < 0.25 ? "#7c8a5a" : "#4f6e45";
      if (j === b.y + b.h - 1 && tileAt(i, j + 1) !== BUILD && !(isDoor && b.door[2] === "S")) g.fillRect(x + 8, y + T - 6, 16, 3);
      if (j === b.y && tileAt(i, j - 1) !== BUILD && !(isDoor && b.door[2] === "N")) g.fillRect(x + 8, y + 3, 16, 3);
      if (i === b.x && tileAt(i - 1, j) !== BUILD && !(isDoor && b.door[2] === "W")) g.fillRect(x + 3, y + 8, 3, 16);
      if (i === b.x + b.w - 1 && tileAt(i + 1, j) !== BUILD && !(isDoor && b.door[2] === "E")) g.fillRect(x + T - 6, y + 8, 3, 16);
    }
  }

  // depósito de agua, antena y tendederos en las fincas
  g.fillStyle = "#e9e4da"; g.strokeStyle = "#777"; g.lineWidth = 1;
  g.beginPath(); g.arc(px + pw - 20, py + 20, 7, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = "#555"; g.beginPath();
  g.moveTo(px + 18, py + 16); g.lineTo(px + 30, py + 16); g.moveTo(px + 24, py + 12); g.lineTo(px + 24, py + 22); g.stroke();
  if (b.finca) {
    const lines = Math.max(1, Math.floor(ph / 80));
    for (let k = 0; k < lines; k++) {
      const ly = py + 40 + k * 34 + r0 * 10;
      if (ly > py + ph - 14) break;
      g.strokeStyle = "rgba(60,60,60,.6)"; g.beginPath(); g.moveTo(px + 14, ly); g.lineTo(px + pw - 14, ly); g.stroke();
      const colors = ["#e8e8e8", "#3c6fb6", "#d65a5a", "#f0c84a", "#7a5aa8", "#ffffff"];
      for (let c = 0; c < 5; c++) {
        const cx = px + 18 + c * ((pw - 40) / 5) + hash(c, k + b.x) * 6;
        g.fillStyle = colors[Math.floor(hash(c + k, b.y + c) * colors.length)];
        g.fillRect(cx, ly, 7, 9 + hash(c, k) * 5);
      }
    }
  }

  drawDoorAndSign(g, b, px, py, pw, ph);
}

// Puerta (con un felpudo de luz para que se vea que se puede entrar), toldo y rótulo
function drawDoorAndSign(g, b, px, py, pw, ph) {
  const [dx, dy, side] = b.door;
  g.fillStyle = "#3a2618";
  if (side === "S") g.fillRect(dx * T + 8, (dy + 1) * T - 5, 16, 5);
  if (side === "N") g.fillRect(dx * T + 8, dy * T, 16, 5);
  if (side === "W") g.fillRect(dx * T, dy * T + 8, 5, 16);
  if (side === "E") g.fillRect((dx + 1) * T - 5, dy * T + 8, 5, 16);
  g.fillStyle = "rgba(255,220,150,.35)";
  if (side === "S") g.fillRect(dx * T + 9, (dy + 1) * T, 14, 3);
  if (side === "N") g.fillRect(dx * T + 9, dy * T - 3, 14, 3);

  // toldo de los comercios del barrio, en la fachada de la puerta
  if (!b.core && b.name && b.style !== "industrial" && (side === "S" || side === "N")) {
    const aw = Math.min(pw - 8, 3 * T), ax = Math.max(px + 4, Math.min(px + pw - 4 - aw, dx * T + T / 2 - aw / 2));
    const ay = side === "S" ? py + ph - 7 : py;
    for (let k = 0; k < aw / 8; k++) {
      g.fillStyle = k % 2 ? "#f1ece0" : (b.sign || "#7a2e2e");
      g.fillRect(ax + k * 8, ay, Math.min(8, ax + aw - (ax + k * 8)), 7);
    }
  }

  // bar: banda de azulejos y toldo a rayas sobre la terraza
  if (b.bar) {
    for (let k = 0; k < pw / 8; k++) {
      g.fillStyle = k % 2 ? "#2f5ea8" : "#f2efe6";
      g.fillRect(px + k * 8, py + ph - 14, 8, 6);
    }
    for (let k = 0; k < 12; k++) {
      g.fillStyle = k % 2 ? "#f1ece0" : "#2f7d4f";
      g.fillRect(px + 8 + k * ((pw - 16) / 12), py + ph - 8, (pw - 16) / 12 + 0.5, 14);
    }
  }

  // rótulo discreto
  if (b.name) {
    g.font = "bold 11px system-ui, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    const tw = g.measureText(b.name).width + 10;
    const cx = px + pw / 2, cy = py + ph / 2 - (b.bar ? 6 : 0);
    g.fillStyle = b.sign || "rgba(30,25,20,.75)";
    roundRect(g, cx - tw / 2, cy - 9, tw, 18, 4); g.fill();
    g.fillStyle = b.name === "Compro Oro" ? "#ffd34d" : "#fff";
    g.fillText(b.name, cx, cy + 1);
  }
}

// ¿Toca el rectángulo (en casillas) la región, con un margen?
const hits = (x, y, w, h, R, m = 1) => x + w > R.x0 - m && x < R.x1 + m && y + h > R.y0 - m && y < R.y1 + m;

// Acera según el barrio: adoquín ocre en Ciutat Vella, panot en el Eixample,
// losa lisa en los bloques nuevos, baldosa gastada en los barrios obreros y
// hormigón con manchas de aceite en el puerto.
function drawSidewalk(g, x, y, r, style) {
  if (style === "antic") {
    g.fillStyle = "#bba48a"; g.fillRect(x, y, T, T);
    g.fillStyle = "#a99278";
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? 4 : 0;
      for (let k = -1; k < 4; k++) g.fillRect(x + off + k * 8, y + row * 8 + 7, 7, 1);
      for (let k = 0; k < 4; k++) g.fillRect(x + off + k * 8 + 7, y + row * 8, 1, 8);
    }
    if (r < 0.1) { g.fillStyle = "rgba(60,40,20,.16)"; g.fillRect(x + r * 200 % 22, y + 9, 9, 6); }
  } else if (style === "eixample") {
    g.fillStyle = "#c4bfb4"; g.fillRect(x, y, T, T);
    g.strokeStyle = "#b1ab9f"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
    g.fillStyle = "#b6b0a4";
    for (let k = 0; k < 4; k++) g.fillRect(x + 6 + (k % 2) * 14, y + 6 + Math.floor(k / 2) * 14, 6, 6);
  } else if (style === "residencial") {
    // La Sèquia: adoquín de hormigón rojizo en espiga, con hierbajos en las juntas
    g.fillStyle = "#b8968a"; g.fillRect(x, y, T, T);
    for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) {
      const v = hash(i3(x, k), y + row);
      g.fillStyle = v < 0.4 ? "#ad8a7e" : v < 0.8 ? "#b39184" : "#a27f73";
      if ((row + k) % 2) g.fillRect(x + k * 8 + 1, y + row * 8 + 1, 7, 6);
      else g.fillRect(x + k * 8 + 1, y + row * 8 + 1, 6, 6);
    }
    g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(x, y, T, 1);
    if (r < 0.08) { g.fillStyle = "rgba(90,120,60,.45)"; g.fillRect(x + 7, y + 3 + r * 100 % 20, 1, 6); g.fillRect(x + 23, y + 9, 1, 5); }   // hierbajo en la junta
  } else if (style === "teatre") {
    // Barri del Teatre: baldosa hidráulica de flor (crema, teja y verde), gastada
    const c = r < 0.85 ? ["#d9c7a8", "#b0583c", "#4f6e52"] : ["#cdb998", "#9e5038", "#4a6650"];
    g.fillStyle = c[0]; g.fillRect(x, y, T, T);
    g.fillStyle = c[1];
    for (const [a, b] of [[0, 0], [T, 0], [0, T], [T, T]]) { g.beginPath(); g.arc(x + a, y + b, 7, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = c[2];
    g.beginPath(); g.moveTo(x + 16, y + 6); g.lineTo(x + 26, y + 16); g.lineTo(x + 16, y + 26); g.lineTo(x + 6, y + 16); g.closePath(); g.fill();
    g.fillStyle = c[0]; g.beginPath(); g.arc(x + 16, y + 16, 3.5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(60,40,30,.18)"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
    if (r > 0.9) { g.fillStyle = "rgba(40,30,20,.16)"; g.fillRect(x + 3, y + 18, 12, 9); }   // baldosa rota
  } else if (style === "industrial") {
    g.fillStyle = "#94918a"; g.fillRect(x, y, T, T);
    g.fillStyle = "#88857e"; g.fillRect(x, y + T - 2, T, 2);
    if (r < 0.3) { g.fillStyle = "rgba(20,20,25,.22)"; g.beginPath(); g.ellipse(x + 8 + r * 50, y + 16, 7 + r * 10, 4 + r * 5, r * 3, 0, Math.PI * 2); g.fill(); }
    if (r > 0.8) { g.strokeStyle = "rgba(40,40,40,.35)"; g.beginPath(); g.moveTo(x + 3, y + 5); g.lineTo(x + 14, y + 13); g.lineTo(x + 12, y + 24); g.stroke(); }
  } else {   // obrer: baldosa gris gastada, chicles y alguna rota
    g.fillStyle = "#aea79a"; g.fillRect(x, y, T, T);
    g.strokeStyle = "#9d968a"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
    g.fillStyle = "#a59e91";
    for (let k = 0; k < 4; k++) g.fillRect(x + 6 + (k % 2) * 14, y + 6 + Math.floor(k / 2) * 14, 6, 6);
    if (r < 0.12) { g.fillStyle = "rgba(40,30,20,.2)"; g.beginPath(); g.arc(x + 16, y + 16, 5, 0, Math.PI * 2); g.fill(); }
    if (r > 0.88) { g.fillStyle = "#958e82"; g.fillRect(x + 2, y + 2, 13, 13); }   // baldosa cambiada
    if (r > 0.5 && r < 0.508) drawRayuela(g, x, y);                                  // los críos de Sant Vicent
    g.fillStyle = "rgba(30,30,30,.35)";
    for (let k = 0; k < 3; k++) if (hash(i3(x, k), y) < 0.25) g.fillRect(x + hash(k, x) * 28, y + hash(y, k) * 28, 2, 2);
  }
}
const i3 = (a, b) => a * 3 + b;

// Rayuela pintada con tiza
function drawRayuela(g, x, y) {
  g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1;
  for (let k = 0; k < 3; k++) g.strokeRect(x + 11, y + 2 + k * 9, 10, 9);
  g.strokeRect(x + 3, y + 11, 8, 9); g.strokeRect(x + 21, y + 11, 8, 9);
  g.fillStyle = "rgba(255,160,200,.6)"; g.fillRect(x + 14, y + 5, 3, 3);
}

// Carril bici pintado en las aceras del Eixample que dan a una avenida
const AVENUES = STREETS.filter(s => s.kind === "avenida");
const onAvenue = (i, j) => AVENUES.some(s => i >= s.x && i < s.x + s.w && j >= s.y && j < s.y + s.h);
function drawBikeLane(g, i, j) {
  const x = i * T, y = j * T;
  const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]].filter(([a, b]) => tileAt(i + a, j + b) === ROAD && onAvenue(i + a, j + b));
  if (sides.length !== 1) return;
  const [a, b] = sides[0];
  g.fillStyle = "#9a4a3e";
  if (b) g.fillRect(x, y + (b < 0 ? 4 : 10), T, 18); else g.fillRect(x + (a < 0 ? 4 : 10), y, 18, T);
  g.fillStyle = "rgba(255,255,255,.75)";
  if (b) { const yy = y + (b < 0 ? 4 : 27); for (let k = 0; k < 2; k++) g.fillRect(x + 3 + k * 16, yy, 10, 1); }
  else { const xx = x + (a < 0 ? 4 : 27); for (let k = 0; k < 2; k++) g.fillRect(xx, y + 3 + k * 16, 1, 10); }
  if ((i * 7 + j * 3) % 9 === 0) {   // bici pintada
    const cx = b ? x + 16 : x + (a < 0 ? 13 : 19), cy = b ? y + (b < 0 ? 13 : 19) : y + 16;
    g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 1.2;
    g.beginPath(); g.arc(cx - 5, cy + 2, 3, 0, Math.PI * 2); g.arc(cx + 5, cy + 2, 3, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx - 5, cy + 2); g.lineTo(cx - 1, cy - 3); g.lineTo(cx + 5, cy + 2); g.moveTo(cx - 1, cy - 3); g.lineTo(cx + 2, cy - 3); g.stroke();
  }
}

// Vías del tren del puerto, empotradas en las calles de El Port
function drawRails(g, i, j) {
  const s = STREETS.find(s => s.kind === "calle" && s.axis === "h" && j >= s.y && j < s.y + s.h && i >= s.x && i < s.x + s.w);
  if (!s) return;
  const x = i * T, y = j * T, cross = s.axis === "h" ? tileAt(i, s.y - 1) === ROAD : tileAt(s.x - 1, j) === ROAD;
  const off = s.axis === "h" ? (j - s.y) * T : (i - s.x) * T;          // 0 o T dentro de la calle
  const rails = [T * 0.6, s.h * T - T * 0.6].map(v => v - off).filter(v => v >= 0 && v < T);
  for (const v of rails) {
    g.fillStyle = "#2e2c2e"; s.axis === "h" ? g.fillRect(x, y + v - 2, T, 4) : g.fillRect(x + v - 2, y, 4, T);
    g.fillStyle = cross ? "#7a7670" : "#8f8a82"; s.axis === "h" ? g.fillRect(x, y + v - 1, T, 1.5) : g.fillRect(x + v - 1, y, 1.5, T);
  }
}

function drawTile(g, i, j) {
  let t = GRID[j][i];
  const x = i * T, y = j * T, r = hash(i, j);
  const D = districtAt(i, j);
  const style = D.id === "teatre" ? "teatre" : D.style;
  // árbol en el césped o en la mediana: el suelo es el de alrededor
  if (t === TREE) for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
    const n = tileAt(a, b);
    if (n === GRASS || n === MEDIAN) { t = n; break; }
  }
  if (t === ROAD) {
    if (style === "antic") {
      // calles de Ciutat Vella: adoquinado (cada piedra con su tono)
      g.fillStyle = "#3f3b36"; g.fillRect(x, y, T, T);
      for (let row = 0; row < 5; row++) {
        const off = row % 2 ? -3 : 0;
        for (let k = 0; k < 6; k++) {
          const v = hash(i * 6 + k, j * 5 + row);
          g.fillStyle = v < 0.33 ? "#6a635a" : v < 0.66 ? "#5e584f" : "#736b61";
          g.fillRect(x + off + k * 6 + 1, y + row * 6.4 + 1, 5, 5);
        }
      }
    } else {
      g.fillStyle = style === "industrial" ? "#4c4a4e" : "#47454b"; g.fillRect(x, y, T, T);
      if (r < 0.35) { g.fillStyle = "#3e3c42"; g.fillRect(x + (r * 60) % 26, y + (r * 90) % 26, 5, 3); }
      if (r > (style === "industrial" || style === "obrer" ? 0.8 : 0.93)) { g.fillStyle = "#38363b"; g.fillRect(x + 4, y + 10, 12 + r * 8, 8); } // bache parcheado
    }
    if (style === "industrial") {
      // El Port: manchas de aceite y marcas amarillas de carga y descarga
      if (r > 0.6 && r < 0.68) { g.fillStyle = "rgba(15,15,20,.3)"; g.beginPath(); g.ellipse(x + 16, y + 14, 9, 5, r * 3, 0, Math.PI * 2); g.fill(); }
      if (D.id === "port" && (i + j * 3) % 37 === 0) { g.fillStyle = "rgba(230,190,40,.7)"; for (let k = 0; k < 4; k++) g.fillRect(x + 2 + k * 8, y + 2, 4, T - 4); }
      if (D.id === "port") drawRails(g, i, j);
    }
    if (r > 0.5 && r < 0.515) {   // tapa de alcantarilla
      g.fillStyle = "#35333a"; g.beginPath(); g.arc(x + 16, y + 16, 7, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#55535a"; g.lineWidth = 1; g.beginPath(); g.arc(x + 16, y + 16, 5, 0, Math.PI * 2); g.stroke();
    }
  } else if (t === MEDIAN) {
    // mediana de la avenida: bordillo alto y seto bajo
    g.fillStyle = "#8a857a"; g.fillRect(x, y, T, T);
    g.fillStyle = "#56703f"; g.fillRect(x + 4, y + 4, T - 8, T - 8);
    g.fillStyle = "#6a8a4c"; if (r < 0.5) g.fillRect(x + 8 + (r * 40) % 12, y + 9, 6, 5);
  } else if (t === GRASS) {
    g.fillStyle = "#6f8f4a"; g.fillRect(x, y, T, T);
    g.fillStyle = "#7d9d55"; g.fillRect(x + (r * 97) % 24, y + (r * 53) % 24, 7, 5);
    g.fillStyle = "#5f7d3e"; if (r > 0.6) g.fillRect(x + (r * 31) % 26, y + (r * 71) % 26, 4, 4);
  } else if (t === PLAZA || t === TREE || t === WATER) {
    // losas de piedra clara
    g.fillStyle = "#d9cdb2"; g.fillRect(x, y, T, T);
    g.strokeStyle = "#c9bc9f"; g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, 16, 16); g.strokeRect(x + 16.5, y + 16.5, 15, 15);
    if (r < 0.15) { g.fillStyle = "rgba(90,70,40,.12)"; g.fillRect(x + r * 120 % 24, y + 6, 6, 5); }
  } else if (t === DIRT) {
    // solar: tierra, hierbajos y basura
    g.fillStyle = "#a08762"; g.fillRect(x, y, T, T);
    g.fillStyle = "#8f7752"; if (r < 0.6) g.fillRect(x + (r * 97) % 26, y + (r * 53) % 26, 4, 3);
    g.fillStyle = "#6f8a3f"; if (r > 0.5) g.fillRect(x + (r * 31) % 26, y + (r * 71) % 26, 3, 5);
    if (r > 0.82) {
      const trash = ["#e3e3e3", "#3f6fb0", "#c84"];
      g.fillStyle = trash[Math.floor(hash(j, i) * trash.length)];
      g.fillRect(x + 14, y + 18, 5, 3);
    }
  } else {
    drawSidewalk(g, x, y, r, style);
    if (D.id === "eixample" && t === WALK) drawBikeLane(g, i, j);
  }
}

function drawCurb(g, i, j) {
  if (GRID[j][i] === ROAD) return;
  const x = i * T, y = j * T;
  const up = tileAt(i, j - 1) === ROAD, dn = tileAt(i, j + 1) === ROAD;
  const lf = tileAt(i - 1, j) === ROAD, rt = tileAt(i + 1, j) === ROAD;
  if (!(up || dn || lf || rt)) return;
  g.fillStyle = "#8a857a";
  if (up) g.fillRect(x, y, T, 3);
  if (dn) g.fillRect(x, y + T - 3, T, 3);
  if (lf) g.fillRect(x, y, 3, T);
  if (rt) g.fillRect(x + T - 3, y, 3, T);
  if ((i + j) % 3 === 0 && GRID[j][i] === WALK) {   // pilonas solo en la acera
    g.fillStyle = "#5a5650";
    const bx = lf ? x + 7 : rt ? x + T - 7 : x + 16, by = up ? y + 7 : dn ? y + T - 7 : y + 16;
    g.beginPath(); g.arc(bx, by, 2.5, 0, Math.PI * 2); g.fill();
  }
}

// Líneas de carril (discontinuas, sin pintar dentro de cruces ni pasos de cebra)
function drawLaneMarks(g, R) {
  g.fillStyle = "#cfc9b6";
  for (const s of STREETS) {
    const lines = s.kind === "avenida" ? [1.5, 5.5] : [1.5];   // entre carril y carril (calles ensanchadas)
    for (const off of lines) {
      if (s.axis === "h") {
        const y = (s.y + off) * T;
        if (y < R.y0 * T - T || y > R.y1 * T + T) continue;
        for (let i = Math.max(0, R.x0); i < R.x1; i++) {
          if (crossing(i, s.y - 1, "h") || crossing(i - 1, s.y - 1, "h") || crossing(i + 1, s.y - 1, "h")) continue;
          g.fillRect(i * T + 7, y - 1, 18, 2);
        }
      } else {
        const x = (s.x + off) * T;
        if (x < R.x0 * T - T || x > R.x1 * T + T) continue;
        for (let j = Math.max(0, R.y0); j < R.y1; j++) {
          if (crossing(s.x - 1, j, "v") || crossing(s.x - 1, j - 1, "v") || crossing(s.x - 1, j + 1, "v")) continue;
          g.fillRect(x - 1, j * T + 7, 2, 18);
        }
      }
    }
  }
}
// ¿Cruza otra calle por aquí? Se mira la casilla de acera junto a la calle:
// si allí también hay calzada, es un cruce.
const crossing = (i, j) => tileAt(i, j) === ROAD;

// El campito de tiza de la plaza de inicio (data/plaza.js): banda, medio campo y áreas
function drawCampito(g, R) {
  const C = CAMPO;
  if (!hits(C.x0 / T, C.y0 / T, (C.x1 - C.x0) / T, (C.y1 - C.y0) / T, R, 1)) return;
  g.save();
  g.strokeStyle = "rgba(255,255,255,.62)"; g.lineWidth = 2; g.setLineDash([7, 3]);
  g.strokeRect(C.x0 + 1, C.y0 + 1, C.x1 - C.x0 - 2, C.y1 - C.y0 - 2);
  const mx = (C.x0 + C.x1) / 2, my = (PORTERIA.y0 + PORTERIA.y1) / 2;
  g.beginPath(); g.moveTo(mx, C.y0); g.lineTo(mx, C.y1); g.stroke();
  g.setLineDash([]);
  g.beginPath(); g.arc(mx, my, 13, 0, Math.PI * 2); g.stroke();
  for (const [x, s] of [[PORTERIA.x, -1], [PORTERIA_CRIOS.x, 1]]) {
    g.beginPath(); g.arc(x, my, 26, s < 0 ? Math.PI / 2 : -Math.PI / 2, s < 0 ? Math.PI * 1.5 : Math.PI / 2); g.stroke();
  }
  // una firma de tiza: «CAMP DE LA LLUM»
  g.fillStyle = "rgba(255,255,255,.5)"; g.font = "bold 9px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("CAMP DE LA LLUM", mx, C.y1 - 8);
  g.restore();
}

// Pasos de cebra a la entrada de cada cruce
function drawCrosswalks(g, R) {
  g.fillStyle = "#e3ddcc";
  const zebraH = (i, j) => { if (tileAt(i, j) === ROAD) for (let k = 0; k < 4; k++) g.fillRect(i * T + k * 8 + 2, j * T + 4, 4, T - 8); };
  const zebraV = (i, j) => { if (tileAt(i, j) === ROAD) for (let k = 0; k < 4; k++) g.fillRect(i * T + 4, j * T + k * 8 + 2, T - 8, 4); };
  for (const X of INTERSECTIONS) {
    if (!hits(X.tx - 1, X.ty - 1, X.tw + 2, X.th + 2, R)) continue;
    for (let i = X.tx; i < X.tx + X.tw; i++) { zebraH(i, X.ty - 1); zebraH(i, X.ty + X.th); }
    for (let j = X.ty; j < X.ty + X.th; j++) { zebraV(X.tx - 1, j); zebraV(X.tx + X.tw, j); }
  }
}

function drawText(g, l, font) {
  g.font = font; g.fillStyle = l.color; g.textAlign = "center"; g.textBaseline = "middle";
  if (l.rot) { g.save(); g.translate(l.x * T, l.y * T); g.rotate(l.rot); g.fillText(l.text, 0, 0); g.restore(); }
  else g.fillText(l.text, l.x * T, l.y * T);
}

export function drawMapRegion(g, x0, y0, w, h, { flat = true } = {}) {
  const R = { x0, y0, x1: x0 + w, y1: y0 + h };
  g.save();
  g.translate(-x0 * T, -y0 * T);
  const ri = (a, b) => [Math.max(0, a), b];

  // 1) Suelo y 2) bordillos (una casilla de margen para los bordes)
  const [ya, yb] = ri(y0 - 1, Math.min(GRID.length, y0 + h + 1));
  const [xa, xb] = ri(x0 - 1, Math.min(GRID[0].length, x0 + w + 1));
  for (let j = ya; j < yb; j++) for (let i = xa; i < xb; i++) drawTile(g, i, j);
  for (let j = ya; j < yb; j++) for (let i = xa; i < xb; i++) drawCurb(g, i, j);

  // 3) Marcas viales y nombres de calles
  drawLaneMarks(g, R);
  drawCrosswalks(g, R);
  drawCampito(g, R);
  for (const l of LABELS) if (l.road && hits(l.x - 3, l.y - 3, 6, 6, R, 2)) drawText(g, l, "italic 11px system-ui, sans-serif");

  // 4) Fuentes, bancos, alcorques y copas de los naranjos
  for (const f of FOUNTAINS) {
    if (!hits(f.x, f.y, f.w, f.h, R)) continue;
    const fx = (f.x + f.w / 2) * T, fy = (f.y + f.h / 2) * T;
    g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.arc(fx + 3, fy + 4, 29, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#a59e92"; g.beginPath(); g.arc(fx, fy, 29, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#5a9fbf"; g.beginPath(); g.arc(fx, fy, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#94cbe0"; g.beginPath(); g.arc(fx - 6, fy - 6, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#c8c1b4"; g.beginPath(); g.arc(fx, fy, 5, 0, Math.PI * 2); g.fill();
  }
  if (flat) for (const [i, j] of BENCHES) {
    if (!hits(i, j, 1, 1, R, 2)) continue;
    g.fillStyle = "#6b4a2e";
    g.fillRect(i * T - 6, j * T + 22, 44, 4);
    g.fillRect(i * T - 6, j * T + 28, 44, 4);
  }
  for (const [i, j] of TREES) {
    if (!hits(i, j, 1, 1, R)) continue;
    const cx = tc(i), cy = tc(j);
    g.fillStyle = "#6b5a44"; g.fillRect(i * T + 4, j * T + 4, T - 8, T - 8); // alcorque
    if (!flat) continue;
    g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(cx + 4, cy + 5, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#2f5e2a"; g.beginPath(); g.arc(cx, cy, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#3e7a35"; g.beginPath(); g.arc(cx - 4, cy - 4, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#f08a24";
    for (let k = 0; k < 6; k++) {
      const a = hash(i + k, j) * Math.PI * 2, d = 5 + hash(k, i) * 8;
      g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.2, 0, Math.PI * 2); g.fill();
    }
  }

  if (flat) drawVolumes(g, R);

  // 7) Sombra en las zonas de baja visibilidad y nombres de lugares
  g.fillStyle = "rgba(15,12,30,.30)";
  for (const z of ZONES) {
    if (z.vis !== "baja" || !hits(z.x, z.y, z.w, z.h, R, 0)) continue;
    g.fillRect(z.x * T, z.y * T, z.w * T, z.h * T);
  }
  for (const l of LABELS) if (!l.road && hits(l.x - 4, l.y - 4, 8, 8, R, 2)) drawText(g, l, "italic 11px system-ui, sans-serif");

  g.restore();
}

// Edificios, escaparate, grafitis y mobiliario vistos desde arriba (solo en la vista 2D)
function drawVolumes(g, R) {
  // 5) Edificios
  for (const b of BUILDINGS) if (hits(b.x, b.y, b.w, b.h, R)) drawBuilding(g, b);

  // escaparate de la joyería (fachada norte, casillas 20-21 del núcleo)
  const jx = coreAt(20, 16)[0] * T, jy = coreAt(20, 16)[1] * T;
  g.fillStyle = "#9ec9d6"; g.fillRect(jx + 2, jy, 2 * T - 4, 6);
  g.fillStyle = "#e9d27a"; for (let k = 0; k < 5; k++) g.fillRect(jx + 8 + k * 11, jy + 1, 3, 3);

  // grafitis en las paredes del carreró del núcleo
  const tags = ["#e0559b", "#3fc1c9", "#f2d14b", "#ffffff"];
  for (let k = 0; k < 7; k++) {
    g.strokeStyle = tags[k % tags.length]; g.globalAlpha = 0.7; g.lineWidth = 2;
    const wx = coreAt(k % 2 ? 8 : 7, 0)[0] * T + (k % 2 ? 2 : -4), wy = coreAt(0, 12)[1] * T + 10 + k * 28;
    g.beginPath(); g.moveTo(wx, wy); g.quadraticCurveTo(wx + (k % 2 ? 4 : -4), wy + 6, wx, wy + 14); g.stroke();
  }
  g.globalAlpha = 1;

  // 6) Mobiliario
  for (const p of PROPS) {
    if (!hits(p.x, p.y, p.w, p.h, R)) continue;
    const px = p.x * T, py = p.y * T, pw = p.w * T, ph = p.h * T;
    if (p.type === "orxata") {
      // carro de la orxatera: blanco con franjas azules y su sombrilla
      g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(px + 6, py + 8, pw - 6, ph - 6);
      g.fillStyle = "#f4f1ea"; roundRect(g, px + 3, py + 6, pw - 6, ph - 12, 4); g.fill();
      g.fillStyle = "#2f7fc1"; for (let k = 0; k < 4; k++) g.fillRect(px + 8 + k * 13, py + 8, 6, ph - 16);
      g.fillStyle = "#f2e6c8"; g.font = "bold 9px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = "#1d2a44"; g.fillText("ORXATA", px + pw / 2, py + ph / 2 + 1);
      g.globalAlpha = 0.85;
      for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? "#ffffff" : "#e0503a"; g.beginPath(); g.moveTo(px + pw / 2 - 12, py + 2); g.arc(px + pw / 2 - 12, py + 2, 15, k * Math.PI / 4, (k + 1) * Math.PI / 4); g.fill(); }
      g.globalAlpha = 1;
    } else if (p.type === "kiosk") {
      g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(px + 5, py + 5, pw, ph);
      g.fillStyle = "#2f6b4a"; g.fillRect(px, py, pw, ph);
      g.fillStyle = "#3f8a5f"; g.fillRect(px + 4, py + 4, pw - 8, ph - 8);
      g.fillStyle = "#f2efe6"; g.font = "bold 10px system-ui, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("KIOSCO", px + pw / 2, py + ph / 2 + 1);
      g.fillStyle = "#e9e2cf"; g.fillRect(px + 6, py + ph - 5, pw - 12, 4); // periódicos
    } else if (p.type === "wreck") {
      // coche quemado en el solar
      g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(px + 6, py + 7, pw - 8, ph - 6);
      g.fillStyle = "#3a2f28"; roundRect(g, px + 3, py + 4, pw - 8, ph - 8, 5); g.fill();
      g.fillStyle = "#6a3a22"; g.fillRect(px + 12, py + 7, 18, ph - 14);
      g.fillStyle = "#1d1a18"; g.fillRect(px + 34, py + 8, 10, ph - 16);
    } else if (p.type === "table") {
      const cx = px + 16, cy = py + 16;
      if (p.umbrella) {   // sombrilla de terraza vista desde arriba
        g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.arc(cx + 5, cy + 6, 19, 0, Math.PI * 2); g.fill();
        for (let k = 0; k < 8; k++) {
          g.fillStyle = k % 2 ? "#f1ece0" : (hash(p.x, p.y) < 0.5 ? "#2f7d4f" : "#b5452f");
          g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 18, k * Math.PI / 4, (k + 1) * Math.PI / 4); g.closePath(); g.fill();
        }
        continue;
      }
      g.fillStyle = "#8c8c8c";
      for (const [ox, oy] of [[-12, 0], [12, 0], [0, 12]]) { g.beginPath(); g.arc(cx + ox, cy + oy, 5, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(cx + 2, cy + 3, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e6e2d8"; g.beginPath(); g.arc(cx, cy, 10, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#999"; g.lineWidth = 1; g.stroke();
      g.fillStyle = "#6b3f1f"; g.beginPath(); g.arc(cx - 4, cy - 2, 2.5, 0, Math.PI * 2); g.fill(); // café
    } else if (p.type === "bin") {
      // papelera pequeña si no bloquea; contenedor redondo si es sólido
      const r = p.solid === false ? 6 : 9;
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(px + 18, py + 19, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#4a5a3a"; g.beginPath(); g.arc(px + 16, py + 16, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#33402a"; g.beginPath(); g.arc(px + 16, py + 16, r * 0.55, 0, Math.PI * 2); g.fill();
    } else if (p.type === "dumpster") {
      g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(px + 6, py + 7, pw - 6, ph - 6);
      g.fillStyle = "#5c6b4a"; g.fillRect(px + 2, py + 3, pw - 6, ph - 6);
      g.fillStyle = "#4a573b"; g.fillRect(px + 2, py + 3, (pw - 6) / 2 - 1, ph - 6);
      g.fillStyle = "#ddd"; g.fillRect(px - 4, py + 12, 7, 5); // bolsa tirada al lado
    }
  }

  // Ambientación de los sitios de trapicheo (data/scenes.js)
  for (const p of SCENE_PROPS) if (hits(p.x, p.y, 1, 1, R)) drawSceneProp(g, p);

  // Paradas de autobús: marquesina de cristal con su poste
  for (const s of STOPS) {
    if (!hits(s.x, s.y, 2, 1, R)) continue;
    const horiz = s.axis === "h";
    const x = s.x * T, y = s.y * T;
    g.fillStyle = "rgba(0,0,0,.22)";
    if (horiz) g.fillRect(x + 6, y + (s.dir < 0 ? 4 : 10), 2 * T - 8, 16); else g.fillRect(x + (s.dir < 0 ? 4 : 10), y + 6, 16, 2 * T - 8);
    g.fillStyle = "rgba(170,200,215,.75)"; g.strokeStyle = "#4a4f56"; g.lineWidth = 2;
    if (horiz) { g.fillRect(x + 2, y + (s.dir < 0 ? 2 : 8), 2 * T - 6, 14); g.strokeRect(x + 2, y + (s.dir < 0 ? 2 : 8), 2 * T - 6, 14); }
    else { g.fillRect(x + (s.dir < 0 ? 2 : 8), y + 2, 14, 2 * T - 6); g.strokeRect(x + (s.dir < 0 ? 2 : 8), y + 2, 14, 2 * T - 6); }
    g.fillStyle = "#c43b3b"; g.fillRect(x + (horiz ? 2 * T - 6 : 12), y + (horiz ? 12 : 2 * T - 6), 6, 6);
  }

  // Farolas: brazo hacia la calzada
  for (const l of LAMPS) {
    if (!hits(l.x - 1, l.y - 1, 2, 2, R)) continue;
    const x = l.x * T, y = l.y * T;
    g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(x + 2, y + 3, 3.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#2e2e30"; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255,230,160,.5)"; g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill();
  }
}

/* ---------- Objetos de ambientación vistos desde arriba ---------- */
function drawSceneProp(g, p) {
  const cx = p.x * T + T / 2, cy = p.y * T + T / 2;
  g.save(); g.translate(cx, cy); g.rotate((p.rot || 0) * Math.PI / 2);
  const shadow = (w, h) => { g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(-w / 2 + 3, -h / 2 + 4, w, h); };
  switch (p.type) {
    case "sofa":       // sofá viejo tirado
      shadow(28, 16);
      g.fillStyle = "#6a4a3a"; roundRect(g, -14, -8, 28, 16, 3); g.fill();
      g.fillStyle = "#7a5a46"; g.fillRect(-12, -3, 11, 9); g.fillRect(1, -3, 11, 9);
      g.fillStyle = "#4e3628"; g.fillRect(-14, -8, 28, 5);
      g.fillStyle = "#c9b48a"; g.fillRect(4, -1, 4, 3);   // un roto
      break;
    case "barrel":     // bidón con fuego
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(3, 4, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#4a4f56"; g.beginPath(); g.arc(0, 0, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e0622a"; g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffd34d"; g.beginPath(); g.arc(-1, -1, 3, 0, Math.PI * 2); g.fill();
      break;
    case "mattress":   // colchón
      shadow(26, 14);
      g.fillStyle = "#d8d0b8"; roundRect(g, -13, -7, 26, 14, 2); g.fill();
      g.strokeStyle = "#b0a68a"; g.lineWidth = 1; for (let k = -8; k <= 8; k += 8) { g.beginPath(); g.moveTo(k, -7); g.lineTo(k, 7); g.stroke(); }
      g.fillStyle = "rgba(120,90,50,.35)"; g.beginPath(); g.arc(4, 2, 4, 0, Math.PI * 2); g.fill();   // mancha
      break;
    case "valenbisi":  // estación de Valenbisi (data/transporte.js)
      shadow(28, 12);
      g.fillStyle = "#7a7e82"; g.fillRect(-14, -7, 28, 3);
      for (const x of [-10, -2, 6]) { g.fillStyle = "#d8262f"; g.fillRect(x, -4, 3, 12); g.fillStyle = "#1d1d1d"; g.fillRect(x, -5, 3, 2); g.fillRect(x, 7, 3, 2); }
      g.fillStyle = "#d8262f"; g.fillRect(11, -6, 4, 12);
      break;
    case "taller":     // neumáticos y carro de herramientas
      g.fillStyle = "#1d1d1d"; g.beginPath(); g.arc(-6, 0, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#4a4a4a"; g.beginPath(); g.arc(-6, 0, 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#c43b3b"; g.fillRect(3, -5, 9, 10);
      break;
    case "surtidor":   // surtidor de gasolina
      shadow(16, 12);
      g.fillStyle = "#f2f2f2"; g.fillRect(-8, -6, 16, 12); g.fillStyle = "#c43b3b"; g.fillRect(-8, -6, 16, 3);
      g.fillStyle = "#1d1d1d"; g.fillRect(6, 0, 4, 2);
      break;
    case "taxi":       // poste de la parada de taxis
      g.fillStyle = "#1d3a2a"; g.fillRect(-9, -4, 18, 8); g.fillStyle = "#4ad46a"; g.font = "bold 7px system-ui, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("TAXI", 0, 0.5);
      break;
    case "deposito":   // depósito de la grúa
      g.strokeStyle = "#9aa0a6"; g.lineWidth = 2; g.strokeRect(-13, -9, 26, 18);
      g.fillStyle = "#2a5bd7"; g.fillRect(-7, -4, 14, 8);
      break;
    case "cart":       // carro del súper
      shadow(16, 20);
      g.strokeStyle = "#a8b0b8"; g.lineWidth = 2; g.strokeRect(-7, -9, 14, 18);
      g.beginPath(); for (let k = -5; k <= 5; k += 5) { g.moveTo(k, -9); g.lineTo(k, 9); } g.stroke();
      g.fillStyle = "#c43b3b"; g.fillRect(-8, 9, 16, 3);
      g.fillStyle = "#6fb4ff"; g.fillRect(-4, -5, 6, 5);   // algo dentro
      break;
    case "crates":     // cajas de fruta apiladas
      shadow(22, 18);
      g.fillStyle = "#b08a5a"; g.fillRect(-11, -9, 14, 12); g.fillRect(-2, -2, 13, 11);
      g.strokeStyle = "#7a5a34"; g.lineWidth = 1; g.strokeRect(-11, -9, 14, 12); g.strokeRect(-2, -2, 13, 11);
      g.beginPath(); g.moveTo(-11, -3); g.lineTo(3, -3); g.moveTo(-2, 3); g.lineTo(11, 3); g.stroke();
      break;
    case "blanket": {  // manta en el suelo con género encima
      g.fillStyle = "#3a5a8a"; g.fillRect(-14, -10, 28, 20);
      g.fillStyle = "#4a6a9a"; g.fillRect(-14, -10, 28, 3);
      const goods = ["#d9a05a", "#d6a8ff", "#6fb4ff", "#ffd34d", "#e6e6e6"];
      for (let k = 0; k < 6; k++) { g.fillStyle = goods[(k + p.x) % goods.length]; g.fillRect(-11 + (k % 3) * 8, -5 + Math.floor(k / 3) * 8, 6, 5); }
      break;
    }
    case "hat":        // gorra o funda en el suelo con monedas
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(3, 4, 10, 7, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#2a2a2a"; g.beginPath(); g.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#4a3a2a"; g.beginPath(); g.ellipse(0, 0, 7, 4.5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#ffd34d"; for (const [a, b] of [[-3, -1], [2, 1], [0, -2], [3, -2]]) { g.beginPath(); g.arc(a, b, 1.6, 0, Math.PI * 2); g.fill(); }
      break;
    case "scrap": {    // montón de chatarra
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(3, 4, 14, 0, Math.PI * 2); g.fill();
      const cols = ["#7a6a5a", "#5a5a5a", "#9a7a5a", "#6a5040", "#8a8a8a"];
      for (let k = 0; k < 7; k++) { g.fillStyle = cols[k % cols.length]; g.save(); g.rotate(k * 0.9); g.fillRect(-12 + k * 2, -3 - (k % 3) * 3, 14 - k, 4); g.restore(); }
      g.strokeStyle = "#c97a3a"; g.lineWidth = 1.5; g.beginPath(); g.arc(4, 3, 5, 0.3, 4); g.stroke();   // cable
      break;
    }
    case "scooter":    // scooter aparcado
      shadow(10, 26);
      g.fillStyle = "#1d1d1d"; g.fillRect(-3, -14, 6, 5); g.fillRect(-3, 9, 6, 5);   // ruedas
      g.fillStyle = "#c43b3b"; roundRect(g, -5, -10, 10, 20, 4); g.fill();
      g.fillStyle = "#2a2a2a"; g.fillRect(-4, 0, 8, 8);                              // asiento
      g.fillStyle = "#9a9a9a"; g.fillRect(-8, -10, 16, 2);                           // manillar
      break;
  }
  g.restore();
}
