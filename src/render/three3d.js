/* =====================================================================
   RENDER 3D (Three.js) — vista cenital inclinada que sigue al jugador.
   Misma interfaz que el render 2D: draw(world, playerId, dt), pickAt(), reset().
   Solo LEE el mundo. Conversión de unidades: 1 casilla (T px) = 1 metro;
   el "x" del mundo es X en 3D y el "y" del mundo es Z (hacia el sur).

   El barrio es grande, así que la escena se monta POR TROZOS (ver
   groundChunks.js): cada trozo trae su suelo, sus edificios, árboles,
   farolas y mobiliario, y se crea al acercarse la cámara y se libera al
   alejarse. Las fincas genéricas comparten texturas de fachada (por
   estilo de barrio, color y plantas) que se liberan cuando ningún trozo
   cargado las usa. Los edificios del núcleo original conservan las suyas.

   Dentro de un local se esconde la calle y se monta su interior
   (interior3d.js), con una luz del tono del local.
   ===================================================================== */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { T, COLS, ROWS } from "../config.js";
import { dist, hash, clamp } from "../util.js";
import { BUILD, ROAD, WALK, GRID, VIS, BUILDINGS, TREES, BENCHES, PROPS, FOUNTAINS, LAMPS, STOPS, WINDOW_SPARKLES, INTERSECTIONS } from "../data/map.js";
import { BUS_STOPS } from "../data/bus.js";
import { lightAt } from "../sim/semaforos.js";
import { PORTERIA, PORTERIA_CRIOS, BALL_R, PALOMAS } from "../data/plaza.js";
import { hourOf, daylightAt, goldenAt, sunAt } from "../sim/clock.js";
import { SCENE_PROPS } from "../data/scenes.js";
import { activeCars, interactables } from "../sim/world.js";
import { playerZone } from "../sim/player.js";
import { getStash } from "../sim/stashes.js";
import { createHomeSigns3D } from "./homeSigns.js";
import { portalById } from "../data/properties.js";
import { hitsMap, tileAt } from "../sim/map.js";
import { STREET, interiorOf, areaOfEntity } from "../sim/areas.js";
import { drawBuilding } from "./mapLayer.js";
import { calidad } from "../ajustes.js";
import { createChunkCache, CHUNK } from "./groundChunks.js";
import { buildInterior3D } from "./interior3d.js";
import { shade } from "./util.js";
import { HUD_H, jobGuide } from "./overlay.js";
import { visionCones, paintCone } from "./vision.js";
import { GANGS } from "../data/gangs.js";
import { INAKI } from "../data/inaki.js";
import { DECOR, FAROLAS, barrioAt, especieAt } from "../data/barrios.js";

const TILT = 55 * Math.PI / 180;   // inclinación de la cámara (90° = cenital pura)
const VIEW_H = 13;                 // metros de mundo visibles en vertical
const FLOOR_H = 0.75;              // altura de una planta (estilizada para no tapar la calle)
const ACTOR_R = 24;                // a partir de esta distancia (m) no se dibujan personas ni coches
const u = px => px / T;            // unidades del mundo 2D → metros

/* ---------- Texturas dibujadas con Canvas ---------- */

// La textura se sube a la GPU al crearla (si no, se subiría al entrar en pantalla y daría tirón)
function canvasTexture(c, renderer, repeat = false) {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  renderer.initTexture(tex);
  return tex;
}

const BAY = 64, FH = 48;   // píxeles por casilla de fachada y por planta
const TAGS = ["#e0559b", "#3fc1c9", "#f2d14b", "#ffffff", "#7ad44a", "#1d1d1d"];

// Ventana con persiana alicantina y, a veces, balcón (estilo del núcleo y por defecto)
function drawWindow(g, x, y, r, balcony) {
  g.fillStyle = "#26303a"; g.fillRect(x + 20, y + 9, 24, 30);
  g.fillStyle = r < 0.25 ? "#7c8a5a" : "#4f6e45";
  g.fillRect(x + 20, y + 9, 24, 30 * (0.2 + r * 0.75));
  g.fillStyle = "rgba(0,0,0,.18)";
  for (let l = y + 12; l < y + 9 + 30 * (0.2 + r * 0.75); l += 4) g.fillRect(x + 20, l, 24, 1);
  if (balcony) railing(g, x + 12, y + 30, 40);
}
function railing(g, x, y, w) {
  g.fillStyle = "#2e2e2e"; g.fillRect(x, y + 8, w, 3);
  for (let k = 0; k <= w / 5; k++) g.fillRect(x + k * 5, y, 1, 9);
  g.fillRect(x, y, w, 1);
}
function drawDoor(g, x, y) {
  g.fillStyle = "#3a2618"; g.fillRect(x + 18, y + 8, 28, FH - 8);
  g.fillStyle = "#c9a45a"; g.fillRect(x + 40, y + 28, 3, 3);   // pomo
}
function drawShopFront(g, x, y, r) {
  if (r < 0.5) {   // persiana metálica
    g.fillStyle = "#8d9196"; g.fillRect(x + 6, y + 10, BAY - 12, FH - 10);
    g.fillStyle = "rgba(0,0,0,.2)"; for (let l = y + 12; l < y + FH; l += 3) g.fillRect(x + 6, l, BAY - 12, 1);
  } else {         // escaparate
    g.fillStyle = "#9ec9d6"; g.fillRect(x + 6, y + 12, BAY - 12, FH - 14);
    g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x + 10, y + 14, 6, FH - 18);
  }
}
function drawLowWindow(g, x, y) {
  g.fillStyle = "#26303a"; g.fillRect(x + 22, y + 12, 20, 22);
  g.fillStyle = "#1b1b1b"; for (let k = 0; k <= 4; k++) g.fillRect(x + 22 + k * 5, y + 12, 1, 22);
}
function drawStains(g, w, h, seed) {
  for (let k = 0; k < w / 24; k++) {
    const r = hash(seed * 11 + k, k * 7 + 3);
    g.fillStyle = `rgba(70,45,25,${0.05 + r * 0.07})`;
    g.fillRect(r * w, hash(k, seed) * h, 10 + r * 30, 6 + r * 20);
  }
}
function drawCornice(g, color, w, h) {
  for (let f = 1; f < h / FH; f++) { g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(0, f * FH - 2, w, 2); }
  g.fillStyle = shade(color, -0.32); g.fillRect(0, 0, w, 5);
  g.fillStyle = "#6f675c"; g.fillRect(0, h - 6, w, 6);
}
// Pintadas en la planta baja (tags y alguna firma grande)
function drawGraffiti(g, w, y0, seed) {
  for (let k = 0; k < w / 40; k++) {
    const r = hash(seed + k * 13, 71);
    if (r > 0.75) continue;
    g.strokeStyle = TAGS[Math.floor(hash(k, seed) * TAGS.length)];
    g.lineWidth = 2 + r * 2; g.globalAlpha = 0.85;
    const x = k * 40 + r * 20, y = y0 + 16 + hash(seed, k) * 18;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 1; s < 5; s++) g.quadraticCurveTo(x + s * 6 - 3, y - 10 + hash(s, k + seed) * 20, x + s * 6, y + (s % 2 ? -4 : 4));
    g.stroke();
  }
  g.globalAlpha = 1;
}

/* Ventanas y bajos según el estilo del barrio */
const STYLE_DRAW = {
  // Ciutat Vella: ventanas estrechas con contraventanas de madera, balcones con macetas, zócalo de piedra
  antic: {
    win(g, x, y, r, f) {
      g.fillStyle = "#2a2a30"; g.fillRect(x + 24, y + 8, 16, 32);
      const shut = r < 0.5 ? "#4f6e45" : "#6b4a2e";
      g.fillStyle = shut; g.fillRect(x + 15, y + 8, 9, 32); g.fillRect(x + 40, y + 8, 9, 32);
      g.fillStyle = "rgba(0,0,0,.2)"; for (let l = y + 10; l < y + 40; l += 4) { g.fillRect(x + 15, l, 9, 1); g.fillRect(x + 40, l, 9, 1); }
      if (hash(r * 100, f) < 0.65) {   // balcón: la barandilla y la losa se levantan en 3D (balconyAt)
        for (let k = 0; k < 3; k++) if (hash(k, r * 50 + f) < 0.6) {
          g.fillStyle = "#8a4a2a"; g.fillRect(x + 15 + k * 12, y + 36, 6, 4);
          g.fillStyle = hash(k, f) < 0.5 ? "#4e8a3e" : "#d45a7a"; g.beginPath(); g.arc(x + 18 + k * 12, y + 34, 4, 0, Math.PI * 2); g.fill();
        }
      }
    },
    ground(g, x, y, r, shop) { g.fillStyle = "rgba(60,50,40,.35)"; g.fillRect(x, y + FH - 12, BAY, 12); shop ? drawShopFront(g, x, y, r) : drawLowWindow(g, x, y); },
  },
  // Eixample: ventanales altos con balcón de forja en todas las plantas e impostas
  eixample: {
    win(g, x, y, r) {
      g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(0 + x, y + FH - 6, BAY, 3);
      g.fillStyle = "#d8d0c0"; g.fillRect(x + 17, y + 4, 30, 38);
      g.fillStyle = "#2a3038"; g.fillRect(x + 20, y + 7, 24, 34);
      g.fillStyle = "rgba(160,190,210,.35)"; g.fillRect(x + 21, y + 8, 10, 32);
      g.fillStyle = r < 0.4 ? "#c9b48a" : "#6b8a9a"; if (r < 0.7) g.fillRect(x + 20, y + 7, 24, 8 + r * 14);   // toldo de balcón / persiana
    },   // balcón de forja en 3D (balconyAt)
    ground(g, x, y, r, shop) {
      if (shop) { g.fillStyle = "#2a2a2a"; g.fillRect(x + 3, y + 6, BAY - 6, FH - 6); g.fillStyle = "#a9cfda"; g.fillRect(x + 6, y + 9, BAY - 12, FH - 12); }
      else { g.fillStyle = "#3a332c"; g.fillRect(x + 22, y + 10, 20, FH - 10); }
    },
  },
  // Bloques residenciales: ventanas corridas de aluminio, terrazas acristaladas y aparatos de aire
  residencial: {
    win(g, x, y, r, f) {
      g.fillStyle = "#c9ccd0"; g.fillRect(x, y + 12, BAY, 22);
      g.fillStyle = "#3a4450"; g.fillRect(x + 3, y + 14, BAY - 6, 18);
      g.fillStyle = "rgba(255,255,255,.2)"; g.fillRect(x + BAY / 2, y + 14, 2, 18);
      g.fillStyle = "#e8e8e8"; g.fillRect(x + 3, y + 14, BAY - 6, 6 + r * 8);                 // persiana enrollable
      if (hash(f, r * 77) < 0.25) { g.fillStyle = "#d8d8d8"; g.fillRect(x + 40, y + 36, 16, 10); g.fillStyle = "#8a8a8a"; g.beginPath(); g.arc(x + 48, y + 41, 3.5, 0, Math.PI * 2); g.fill(); }
    },
    ground(g, x, y, r, shop) { shop ? drawShopFront(g, x, y, r) : drawLowWindow(g, x, y); },
  },
  // Barrio obrero: ladrillo visto, ventanas de aluminio, ropa tendida y aire acondicionado
  obrer: {
    win(g, x, y, r, f) {
      g.fillStyle = "rgba(0,0,0,.08)";
      for (let row = 0; row < FH / 6; row++) { g.fillRect(x, y + row * 6, BAY, 1); for (let k = 0; k < 4; k++) g.fillRect(x + k * 16 + (row % 2) * 8, y + row * 6, 1, 6); }
      g.fillStyle = "#b9bcc0"; g.fillRect(x + 16, y + 10, 32, 26);
      g.fillStyle = "#2e3640"; g.fillRect(x + 18, y + 12, 28, 22);
      g.fillStyle = "#c9c4b8"; g.fillRect(x + 18, y + 12, 28, 6 + r * 14);
      if (hash(r * 31, f) < 0.3) {   // ropa tendida
        g.strokeStyle = "#555"; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 10, y + 40); g.lineTo(x + 54, y + 40); g.stroke();
        for (let k = 0; k < 4; k++) { g.fillStyle = ["#e8e8e8", "#3c6fb6", "#d65a5a", "#f0c84a", "#7a5aa8"][Math.floor(hash(k, f + r * 9) * 5)]; g.fillRect(x + 13 + k * 10, y + 40, 7, 8); }
      } else if (hash(f, r * 13) < 0.3) { g.fillStyle = "#d8d8d8"; g.fillRect(x + 46, y + 36, 14, 9); }
    },
    ground(g, x, y, r, shop) { shop ? drawShopFront(g, x, y, r < 0.7 ? 0.2 : r) : drawLowWindow(g, x, y); },
  },
  // Naves del puerto: chapa, ventanas altas y portón
  industrial: {
    win(g, x, y) {
      g.fillStyle = "rgba(0,0,0,.12)"; for (let k = 0; k < BAY; k += 6) g.fillRect(x + k, y, 2, FH);
      g.fillStyle = "#4a5560"; g.fillRect(x + 8, y + 8, BAY - 16, 10);
      g.fillStyle = "rgba(160,200,220,.4)"; g.fillRect(x + 10, y + 9, BAY - 20, 3);
    },
    ground(g, x, y, r) {
      g.fillStyle = "rgba(0,0,0,.12)"; for (let k = 0; k < BAY; k += 6) g.fillRect(x + k, y, 2, FH);
      if (r < 0.5) { g.fillStyle = "#7d8288"; g.fillRect(x + 2, y + 6, BAY - 4, FH - 6); g.fillStyle = "rgba(0,0,0,.2)"; for (let l = y + 8; l < y + FH; l += 4) g.fillRect(x + 2, l, BAY - 4, 1); }
      g.fillStyle = "rgba(120,60,30,.22)"; g.fillRect(x + r * 40, y, 4, FH);
    },
  },
};

/* Relieve de la fachada sur (la que ve la cámara): qué casilla lleva balcón y dónde
   cae la ventana, en píxeles de la casilla de fachada (BAY × FH). Lo usan tanto la
   textura (para no pintar lo que ya sale en 3D) como la geometría. */
function balconyAt(style, i, f, variant, floors) {
  const r = hash(i * 7 + variant * 13, f * 5 + floors);
  if (style === "eixample") return [10, 44];
  if (style === "antic") return hash(r * 100, f) < 0.65 ? [12, 40] : null;
  return null;
}
const coreBalcony = (b, len, i, f) => hash(i + f, b.x + len) < 0.5;
const SILLS = { antic: [14, 50, 40], residencial: [2, 62, 34], obrer: [14, 50, 36], core: [18, 46, 39] };

// Fachada COMPARTIDA: 4 casillas de ancho (se repite en horizontal) y todas las plantas.
// La casilla 2 de la planta baja es el portal; el resto, tiendas o ventanas con reja.
const PERIOD = 4, DOOR_BAY = 2;
function sharedFacadeCanvas(color, floors, shop, variant, style, graffiti) {
  const c = document.createElement("canvas");
  c.width = PERIOD * BAY; c.height = floors * FH;
  const g = c.getContext("2d");
  const S = STYLE_DRAW[style];
  g.fillStyle = shade(color, -0.08); g.fillRect(0, 0, c.width, c.height);
  drawStains(g, c.width, c.height, variant * 31 + floors);
  for (let f = 0; f < floors; f++) {
    const y = f * FH, ground = f === floors - 1;
    for (let i = 0; i < PERIOD; i++) {
      const x = i * BAY, r = hash(i * 7 + variant * 13, f * 5 + floors);
      if (!ground) S ? S.win(g, x, y, r, f) : drawWindow(g, x, y, r, hash(i + f, variant + floors) < 0.5);
      else if (i === DOOR_BAY) {
        if (style === "industrial") { g.fillStyle = "#5a6068"; g.fillRect(x + 4, y + 4, BAY - 8, FH - 4); g.fillStyle = "rgba(0,0,0,.25)"; for (let l = y + 6; l < y + FH; l += 4) g.fillRect(x + 4, l, BAY - 8, 1); }
        else drawDoor(g, x, y);
      } else if (S) S.ground(g, x, y, r, shop);
      else if (shop) drawShopFront(g, x, y, r);
      else drawLowWindow(g, x, y);
    }
  }
  if (graffiti) drawGraffiti(g, c.width, (floors - 1) * FH, variant * 97 + floors);
  drawCornice(g, color, c.width, c.height);
  return c;
}

// Fachada PROPIA (edificios del núcleo): igual que antes, con la puerta y el rótulo en su sitio
function facadeCanvas(b, len, doorIdx, sign, rails3d) {
  const floors = b.floors;
  const c = document.createElement("canvas");
  c.width = len * BAY; c.height = floors * FH;
  const g = c.getContext("2d");
  g.fillStyle = shade(b.color, -0.08); g.fillRect(0, 0, c.width, c.height);
  drawStains(g, c.width, c.height, b.x + b.y * 3 + len);
  for (let f = 0; f < floors; f++) {
    const y = f * FH, ground = f === floors - 1;
    for (let i = 0; i < len; i++) {
      const x = i * BAY, r = hash(b.x * 31 + i * 7 + len, b.y * 17 + f * 5);
      if (!ground) drawWindow(g, x, y, r, !rails3d && coreBalcony(b, len, i, f));
      else if (i === doorIdx) drawDoor(g, x, y);
      else if (sign) drawShopFront(g, x, y, r);
      else drawLowWindow(g, x, y);
    }
  }
  drawCornice(g, b.color, c.width, c.height);
  if (sign && b.name) {
    g.font = "bold 13px system-ui, sans-serif";
    const tw = g.measureText(b.name).width + 14;
    const cx = doorIdx != null ? (doorIdx + 0.5) * BAY : c.width / 2;
    const sx = Math.max(2, Math.min(c.width - tw - 2, cx - tw / 2)), sy = (floors - 1) * FH - 10;
    g.fillStyle = b.sign; g.fillRect(sx, sy, tw, 18);
    g.fillStyle = b.name === "Compro Oro" ? "#ffd34d" : "#fff";
    g.textAlign = "left"; g.textBaseline = "middle";
    g.fillText(b.name, sx + 7, sy + 10);
  }
  return c;
}

// Cubiertas compartidas: 4 × 4 casillas por repetición (256 px), con variación de tono
// pieza a pieza y suciedad, para que no se note el mosaico: terrat, teja árabe o chapa
const ROOF_REP = 4;
function roofTileCanvas(kind, tone) {
  const N = 64 * ROOF_REP, c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d");
  g.fillStyle = tone; g.fillRect(0, 0, N, N);
  if (kind === "teja") {
    // canales de teja: filas solapadas, cada pieza con su tono
    for (let y = 0; y < N; y += 10) for (let x = 0; x < N; x += 12) {
      const r = hash(x * 3 + 1, y * 7 + 2);
      g.fillStyle = shade(tone, (r - 0.5) * 0.28);
      g.fillRect(x + ((y / 10) % 2) * 6, y, 11, 10);
      g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x + ((y / 10) % 2) * 6, y + 8, 11, 2);
      g.fillStyle = "rgba(255,230,200,.18)"; g.fillRect(x + ((y / 10) % 2) * 6 + 3, y, 3, 8);
    }
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(60,70,40,${0.06 + hash(k, 5) * 0.1})`; g.fillRect(hash(k, 9) * N, hash(k, 11) * N, 10 + hash(k, 3) * 30, 8 + hash(k, 4) * 14); }
  } else if (kind === "chapa") {
    for (let x = 0; x < N; x += 8) {
      g.fillStyle = shade(tone, -0.16); g.fillRect(x, 0, 3, N);
      g.fillStyle = shade(tone, 0.1); g.fillRect(x + 4, 0, 2, N);
    }
    for (let k = 0; k < 10; k++) { g.fillStyle = `rgba(140,70,30,${0.08 + hash(k, 2) * 0.12})`; g.fillRect(hash(k, 7) * N, hash(k, 8) * N, 6 + hash(k, 1) * 20, 20 + hash(k, 6) * 60); }
  } else {
    // terrat de rasilla: piezas de 16 px con junta, tonos distintos, manchas y algún parche
    for (let y = 0; y < N; y += 16) for (let x = 0; x < N; x += 16) {
      const r = hash(x + 3, y * 5 + 1);
      g.fillStyle = shade(tone, (r - 0.5) * 0.16 - (r > 0.93 ? 0.12 : 0));
      g.fillRect(x + 1, y + 1, 14, 14);
    }
    g.fillStyle = shade(tone, -0.2);
    for (let k = 0; k < N; k += 16) { g.fillRect(k, 0, 1, N); g.fillRect(0, k, N, 1); }
    for (let k = 0; k < 12; k++) {
      const r = hash(k * 13, 77);
      g.fillStyle = `rgba(60,45,30,${0.05 + r * 0.09})`;
      g.beginPath(); g.ellipse(hash(k, 21) * N, hash(k, 22) * N, 8 + r * 34, 5 + r * 18, r * 3, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = "rgba(90,90,90,.35)"; g.fillRect(170, 40, 6, 6);   // sumidero
  }
  return c;
}

// Azotea propia (núcleo): el mismo dibujo de la vista 2D
function roofCanvas(b) {
  const s = 2, c = document.createElement("canvas");
  c.width = b.w * T * s; c.height = b.h * T * s;
  const g = c.getContext("2d");
  g.scale(s, s); g.translate(-b.x * T, -b.y * T);
  drawBuilding(g, b);
  return c;
}

function signCanvas(name, color) {
  const c = document.createElement("canvas");
  const g = c.getContext("2d");
  g.font = "bold 26px system-ui, sans-serif";
  c.width = Math.ceil(g.measureText(name).width + 28); c.height = 38;
  g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(0, 0, c.width, 3);
  g.font = "bold 26px system-ui, sans-serif"; g.fillStyle = "#fff";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(name, c.width / 2, c.height / 2 + 1);
  return c;
}

function stripesCanvas(a, b, n) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 16;
  const g = c.getContext("2d");
  for (let k = 0; k < n; k++) { g.fillStyle = k % 2 ? a : b; g.fillRect(k * 256 / n, 0, 256 / n + 1, 16); }
  return c;
}

/* ---------- Geometría de edificio con UV repetibles ---------- */
// Caja con 2 grupos: [0] las 4 fachadas, [1] azotea y base. Las UV de cada
// fachada se escalan para que la textura compartida se repita cada PERIOD
// casillas y el portal caiga justo en la casilla de la puerta.
function buildingGeometry(b, h, doorOn) {
  const geo = new THREE.BoxGeometry(b.w, h, b.h);
  const uv = geo.attributes.uv;
  // caras de BoxGeometry: 0 +x (E), 1 -x (W), 2 +y, 3 -y, 4 +z (S), 5 -z (N); 4 vértices cada una
  const faces = [["E", b.h], ["W", b.h], null, null, ["S", b.w], ["N", b.w]];
  faces.forEach((f, fi) => {
    for (let k = 0; k < 4; k++) {
      const i = fi * 4 + k;
      if (!f) { uv.setXY(i, uv.getX(i) * b.w / ROOF_REP, uv.getY(i) * b.h / ROOF_REP); continue; }   // azotea
      const [side, len] = f;
      const d = doorOn(side);
      const off = d != null ? DOOR_BAY - d : Math.floor(hash(b.x + fi, b.y) * PERIOD);
      uv.setX(i, (uv.getX(i) * len + off) / PERIOD);
    }
  });
  // reordenar índices: fachadas (caras 0,1,4,5) primero, luego azotea y base (2,3)
  const idx = geo.index.array, order = [0, 1, 4, 5, 2, 3], out = [];
  for (const f of order) for (let k = 0; k < 6; k++) out.push(idx[f * 6 + k]);
  geo.setIndex(out);
  geo.clearGroups();
  geo.addGroup(0, 24, 0);
  geo.addGroup(24, 12, 1);
  return geo;
}

// Aspecto de cada persona, fijo según su id: piel, pelo, ropa, peinado, complexión...
// El jugador puede elegir parte en "Crear personaje" (p.look: shirt, skin, hair, pants,
// height, build, hairStyle, beard, eye).
const SKINS = ["#d9a77f", "#c68e62", "#e8bf9a", "#a8724a", "#8d5a3b", "#f0c9a8"];
const HAIRS = ["#3a2a20", "#1a1a1a", "#6b4a2e", "#a07a4a", "#d9b56a", "#7a3a2a"];
const PANTS = ["#2b3a55", "#3a3a3a", "#5a5048", "#2a2a2a", "#4a5a6a", "#6b5a3a", "#3a4a3a"];
const EYES = ["#4a2e1a", "#4a2e1a", "#3a2412", "#2a6fa0", "#4a8a5a", "#6a4a2a"];
const JACKETS = ["#2a2a2e", "#4a3a2a", "#2a3a5a", "#6a2a2a", "#3a4a3a", "#7a6a4a", "#8a8a8a"];
const CAPS = ["#c43b3b", "#1d1d1d", "#2a4f8a", "#e9e9e9", "#3a6a3a"];
const FEM = /Jubilada|Vecina|Señora|Dependienta|Camarera|Feligresa|Vendedora|^(Lola|Tía Carmen|Marta|Amparo|Mari|Alba|Pili|Carla|Paqui)\b/;
const BUILDS = { delgado: [0.9, false], normal: [1, false], fuerte: [1.12, false], barriga: [1.08, true] };
const HAIR_STYLES = ["short", "buzz", "long", "bun", "ponytail", "curly", "bald", "cap"];
function looksFor(key, e) {
  const k = key.length * 31 + [...key].reduce((s, ch) => s + ch.charCodeAt(0) * 7, 0);
  const h = n => hash(k, n);
  const pick = (arr, n) => arr[Math.floor(h(n) * arr.length)];
  const name = e.name || "", role = e.role || "";
  const old = /Jubil|Señora|Feligr|Mossén|banco/.test(name) || role === "banco" || role === "feligres";
  const kid = role === "crio";
  const first = name.split(" ")[0] || "";
  const fem = FEM.test(name) || (!/(o|or|és|Don|Sr\.)$/.test(first) && h(10) < 0.45);
  let hairStyle = fem ? pick(["long", "long", "bun", "ponytail", "curly", "short"], 11) : pick(["short", "short", "buzz", "curly", "bald", "cap"], 11);
  if (old) hairStyle = fem ? pick(["bun", "short", "curly"], 12) : pick(["bald", "short", "buzz"], 12);
  if (kid) hairStyle = pick(["short", "cap", "curly", fem ? "ponytail" : "buzz"], 12);
  if (/mecanico|barrendero|chavales|aguador/.test(role) && h(13) < 0.5) hairStyle = "cap";
  const top = /aguador|chavales|colgado/.test(role) ? (h(14) < 0.7 ? "hoodie" : "jacket")
    : role === "barrendero" ? "vest" : h(14) < 0.25 ? "jacket" : h(14) < 0.35 ? "hoodie" : "tee";
  const build = kid ? "normal" : old ? pick(["normal", "barriga", "delgado"], 15) : pick(["delgado", "normal", "normal", "fuerte", "barriga"], 15);
  const base = {
    skin: pick(SKINS, 1),
    hair: old ? (h(2) < 0.6 ? "#c9c9c9" : "#9a9a9a") : pick(HAIRS, 3),
    pants: pick(PANTS, 4),
    shoes: ["#1d1d1d", "#f0f0f0", "#5a3a22", "#2a3a5a", "#d0d0d0"][Math.floor(h(5) * 5)],
    eye: pick(EYES, 6),
    jacket: pick(JACKETS, 7),
    capColor: pick(CAPS, 8),
    tights: h(9) < 0.5 ? "#2a2a2a" : pick(SKINS, 1),
    hairStyle, top, build, old, kid,
    skirt: fem && !kid && h(16) < (old ? 0.6 : 0.3),
    beard: !fem && !kid && h(17) < 0.3 ? (h(18) < 0.5 ? "full" : "mustache") : "none",
    apron: /camarero|vendedor/.test(role) ? (role === "camarero" ? "#1d1d1d" : "#e9e2d0") : null,
    height: kid ? 0.72 : 0.94 + h(19) * 0.12,
  };
  const L = e.look ? { ...base, skirt: false, top: "tee", apron: null, ...e.look } : base;   // aspecto elegido en "Crear personaje"
  if (!HAIR_STYLES.includes(L.hairStyle)) L.hairStyle = base.hairStyle;
  // Colores de banda (data/gangs.js): chaqueta, sudadera o chaleco, gorra y, si no es el jugador, pantalón
  const gang = e.gang && !e.gangHide && GANGS[e.gang];
  if (gang) {
    const c = gang.colors;
    Object.assign(L, { top: c.top, jacket: c.jacket, vestColor: c.jacket, capColor: c.cap, skirt: false, apron: null });
    if (!e.look) { L.pants = c.pants; if (h(20) < 0.55 && !L.old) L.hairStyle = "cap"; }
  }
  const [w, belly] = BUILDS[L.build] || BUILDS.normal;
  L.width = w * (L.kid ? 0.85 : 1); L.belly = belly;
  L.height = clamp(+L.height || 1, 0.6, 1.2);
  L.bling = e.bling || 0;   // joyas puestas (sim/consumo.js): cadena, reloj y medallón
  return L;
}

/* ===================================================================== */

export function createRenderer3D(glCanvas, overlayCanvas, overlay) {
  let CW = overlayCanvas.width, CH = overlayCanvas.height;   // cambian con resize()
  // Calidad gráfica (src/ajustes.js): "alta" es la de siempre; "baja" quita sombras y bordes suaves
  // y dibuja a menos resolución. El suavizado de bordes solo se puede elegir al crear el renderer.
  let quality = calidad();
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: quality === "alta", powerPreference: "high-performance" });
  // Alta: más de 1.5 apenas se nota y cuesta mucha GPU. Baja: unas 500 líneas de alto como mucho.
  const pixelRatio = () => quality === "alta" ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(1, 500 / CH);
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(CW, CH, false);
  renderer.shadowMap.enabled = quality === "alta";
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x14120f);
  // Respuesta de color "de cine": las luces fuertes no se queman y los tonos quedan más ricos
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;

  const scene = new THREE.Scene();
  // Luz de ambiente que llega de todas partes (rebotes): quita el aspecto plano de "cartón"
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  pmrem.dispose();
  const mats = new Map();   // materiales de color, reutilizados
  const mat = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, ...extra }));
    return mats.get(key);
  };
  const add = (mesh, parent = scene, shadows = true) => {
    if (shadows) { mesh.castShadow = true; mesh.receiveShadow = true; }
    parent.add(mesh);
    return mesh;
  };

  // Texturas y materiales compartidos entre trozos. Cada trozo apunta las claves que
  // usa; cuando ningún trozo cargado usa una, se libera (para no llenar la GPU al
  // recorrer todo el barrio).
  const shared = new Map();   // clave → { m, refs }
  function acquire(keys, key, make) {
    let s = shared.get(key);
    if (!s) { s = { m: make(), refs: 0 }; shared.set(key, s); }
    s.refs++; keys.push(key);
    return s.m;
  }
  function release(keys) {
    for (const key of keys) {
      const s = shared.get(key);
      if (!s || --s.refs > 0) continue;
      if (s.m.map) s.m.map.dispose();
      s.m.dispose();
      shared.delete(key);
    }
  }
  const facadeMat = (keys, b, shop) => {
    const variant = Math.floor(hash(b.x, b.y * 3) * 2);
    const graffiti = !!b.graffiti;
    return acquire(keys, `f:${b.style}:${b.color}:${b.floors}:${shop}:${variant}:${graffiti}`, () => new THREE.MeshStandardMaterial({
      map: canvasTexture(sharedFacadeCanvas(b.color, b.floors, shop, variant, b.style, graffiti), renderer, true) }));
  };
  const ROOF_TONES = ["#cfc6b4", "#bdb3a0", "#c9a88a"];
  const roofKind = b => b.style === "industrial" ? "chapa" : b.style === "antic" && hash(b.x, b.y) < 0.6 ? "teja" : "terrat";
  const roofMat = (keys, b) => {
    const kind = roofKind(b);
    const tone = kind === "teja" ? "#a8583a" : kind === "chapa" ? "#8c9196" : ROOF_TONES[Math.floor(hash(b.y, b.x) * ROOF_TONES.length)];
    return acquire(keys, `r:${kind}:${tone}`, () => new THREE.MeshStandardMaterial({ map: canvasTexture(roofTileCanvas(kind, tone), renderer, true) }));
  };
  const signMat = (keys, b) => acquire(keys, `s:${b.name}:${b.sign}`, () => new THREE.MeshBasicMaterial({
    map: canvasTexture(signCanvas(b.name, b.sign), renderer) }));
  const awningMat = (keys, color) => acquire(keys, `a:${color}`, () => new THREE.MeshStandardMaterial({
    map: canvasTexture(stripesCanvas("#f1ece0", color, 10), renderer) }));

  /* ---------- Cámara ortográfica inclinada ---------- */
  // El HUD tapa la franja superior: desplazamos el encuadre para que el jugador
  // quede centrado en la parte visible.
  let aspect = CW / CH;
  let hudShift = (VIEW_H * HUD_H / CH) / 2;
  const camera = new THREE.OrthographicCamera(
    -VIEW_H * aspect / 2, VIEW_H * aspect / 2, VIEW_H / 2 + hudShift, -VIEW_H / 2 + hudShift, 0.1, 200);
  const camTarget = new THREE.Vector3(COLS / 2, 0, ROWS / 2);
  let snapCamera = true;

  /* ---------- Luz (la sombra del sol sigue a la cámara) ---------- */
  // Cielo azul frío arriba, rebote cálido del suelo abajo; sol de tarde valenciana, dorado y algo bajo
  const HEMI_STREET = 0.8, HEMI_ROOM = 0.7;
  const hemi = new THREE.HemisphereLight(0xb9d3f2, 0x9a7a5a, HEMI_STREET);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd6a0, 3.4);
  const SUN_OFFSET = new THREE.Vector3(-20, 17, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);   // 2048 hacía ir a tirones a las GPU modestas
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 80 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.castShadow = quality === "alta";
  scene.add(sun, sun.target);

  // Cambio de calidad desde las opciones: sombras y resolución al momento (los materiales se recompilan)
  window.addEventListener("lacalle:calidad", e => {
    if (e.detail === quality) return;
    quality = e.detail;
    const alta = quality === "alta";
    renderer.shadowMap.enabled = alta;
    sun.castShadow = alta;
    scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(CW, CH, false);
  });
  // Luz de los interiores: siempre en la escena (apagada en la calle) para no recompilar materiales
  const roomLight = new THREE.PointLight(0xffffff, 0, 20, 1.6);
  scene.add(roomLight);

  /* ---------- Ciclo día/noche (la hora sale de world.time: ver sim/clock.js) ---------- */
  // Los valores de la luz de tarde de arriba son la referencia; aquí se mezclan con mediodía y noche.
  const DN = {
    hemiSky: new THREE.Color(0xb9d3f2), hemiGround: new THREE.Color(0x9a7a5a), sun: new THREE.Color(0xffd6a0),
    noonSun: new THREE.Color(0xfff1dc), goldSun: new THREE.Color(0xffb070),
    nightSky: new THREE.Color(0x2a3a66), nightGround: new THREE.Color(0x1c1814), moon: new THREE.Color(0x9fb4ff),
    sunI: sun.intensity, envI: scene.environmentIntensity, exposure: renderer.toneMappingExposure,
  };
  const SUN_BASE = SUN_OFFSET.clone();
  // Unas pocas luces fijas que se colocan en las farolas más cercanas a la cámara (siempre en la
  // escena para no recompilar materiales; de día con intensidad 0)
  // Resplandor barato de TODAS las farolas (sin luces reales): una mancha de luz en el suelo y un
  // halo alrededor del farol, con mezcla aditiva. De día su material está oculto y no se dibuja.
  const glowTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glowMat = (color) => new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity: 0, visible: false,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  // Cada modelo de farola tiene el color de su luz (sodio naranja en el puerto, LED fría en La Sèquia...)
  const lampGlow = {};
  for (const k in FAROLAS) lampGlow[k] = { pool: glowMat(FAROLAS[k].charco), halo: glowMat(FAROLAS[k].cristal) };
  const LAMP_TYPE = new Map(LAMPS.map(l => [l, barrioAt(Math.floor(l.x), Math.floor(l.y)).farola]));
  const lampType = l => LAMP_TYPE.get(l) || "fernandino";
  const LAMP_SHAPES = {   // brazo (sencilla / doble de mediana), piezas y su altura respecto a lo alto del poste
    fernandino: { arm: 0.55, armD: 0.55, headY: -0.08, glassY: -0.23, pool: 1 },
    isabelina:  { arm: 0,    armD: 0.32, headY: 0.36,  glassY: 0.14,  pool: 1.05 },
    led:        { arm: 0.7,  armD: 0.7,  headY: -0.06, glassY: -0.095, pool: 1.1 },
    baculo:     { arm: 0.8,  armD: 0.8,  headY: -0.05, glassY: -0.105, pool: 1.15 },
    sodio:      { arm: 1.0,  armD: 1.0,  headY: -0.05, glassY: -0.105, pool: 1.4 },
  };
  const poolGeo = new THREE.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2);
  const haloGeo = new THREE.PlaneGeometry(1.1, 1.1);
  const LAMP_LIGHTS = Array.from({ length: 4 }, () => {   // cada luz cuesta en TODOS los píxeles, aunque esté apagada
    const l = new THREE.PointLight(0xffb866, 0, 6, 1.6);
    scene.add(l);
    return l;
  });
  const tmpColor = new THREE.Color(), tmpColor2 = new THREE.Color();
  const tintNow = new THREE.Color(0xffffff), tintGoal = new THREE.Color();
  let tintK = 0;
  let lastDark = -1, lastMats = 0;
  function applyDayNight(world, inside) {
    const h = hourOf(world);
    const dark = inside ? 0 : 1 - daylightAt(h);
    const gold = inside ? 0 : goldenAt(h) * (1 - dark);
    const { elev, across } = sunAt(h);
    // Sol (o luna): color, fuerza y dirección. La tarde original es "across" ≈ 0.85
    tmpColor.copy(DN.noonSun).lerp(DN.goldSun, gold).lerp(DN.moon, dark);
    sun.color.copy(tmpColor);
    sun.intensity = DN.sunI * (1 - dark) * (0.85 + 0.15 * elev) + 0.35 * dark;
    if (dark < 1) SUN_OFFSET.set(-24 * across, 6 + 16 * elev, SUN_BASE.z);
    else SUN_OFFSET.set(-10, 20, 12);
    // Cielo y rebote
    hemi.color.copy(DN.hemiSky).lerp(DN.nightSky, dark);
    hemi.groundColor.copy(DN.hemiGround).lerp(DN.nightGround, dark);
    // Cada barrio tiñe un poco el aire (cálido en Ciutat Vella, frío y salino en El Port, violeta
    // de verbena en el Teatre de noche). Se funde poco a poco al cruzar de un barrio a otro.
    if (!inside) {
      const B = barrioAt(Math.floor(camTarget.x), Math.floor(camTarget.z)).tinte;
      tintGoal.set(B.dia).lerp(tmpColor2.set(B.noche), dark);
      tintNow.lerp(tintGoal, 0.04); tintK += (B.fuerza - tintK) * 0.04;
      hemi.color.lerp(tintNow, tintK);
      hemi.groundColor.lerp(tintNow, tintK * 0.6);
    }
    if (!inside) hemi.intensity = HEMI_STREET * (1 - 0.5 * dark);   // con 0.7 la gente de noche se veía negra del todo
    scene.environmentIntensity = DN.envI * (1 - 0.85 * dark);
    renderer.toneMappingExposure = DN.exposure;
    // Farolas, faros y letreros brillan más de noche (todo lo emisivo de mat())
    if (Math.abs(dark - lastDark) > 0.01 || mats.size !== lastMats) {
      lastDark = dark; lastMats = mats.size;
      for (const m of mats.values()) {
        if (!m.emissive || (m.emissive.r + m.emissive.g + m.emissive.b) === 0) continue;
        if (m.userData.baseEI == null) m.userData.baseEI = m.emissiveIntensity;
        m.emissiveIntensity = m.userData.baseEI * (1 + 3 * dark);
      }
    }
    // Luz real de las farolas cercanas. Solo hay LAMP_LIGHTS luces: para que no se vea cómo
    // saltan de una farola a otra al moverse, cada una se apaga poco a poco al acercarse al
    // límite (la distancia de la primera farola que se queda sin luz).
    bulbGlow.visible = dark > 0.02; bulbGlow.opacity = 0.7 * dark;
    for (const k in lampGlow) {
      const G = lampGlow[k];
      G.pool.visible = G.halo.visible = dark > 0.02;
      G.pool.opacity = (k === "led" ? 0.28 : 0.5) * dark; G.halo.opacity = (k === "led" ? 0.55 : 0.8) * dark;
    }
    if (dark < 0.05) { for (const l of LAMP_LIGHTS) l.intensity = 0; return; }
    const d2 = l => (l.x - camTarget.x) ** 2 + (l.y - camTarget.z) ** 2;
    const near = LAMPS.filter(l => Math.abs(l.x - camTarget.x) < 22 && Math.abs(l.y - camTarget.z) < 18)
      .sort((a, b) => d2(a) - d2(b));
    const N = LAMP_LIGHTS.length;
    const limit = near.length > N ? Math.sqrt(d2(near[N])) : Infinity;
    LAMP_LIGHTS.forEach((L, i) => {
      const l = near[i];
      if (!l) { L.intensity = 0; return; }
      const type = lampType(l), F = FAROLAS[type], reach = LAMP_SHAPES[type].arm;
      L.position.set(l.x + (l.ax || 0) * reach, F.alto - 0.4, l.y + (l.az || 0) * reach);
      L.color.set(F.luz);
      const fade = Math.min(1, Math.max(0, (limit - Math.sqrt(d2(l))) / 4));
      L.intensity = (type === "led" ? 2.6 : type === "sodio" ? 4.2 : 5) * dark * fade;
    });
  }


  // Fuera del mapa: explanada oscura
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(COLS + 200, ROWS + 200), mat("#2a2622"));
  outside.rotation.x = -Math.PI / 2;
  outside.position.set(COLS / 2, -0.02, ROWS / 2);
  scene.add(outside);

  /* ---------- Piezas reutilizables ---------- */
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.09, 1.1, 8);
  const canopyGeo = new THREE.IcosahedronGeometry(0.42, 2);
  const orangeGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const dummy = new THREE.Object3D();
  const signGeo = new THREE.PlaneGeometry(1, 1);
  // azoteas
  const tankGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.55, 12);
  const acGeo = new THREE.BoxGeometry(0.5, 0.3, 0.35);
  const antennaGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.1, 4);
  const chimneyGeo = new THREE.BoxGeometry(0.32, 0.5, 0.32);
  const skyGeo = new THREE.BoxGeometry(0.9, 0.12, 0.6);
  // farolas
  const poleGeo = new THREE.CylinderGeometry(0.035, 0.05, 2.7, 6);
  const armGeo = new THREE.BoxGeometry(0.04, 0.04, 0.55);
  const headGeo = new THREE.ConeGeometry(0.17, 0.12, 6);
  const lanternGeo = new THREE.CylinderGeometry(0.12, 0.07, 0.2, 6);
  const poleBaseGeo = new THREE.CylinderGeometry(0.07, 0.1, 0.4, 8);
  const awningGeo = new THREE.BoxGeometry(1, 0.05, 0.75);
  // cabezas y cristales de los otros modelos de farola
  const isabHeadGeo = new THREE.ConeGeometry(0.2, 0.16, 8), isabGlassGeo = new THREE.CylinderGeometry(0.16, 0.1, 0.34, 8);
  const ledHeadGeo = new THREE.BoxGeometry(0.16, 0.05, 0.42), ledGlassGeo = new THREE.BoxGeometry(0.12, 0.012, 0.34);
  const cobraHeadGeo = new THREE.BoxGeometry(0.2, 0.09, 0.44), cobraGlassGeo = new THREE.BoxGeometry(0.15, 0.02, 0.32);
  Object.assign(LAMP_SHAPES.fernandino, { head: headGeo, glass: lanternGeo });
  Object.assign(LAMP_SHAPES.isabelina, { head: isabHeadGeo, glass: isabGlassGeo });
  Object.assign(LAMP_SHAPES.led, { head: ledHeadGeo, glass: ledGlassGeo });
  Object.assign(LAMP_SHAPES.baculo, { head: cobraHeadGeo, glass: cobraGlassGeo });
  Object.assign(LAMP_SHAPES.sodio, { head: cobraHeadGeo, glass: cobraGlassGeo });
  // hoja de palmera: una lanza plana que sale del centro hacia +z
  const frondGeo = (() => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.quadraticCurveTo(0.2, 0.35, 0, 1.05); sh.quadraticCurveTo(-0.2, 0.35, 0, 0);
    return new THREE.ShapeGeometry(sh, 4).rotateX(Math.PI / 2);
  })();
  // Forma de cada especie: tronco (alto, grosor, color), copa (tamaño, aplastada, tono HSL)
  const TREE_SPECIES = {
    naranjo:   { h: 1.1, thick: 1,   trunk: "#6b5040", size: 1,    flat: 0.85, leaf: [0.28, 0.6, 0.11], fruit: true },
    platano:   { h: 1.9, thick: 1.6, trunk: "#a89c80", size: 1.45, flat: 0.8,  leaf: [0.21, 0.42, 0.2] },
    jacaranda: { h: 1.4, thick: 1.1, trunk: "#5a4a3e", size: 1.3,  flat: 0.62, leaf: [0.74, 0.38, 0.42], mix: 0.22 },
    ficus:     { h: 1.0, thick: 1.7, trunk: "#7a6e60", size: 1.35, flat: 0.9,  leaf: [0.31, 0.5, 0.075] },
    pino:      { h: 2.4, thick: 1.1, trunk: "#7a5a40", size: 1.55, flat: 0.42, leaf: [0.3, 0.32, 0.1], lean: 0.3,
                 lobes: [[0, 0, 0, 1.1], [0.45, -0.05, 0.1, 0.8], [-0.42, -0.04, 0.15, 0.8], [0.1, 0.05, -0.42, 0.75], [-0.1, 0.05, 0.42, 0.75]] },
    palmera:   { h: 3.2, thick: 1.15, trunk: "#8a7458", palm: true, lean: 0.22 },
  };

  // Relieve de fachada: una caja unidad que se escala por instancia (losas, alféizares,
  // cornisas, pretiles, impostas) y la barandilla de forja como plano recortado
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const railGeo = new THREE.PlaneGeometry(1, 1);
  const railMat = (() => {
    const c = document.createElement("canvas"); c.width = 64; c.height = 32;
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 64, 3); g.fillRect(0, 29, 64, 3); g.fillRect(0, 22, 64, 2);   // pasamanos y zócalo
    for (let x = 1; x < 64; x += 5) g.fillRect(x, 0, 2, 32);                         // barrotes
    for (let x = 6; x < 64; x += 15) { g.beginPath(); g.arc(x, 26, 3, 0, Math.PI * 2); g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.stroke(); }
    const tex = canvasTexture(c, renderer, true);
    return new THREE.MeshStandardMaterial({ color: "#2a2a2c", map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 });
  })();
  const trimMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 });
  const STONE = "#e4dac8";
  const CLOTHES = ["#f2f2f2", "#f2f2f2", "#3c6fb6", "#d65a5a", "#f0c84a", "#7a5aa8", "#2f2f2f", "#e88fb0", "#5aa86a"];

  // Balcones, alféizares, cornisa, impostas y pretil de la azotea de un edificio.
  // Solo la fachada sur se ve desde la cámara; las otras quedan de canto.
  function addRelief(b, h, group, extras, disposables, { balcony, sill, terrat, imposts, roofProps = true }) {
    const boxes = [], rails = [];
    const face = b.y + b.h, px = FLOOR_H / FH;   // metros por píxel en vertical
    const box = (x, y, z, sx, sy, sz, color) => boxes.push([x, y, z, sx, sy, sz, color]);
    const trimColor = b.style === "eixample" || b.style === "antic" ? STONE : shade(b.color, 0.12);
    let open = 0;
    for (let k = 0; k < b.w; k++) {
      if (tileAt(b.x + k, face) === BUILD) continue;   // pegado a otra finca: no se ve
      open++;
      for (let f = 0; f < b.floors - 1; f++) {
        const top = h - f * FLOOR_H;
        const bal = balcony(k, f);
        if (bal) {
          const [x0, w] = bal, cx = b.x + k + (x0 + w / 2) / BAY, y = top - 41 * px;
          box(cx, y - 0.025, face + 0.08, w / BAY + 0.06, 0.05, 0.16, "#8f877b");
          rails.push([cx, y + 0.12, face + 0.155, w / BAY + 0.04, 0.24]);
        } else {
          const sl = sill && sill(k, f);
          if (sl) box(b.x + k + (sl[0] + sl[1]) / 2 / BAY, top - sl[2] * px - 0.012, face + 0.03, (sl[1] - sl[0]) / BAY + 0.04, 0.025, 0.07, trimColor);
        }
        if (imposts && f > 0) box(b.x + k + 0.5, top + 0.01, face + 0.02, 1.001, 0.035, 0.05, trimColor);
      }
    }
    if (open) box(b.x + b.w / 2, h - 0.04, face + 0.05, b.w + 0.08, 0.08, 0.12, trimColor);   // cornisa
    if (terrat) {   // pretil del terrat
      const t = 0.07, ph = 0.16, c = shade(b.color, -0.05);
      box(b.x + b.w / 2, h + ph / 2, b.y + t / 2, b.w, ph, t, c);
      box(b.x + b.w / 2, h + ph / 2, face - t / 2, b.w, ph, t, c);
      box(b.x + t / 2, h + ph / 2, b.y + b.h / 2, t, ph, b.h - 2 * t, c);
      box(b.x + b.w - t / 2, h + ph / 2, b.y + b.h / 2, t, ph, b.h - 2 * t, c);
      if (roofProps && b.w >= 3 && b.h >= 3) {
        // caseta de la escalera en una esquina del fondo, con su puerta
        const cw = Math.min(1.5, b.w * 0.35), cd = Math.min(1.1, b.h * 0.3), chh = 0.6;
        const left = hash(b.x, b.y * 5) < 0.5;
        const cx = left ? b.x + 0.25 + cw / 2 : b.x + b.w - 0.25 - cw / 2, cz = b.y + 0.25 + cd / 2;
        box(cx, h + chh / 2, cz, cw, chh, cd, shade(b.color, 0.05));
        box(cx, h + chh + 0.025, cz, cw + 0.08, 0.05, cd + 0.08, "#b7ad9c");
        box(cx + (left ? 0.2 : -0.2), h + 0.24, cz + cd / 2 + 0.01, 0.3, 0.48, 0.02, "#5b4a3a");
        // tendederos con ropa de colores
        if (b.finca && hash(b.x * 7, b.y) < 0.8) {
          const x0 = b.x + 0.35, x1 = b.x + b.w - 0.35, len = x1 - x0, y = h + 0.5;
          const lines = b.h >= 5 ? 3 : 2;
          for (let l = 0; l < lines; l++) {
            const z = b.y + b.h * (0.45 + l * 0.14);
            box(x0, h + 0.25, z, 0.03, 0.5, 0.03, "#6a6a6a"); box(x1, h + 0.25, z, 0.03, 0.5, 0.03, "#6a6a6a");
            box(x0 + len / 2, y, z, len, 0.008, 0.008, "#d0d0d0");
            for (let x = x0 + 0.2; x < x1 - 0.15; x += 0.26) {
              const r = hash(x * 13 + l, b.y + z);
              if (r < 0.35) continue;
              const gw = 0.12 + r * 0.1, gh = 0.14 + hash(r * 7, l) * 0.16;
              box(x, y - gh / 2, z, gw, gh, 0.012, CLOTHES[Math.floor(hash(x, r * 31) * CLOTHES.length)]);
            }
          }
        }
        // placas solares en algunos bloques modernos
        if (b.style === "residencial" && hash(b.y, b.x * 3) < 0.5) {
          for (let k = 0; k < Math.min(4, b.w - 2); k++) {
            box(b.x + 1 + k * 0.7 + 0.3, h + 0.2, b.y + b.h - 0.9, 0.6, 0.03, 0.9, "#26364f");
          }
        }
      }
    }
    const col = new THREE.Color();
    if (boxes.length) {
      const m = new THREE.InstancedMesh(boxGeo, trimMat, boxes.length);
      boxes.forEach(([x, y, z, sx, sy, sz, color], n) => {
        dummy.position.set(x, y, z); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
        m.setMatrixAt(n, dummy.matrix);
        m.setColorAt(n, col.set(color));
      });
      dummy.scale.set(1, 1, 1);
      m.castShadow = m.receiveShadow = true;
      group.add(m); extras.push(m); disposables.push(m);
    }
    if (rails.length) {
      const m = new THREE.InstancedMesh(railGeo, railMat, rails.length);
      rails.forEach(([x, y, z, sx, sy], n) => {
        dummy.position.set(x, y, z); dummy.scale.set(sx, sy, 1); dummy.updateMatrix();
        m.setMatrixAt(n, dummy.matrix);
      });
      dummy.scale.set(1, 1, 1);
      m.castShadow = true;
      group.add(m); extras.push(m); disposables.push(m);
    }
  }

  // Tejado a dos aguas de teja árabe (cumbrera en el lado largo), con un poco de alero
  function gableGeometry(w, d, rise) {
    const alongX = w >= d, L = alongX ? w : d, S = alongX ? d : w, o = 0.1;
    const hs = S / 2 + o, slope = Math.hypot(hs, rise);
    // en coordenadas locales: a lo largo = u, a lo ancho = v
    const P = (a, c, y) => alongX ? [a, y, c] : [c, y, a];
    const a0 = -L / 2 - o, a1 = L / 2 + o;
    const pos = [], uv = [];
    const quad = (p, q, r2, t, uvs) => { pos.push(...p, ...q, ...r2, ...p, ...r2, ...t); uv.push(...uvs[0], ...uvs[1], ...uvs[2], ...uvs[0], ...uvs[2], ...uvs[3]); };
    // vertiente + y vertiente - (orden de vértices para que la normal mire hacia fuera)
    const flip = alongX ? 1 : -1;
    const R = ROOF_REP, sl = [[0, 0], [(L + 2 * o) / R, 0], [(L + 2 * o) / R, slope / R], [0, slope / R]];
    if (flip > 0) {
      quad(P(a0, hs, -0.02), P(a1, hs, -0.02), P(a1, 0, rise), P(a0, 0, rise), sl);
      quad(P(a1, -hs, -0.02), P(a0, -hs, -0.02), P(a0, 0, rise), P(a1, 0, rise), sl);
    } else {
      quad(P(a1, hs, -0.02), P(a0, hs, -0.02), P(a0, 0, rise), P(a1, 0, rise), sl);
      quad(P(a0, -hs, -0.02), P(a1, -hs, -0.02), P(a1, 0, rise), P(a0, 0, rise), sl);
    }
    const tri = [];
    const end = (a, s2) => tri.push(...P(a, -S / 2 * s2, 0), ...P(a, S / 2 * s2, 0), ...P(a, 0, rise - 0.01));
    end(L / 2, flip); end(-L / 2, -flip);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([...pos, ...tri], 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute([...uv, ...new Array(tri.length / 3 * 2).fill(0)], 2));
    geo.computeVertexNormals();
    geo.addGroup(0, pos.length / 3, 0);
    geo.addGroup(pos.length / 3, tri.length / 3, 1);
    return geo;
  }

  // Cubierta de nave en diente de sierra: chapa inclinada y cristalera vertical mirando al sur
  function sawGeometry(w, d, rise = 0.45) {
    const n = Math.max(1, Math.round(d / 1.6)), P = d / n, R = ROOF_REP;
    const x0 = -w / 2, x1 = w / 2, pos = [], uv = [], gl = [];
    for (let k = 0; k < n; k++) {
      const z0 = -d / 2 + k * P, z1 = z0 + P;   // la chapa sube de z0 (norte) a z1 (sur)
      const sl = Math.hypot(P, rise) / R;
      pos.push(x0, 0, z0, x0, rise, z1, x1, rise, z1, x0, 0, z0, x1, rise, z1, x1, 0, z0);
      uv.push(0, 0, 0, sl, w / R, sl, 0, 0, w / R, sl, w / R, 0);
      gl.push(x0, 0, z1, x1, 0, z1, x1, rise, z1, x0, 0, z1, x1, rise, z1, x0, rise, z1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([...pos, ...gl], 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute([...uv, ...new Array(gl.length / 3 * 2).fill(0)], 2));
    geo.computeVertexNormals();
    geo.addGroup(0, pos.length / 3, 0);
    geo.addGroup(pos.length / 3, gl.length / 3, 1);
    return geo;
  }

  /* ---------- Edificios ---------- */
  let loadedBuildings = [];   // los de los trozos cargados (para el fundido)

  function makeCoreBuilding(b, group, disposables) {
    const h = b.floors * FLOOR_H;
    const [dx, dy, side] = b.door;
    const doorOn = s => side !== s ? null
      : s === "S" ? dx - b.x : s === "N" ? b.x + b.w - 1 - dx
      : s === "W" ? dy - b.y : b.y + b.h - 1 - dy;
    const face = (len, s) => {
      const tex = canvasTexture(facadeCanvas(b, len, doorOn(s), side === s ? b.sign : null, s === "S"), renderer);
      disposables.push(tex);
      return new THREE.MeshStandardMaterial({ map: tex });
    };
    const roofTex = canvasTexture(roofCanvas(b), renderer);
    disposables.push(roofTex);
    const materials = [face(b.h, "E"), face(b.h, "W"), new THREE.MeshStandardMaterial({ map: roofTex }),
      new THREE.MeshStandardMaterial({ color: "#333" }), face(b.w, "S"), face(b.w, "N")];
    disposables.push(...materials);
    const geo = new THREE.BoxGeometry(b.w, h, b.h);
    disposables.push(geo);
    const mesh = add(new THREE.Mesh(geo, materials), group);
    mesh.position.set(b.x + b.w / 2, h / 2, b.y + b.h / 2);
    if (b.bar) {   // toldo a rayas del bar sobre la terraza
      const tex = canvasTexture(stripesCanvas("#f1ece0", "#2f7d4f", 12), renderer);
      const m = new THREE.MeshStandardMaterial({ map: tex });
      const g = new THREE.BoxGeometry(b.w - 0.4, 0.05, 0.9);
      disposables.push(tex, m, g);
      const awning = add(new THREE.Mesh(g, m), group);
      awning.position.set(b.x + b.w / 2, 1.05, b.y + b.h + 0.42);
      awning.rotation.x = 0.28;
    }
    const extras = [];
    addRelief(b, h, group, extras, disposables, {
      balcony: (k, f) => coreBalcony(b, b.w, k, f) ? [12, 40] : null, sill: () => SILLS.core, terrat: true, roofProps: false });   // la azotea ya trae su dibujo
    return { b, h, mesh, own: true, baseMats: materials, opacity: 1, extras };
  }

  // El Port: algunas naves sin rótulo son patios de contenedores (tapia, verja y pilas de
  // contenedores). Siguen siendo sólidas para el juego: solo cambia lo que se ve.
  const CONTAINER_COLORS = ["#b5452f", "#2f6db5", "#3f7a4a", "#c9a030", "#7a3b6b", "#d06a2a", "#2a5a6a", "#c43b3b"];
  const containerGeo = new THREE.BoxGeometry(1, 1, 1);
  const containerTex = (() => {   // chapa ondulada en blanco: el color lo pone cada material
    const c = document.createElement("canvas"); c.width = 64; c.height = 32;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, 64, 32);
    for (let x = 0; x < 64; x += 4) { g.fillStyle = "rgba(0,0,0,.16)"; g.fillRect(x, 0, 2, 32); }
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 0, 64, 2); g.fillRect(0, 30, 64, 2);
    return canvasTexture(c, renderer, true);
  })();
  const containerMats = new Map();
  const containerMat = c => containerMats.get(c) || containerMats.set(c, new THREE.MeshStandardMaterial({ color: c, map: containerTex, roughness: 0.6, metalness: 0.2 })).get(c);
  const isYard = b => b.style === "industrial" && !b.name && !b.core && b.w >= 3 && b.h >= 3 && hash(b.x * 13, b.y * 7) < 0.85;
  function makeYard(b, group, disposables) {
    const wallH = 1.1;
    const wallMat = new THREE.MeshStandardMaterial({ color: "#b8b2a6", roughness: 0.95 });
    disposables.push(wallMat);
    const [dx, dy, side] = b.door;
    const walls = [];
    const wall = (x, z, w, d) => { const m = add(new THREE.Mesh(boxGeo, wallMat), group); m.position.set(x, wallH / 2, z); m.scale.set(w, wallH, d); walls.push(m); };
    const t = 0.15;
    // tapias con hueco para la verja delante de la puerta
    const gap = (from, to, at, horiz, doorAt) => {
      if (doorAt == null) { horiz ? wall((from + to) / 2, at, to - from, t) : wall(at, (from + to) / 2, t, to - from); return; }
      const a0 = doorAt - 0.6, a1 = doorAt + 1.6;
      if (a0 > from) horiz ? wall((from + a0) / 2, at, a0 - from, t) : wall(at, (from + a0) / 2, t, a0 - from);
      if (to > a1) horiz ? wall((a1 + to) / 2, at, to - a1, t) : wall(at, (a1 + to) / 2, t, to - a1);
    };
    gap(b.x, b.x + b.w, b.y + t / 2, true, side === "N" ? dx : null);
    gap(b.x, b.x + b.w, b.y + b.h - t / 2, true, side === "S" ? dx : null);
    gap(b.y, b.y + b.h, b.x + t / 2, false, side === "W" ? dy : null);
    gap(b.y, b.y + b.h, b.x + b.w - t / 2, false, side === "E" ? dy : null);
    // suelo de hormigón con manchas
    const floor = add(new THREE.Mesh(boxGeo, mat("#9a968e", { roughness: 1 })), group, false);
    floor.position.set(b.x + b.w / 2, 0.02, b.y + b.h / 2); floor.scale.set(b.w - 0.1, 0.04, b.h - 0.1); floor.receiveShadow = true;
    // verja corredera
    const gate = add(new THREE.Mesh(fencePanelGeo, fenceMat), group, false);
    gate.scale.set(2.0, wallH / 0.9, 1);
    if (side === "S" || side === "N") gate.position.set(dx + 0.5, wallH / 2, side === "S" ? b.y + b.h - 0.05 : b.y + 0.05);
    else { gate.position.set(side === "W" ? b.x + 0.05 : b.x + b.w - 0.05, wallH / 2, dy + 0.5); gate.rotation.y = Math.PI / 2; }
    // contenedores en fila, de 1 a 3 de alto, lejos de la verja
    const boxes = [];
    const along = b.w >= b.h, L = along ? b.w : b.h, D = along ? b.h : b.w;
    const rows = Math.max(1, Math.floor((D - 0.5) / 1.25)), slots = Math.max(1, Math.floor((L - 0.3) / 2.5));
    const door = along ? dx + 0.5 : dy + 0.5, start = (along ? b.x : b.y) + (L - slots * 2.5) / 2;
    for (let r = 0; r < rows; r++) for (let k = 0; k < slots; k++) {
      const c = start + k * 2.5 + 1.25, depth = (along ? b.y : b.x) + (D - rows * 1.25) / 2 + r * 1.25 + 0.62;
      if (Math.abs(c - door) < 1.6 && slots > 1) continue;              // la entrada, despejada
      const hh = hash(b.x + k * 3, b.y + r * 7), n = 1 + Math.floor(hh * 3);
      const [cx, cz] = along ? [c, depth] : [depth, c];
      for (let q = 0; q < n; q++) boxes.push([cx, 0.5 + q * 1.0, cz, along, CONTAINER_COLORS[Math.floor(hash(b.x * 3 + k * 17 + q * 29, b.y * 5 + r * 13) * CONTAINER_COLORS.length)]]);
    }
    let h = wallH;
    const stacks = [];
    for (const [x, y, z, al, c] of boxes) {
      const m = add(new THREE.Mesh(containerGeo, containerMat(c)), group);
      m.position.set(x, y, z); m.rotation.y = al ? 0 : Math.PI / 2; m.scale.set(Math.min(2.4, (al ? b.w : b.h) - 0.4), 0.98, 1.15);
      stacks.push(m);
      h = Math.max(h, y + 0.5);
    }
    const extras = [...stacks, gate];
    return { b, h, mesh: walls[0], own: true, baseMats: [wallMat], opacity: 1, extras };
  }

  function makeBuilding(b, group, disposables, keys) {
    if (b.core) return makeCoreBuilding(b, group, disposables);
    if (isYard(b)) return makeYard(b, group, disposables);
    const h = b.floors * FLOOR_H;
    const [dx, dy, side] = b.door;
    const doorOn = s => side !== s ? null
      : s === "S" ? dx - b.x : s === "N" ? b.x + b.w - 1 - dx
      : s === "W" ? dy - b.y : b.y + b.h - 1 - dy;
    const shop = !!b.name;
    const geo = buildingGeometry(b, h, doorOn);
    disposables.push(geo);
    const baseMats = [facadeMat(keys, b, shop), roofMat(keys, b)];
    const mesh = add(new THREE.Mesh(geo, baseMats), group);
    mesh.position.set(b.x + b.w / 2, h / 2, b.y + b.h / 2);
    const extras = [];   // lo que se esconde cuando el edificio se vuelve translúcido

    // Rótulo de la tienda sobre la puerta y toldo a rayas
    const cx = dx + 0.5, cy = dy + 0.5;
    const onFace = (obj, y, out = 0.02) => {
      if (side === "S") obj.position.set(cx, y, b.y + b.h + out);
      else if (side === "N") { obj.position.set(cx, y, b.y - out); obj.rotation.y = Math.PI; }
      else if (side === "E") { obj.position.set(b.x + b.w + out, y, cy); obj.rotation.y = Math.PI / 2; }
      else { obj.position.set(b.x - out, y, cy); obj.rotation.y = -Math.PI / 2; }
    };
    let sign = null;
    if (shop && b.sign) {
      const m = signMat(keys, b);
      const asp = m.map.image.width / m.map.image.height;
      const sh = 0.24, sw = Math.min(b.w - 0.2, sh * asp);
      sign = new THREE.Mesh(signGeo, m);
      sign.scale.set(sw, sh, 1);
      onFace(sign, FLOOR_H - 0.06);
      group.add(sign);
      extras.push(sign);
      if (b.style !== "industrial") {
        const aw = new THREE.Group();
        const a = add(new THREE.Mesh(awningGeo, awningMat(keys, b.sign)), aw);
        a.scale.set(Math.min(b.w - 0.4, 1.8), 1, 0.5); a.position.set(0, 0, 0.17); a.rotation.x = 0.45;
        onFace(aw, FLOOR_H - 0.14, 0);
        group.add(aw);
        extras.push(aw);
      }
    }

    // Relieve de la fachada sur: la casilla k cae en la casilla (k + off) de la textura compartida
    const kind = roofKind(b);
    const dS = doorOn("S");
    const off = dS != null ? DOOR_BAY - dS : Math.floor(hash(b.x + 4, b.y) * PERIOD);
    const variant = Math.floor(hash(b.x, b.y * 3) * 2);
    const tb = k => (((k + off) % PERIOD) + PERIOD) % PERIOD;
    addRelief(b, h, group, extras, disposables, {
      balcony: (k, f) => balconyAt(b.style, tb(k), f, variant, b.floors),
      sill: SILLS[b.style] ? () => SILLS[b.style] : null,
      terrat: kind === "terrat", imposts: b.style === "eixample" });

    // Cosas en la azotea según el estilo: depósitos, aparatos de aire, antenas, chimeneas, lucernarios
    const r = hash(b.x * 3, b.y * 7);
    let top = h;
    if (kind === "teja") {
      const rise = Math.min(0.7, Math.min(b.w, b.h) * 0.2);
      const gGeo = gableGeometry(b.w, b.h, rise);
      disposables.push(gGeo);
      const roof = add(new THREE.Mesh(gGeo, [roofMat(keys, b), mat(shade(b.color, -0.1), { side: THREE.DoubleSide })]), group);
      roof.position.set(b.x + b.w / 2, h, b.y + b.h / 2);
      extras.push(roof);
      top = h + rise * 0.55;
    }
    const put = (geo, color, x, y, z, shadows = true) => { const m = add(new THREE.Mesh(geo, mat(color)), group, shadows); m.position.set(x, y, z); extras.push(m); return m; };
    let rx = k => b.x + 0.5 + hash(b.x + k, b.y * 3 + k) * (b.w - 1), rz = k => b.y + 0.5 + hash(b.y + k * 5, b.x + k) * (b.h - 1);
    if (kind === "terrat" && b.w >= 3 && b.h >= 3) {
      // con caseta: depósito, aire y antena en la otra mitad del fondo, lejos de la caseta y de los tendederos
      const left = hash(b.x, b.y * 5) < 0.5, hw = b.w / 2;
      rx = k => (left ? b.x + hw + 0.4 : b.x + 0.4) + hash(b.x + k, b.y * 3 + k) * Math.max(0, hw - 0.8);
      rz = k => b.y + 0.45 + hash(b.y + k * 5, b.x + k) * Math.max(0, b.h * 0.38 - 0.5);
    }
    if (kind === "teja") { if (r < 0.7) put(chimneyGeo, "#9a6a4a", rx(1), top + 0.25, rz(1)); }
    else if (kind === "chapa") {
      if (b.h >= 3) {
        const sGeo = sawGeometry(b.w, b.h);
        disposables.push(sGeo);
        const roof = add(new THREE.Mesh(sGeo, [roofMat(keys, b), mat("#8fb3c4", { roughness: 0.25, metalness: 0.3, side: THREE.DoubleSide })]), group);
        roof.position.set(b.x + b.w / 2, h, b.y + b.h / 2);
        extras.push(roof);
      } else put(skyGeo, "#b8d0d8", b.x + b.w / 2, top + 0.06, b.y + b.h / 2, false);
    }
    else {
      if (r < 0.75) put(tankGeo, "#e9e4da", rx(2), top + 0.28, rz(2));
      if (r > 0.3) put(acGeo, "#d8d8d8", rx(3), top + 0.15, rz(3));
      if (r < 0.5) put(antennaGeo, "#555555", rx(4), top + 0.55, rz(4), false);
    }
    return { b, h, mesh, own: false, baseMats, opacity: 1, extras };
  }

  /* ---------- Trozos: suelo, edificios, árboles y mobiliario ---------- */
  // Un trozo se monta en 3 pasos (suelo, edificios, resto). Los que se ven se
  // completan al momento; los precargados avanzan un paso por fotograma.
  const pending = new Set();

  function buildChunk(c) {
    const group = new THREE.Group();
    const disposables = [], keys = [];
    const x0 = c.ci * CHUNK, y0 = c.cj * CHUNK, x1 = x0 + c.w, y1 = y0 + c.h;
    const inChunk = (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1;
    const extra = { group, blds: [], disposables, keys, steps: [] };

    // Suelo
    extra.steps.push(() => {
      const tex = canvasTexture(c.canvas, renderer);
      const gGeo = new THREE.PlaneGeometry(c.w, c.h);
      const gMat = new THREE.MeshStandardMaterial({ map: tex });
      disposables.push(tex, gGeo, gMat);
      const ground = new THREE.Mesh(gGeo, gMat);
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(x0 + c.w / 2, 0, y0 + c.h / 2);
      ground.receiveShadow = true;
      group.add(ground);
    });

    // Edificios (cada uno en el trozo donde cae su centro)
    extra.steps.push(() => {
      extra.blds = BUILDINGS.filter(b => inChunk(Math.floor(b.x + b.w / 2), Math.floor(b.y + b.h / 2)))
        .map(b => makeBuilding(b, group, disposables, keys));
    });

    extra.steps.push(() => buildChunkDetails(group, disposables, inChunk, [x0, y0, x1, y1]));

    group.visible = false;   // se enseña cuando entra en pantalla (puede venir precargado)
    scene.add(group);
    pending.add(extra);
    return extra;
  }

  // Ejecuta los pasos pendientes de un trozo (todos, o solo uno)
  function advance(extra, all) {
    while (extra.steps.length) {
      extra.steps.shift()();
      if (!all) break;
    }
    if (!extra.steps.length) pending.delete(extra);
  }

  function buildChunkDetails(group, disposables, inChunk, [x0, y0, x1, y1]) {
    // Bordillos con altura y pilonas en el borde de la acera (donde la 2D los pinta)
    const curbs = [], bollards = [];
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      const t = GRID[j][i];
      if (t === ROAD || t === BUILD) continue;
      const up = tileAt(i, j - 1) === ROAD, dn = tileAt(i, j + 1) === ROAD, lf = tileAt(i - 1, j) === ROAD, rt = tileAt(i + 1, j) === ROAD;
      if (!(up || dn || lf || rt)) continue;
      const cw = 3 / T;
      if (up) curbs.push([i + 0.5, j + cw / 2, 1, cw]);
      if (dn) curbs.push([i + 0.5, j + 1 - cw / 2, 1, cw]);
      if (lf) curbs.push([i + cw / 2, j + 0.5, cw, 1]);
      if (rt) curbs.push([i + 1 - cw / 2, j + 0.5, cw, 1]);
      if ((i + j) % 3 === 0 && t === WALK) bollards.push([i + (lf ? 7 : rt ? T - 7 : 16) / T, j + (up ? 7 : dn ? T - 7 : 16) / T]);
    }
    if (curbs.length) {
      const m = new THREE.InstancedMesh(boxGeo, mat("#a39d90", { roughness: 0.8 }), curbs.length);
      curbs.forEach(([x, z, sx, sz], n) => { dummy.position.set(x, 0.045, z); dummy.scale.set(sx, 0.09, sz); dummy.updateMatrix(); m.setMatrixAt(n, dummy.matrix); });
      dummy.scale.set(1, 1, 1);
      m.receiveShadow = true;
      group.add(m); disposables.push(m);
    }
    if (bollards.length) {
      const m = new THREE.InstancedMesh(bollardGeo, mat("#55524c", { roughness: 0.5, metalness: 0.4 }), bollards.length);
      bollards.forEach(([x, z], n) => { dummy.position.set(x, 0.15, z); dummy.updateMatrix(); m.setMatrixAt(n, dummy.matrix); });
      m.castShadow = true;
      group.add(m); disposables.push(m);
    }

    // Árboles: cada barrio con su especie (naranjos, plátanos, palmeras, jacarandas, ficus, pinos).
    // Una malla instanciada por pieza y especie en cada trozo.
    const trees = { };
    const addT = (sp, x, z, rot) => (trees[sp] || (trees[sp] = [])).push([x, z, rot]);
    for (const [i, j] of TREES) if (inChunk(i, j)) addT(especieAt(i, j), i + 0.5, j + 0.5, hash(i, j) * 6);
    for (const d of DECOR) if (d.type === "arbol" && inChunk(Math.floor(d.x), Math.floor(d.y))) addT(d.sp, d.x, d.y, d.rot);
    const leaf = new THREE.Color();
    for (const sp in trees) {
      const list = trees[sp], S = TREE_SPECIES[sp] || TREE_SPECIES.naranjo;
      const ms = [];
      const trunks = new THREE.InstancedMesh(trunkGeo, mat(S.trunk, { roughness: 0.9 }), list.length);
      ms.push(trunks);
      list.forEach(([x, z, rot], n) => {
        const lean = S.lean ? (hash(x * 7, z * 3) - 0.5) * S.lean : 0;
        dummy.position.set(x + Math.sin(lean) * S.h * 0.5 * Math.cos(rot), S.h / 2, z + Math.sin(lean) * S.h * 0.5 * Math.sin(rot));
        dummy.rotation.set(Math.sin(rot) * lean, 0, -Math.cos(rot) * lean);
        dummy.scale.set(S.thick, S.h / 1.1, S.thick); dummy.updateMatrix();
        trunks.setMatrixAt(n, dummy.matrix);
      });
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      // copa: varias bolas de follaje con su tono, o las hojas de la palmera
      const top = ([x, z, rot]) => {
        const lean = S.lean ? (hash(x * 7, z * 3) - 0.5) * S.lean : 0;
        return [x + Math.sin(lean) * S.h * Math.cos(rot), z + Math.sin(lean) * S.h * Math.sin(rot)];
      };
      if (S.palm) {
        const N = 9;
        const fronds = new THREE.InstancedMesh(frondGeo, mat("#ffffff", { side: THREE.DoubleSide, roughness: 0.8 }), list.length * N);
        const dates = new THREE.InstancedMesh(orangeGeo, mat("#8a5a2a"), list.length * 4);
        list.forEach((t, n) => {
          const [tx, tz] = top(t), rot = t[2];
          for (let k = 0; k < N; k++) {
            const up = k >= N - 2;                         // dos hojas nuevas casi de pie
            dummy.rotation.set(up ? -0.9 - hash(k, n) * 0.4 : 0.15 + hash(k + n, tx) * 0.55, rot + k * (Math.PI * 2 / N) + hash(k, tz) * 0.4, 0, "YXZ");
            const len = up ? 0.75 : 1 + hash(n, k) * 0.35;
            dummy.scale.set(1, 1, len);
            dummy.position.set(tx, S.h - 0.02, tz); dummy.updateMatrix();
            fronds.setMatrixAt(n * N + k, dummy.matrix);
            fronds.setColorAt(n * N + k, leaf.setHSL(0.24 + hash(k, n) * 0.05, 0.45, up ? 0.3 : 0.16 + hash(n + k, 3) * 0.08));
          }
          dummy.rotation.set(0, 0, 0, "XYZ"); dummy.scale.set(1.3, 1.3, 1.3);
          for (let k = 0; k < 4; k++) {
            const a = rot + k * 1.6;
            dummy.position.set(tx + Math.cos(a) * 0.13, S.h - 0.18, tz + Math.sin(a) * 0.13); dummy.updateMatrix();
            dates.setMatrixAt(n * 4 + k, dummy.matrix);
          }
          dummy.scale.set(1, 1, 1);
        });
        ms.push(fronds, dates);
      } else {
        const LOBES = S.lobes || [[0, 0, 0, 1.15], [0.28, -0.08, 0.12, 0.85], [-0.26, -0.05, 0.16, 0.8], [0.05, 0.18, -0.2, 0.8], [-0.1, 0.22, 0.2, 0.7]];
        const canopies = new THREE.InstancedMesh(canopyGeo, mat("#ffffff", { flatShading: true, roughness: 0.85 }), list.length * LOBES.length);
        list.forEach((t, n) => {
          const [tx, tz] = top(t), rot = t[2], i = Math.floor(tx), j = Math.floor(tz);
          const cs = Math.cos(rot), sn = Math.sin(rot);
          LOBES.forEach(([ox, oy, oz, sc], k) => {
            const w = S.size;
            dummy.position.set(tx + (ox * cs - oz * sn) * w, S.h + 0.35 * w + oy * w, tz + (ox * sn + oz * cs) * w);
            dummy.scale.set(sc * w, sc * w * S.flat, sc * w); dummy.rotation.set(0, rot + k, 0); dummy.updateMatrix();
            canopies.setMatrixAt(n * LOBES.length + k, dummy.matrix);
            const [hu, sa, li] = S.leaf;
            // la jacaranda mezcla alguna bola verde entre las moradas
            const green = S.mix && hash(k * 3 + i, j) < S.mix;
            canopies.setColorAt(n * LOBES.length + k, green ? leaf.setHSL(0.27, 0.45, 0.14)
              : leaf.setHSL(hu + hash(i + k, j) * 0.04, sa, li + hash(k, i + j) * 0.05 + oy * 0.1));
          });
        });
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
        ms.push(canopies);
        if (S.fruit) {   // naranjas
          const oranges = new THREE.InstancedMesh(orangeGeo, mat("#f08a24"), list.length * 8);
          list.forEach(([x, z], n) => {
            const i = Math.floor(x), j = Math.floor(z);
            for (let k = 0; k < 8; k++) {
              const a = hash(i + k, j) * Math.PI * 2, e = (hash(k, i + j) - 0.3) * 1.2;
              dummy.position.set(x + Math.cos(a) * Math.cos(e) * 0.6, S.h + 0.35 + Math.sin(e) * 0.5, z + Math.sin(a) * Math.cos(e) * 0.6);
              dummy.updateMatrix();
              oranges.setMatrixAt(n * 8 + k, dummy.matrix);
            }
          });
          ms.push(oranges);
        }
      }
      for (const m of ms) { m.castShadow = true; m.receiveShadow = true; }
      group.add(...ms);
      disposables.push(...ms);
    }

    // Farolas: cada barrio tiene su modelo (ver FAROLAS en data/barrios.js).
    // Poste, brazo (dos en las medianas), cabeza y cristal; de noche, mancha de luz y halo.
    const byType = {};
    for (const l of LAMPS) if (inChunk(Math.floor(l.x), Math.floor(l.y))) (byType[lampType(l)] || (byType[lampType(l)] = [])).push(l);
    for (const type in byType) {
      const lamps = byType[type], F = FAROLAS[type], P = LAMP_SHAPES[type];
      const arms = lamps.reduce((s, l) => s + (l.double ? 2 : 1), 0);
      const metal = mat(F.metal, { roughness: 0.5, metalness: 0.5 });
      const poles = new THREE.InstancedMesh(poleGeo, metal, lamps.length);
      const bases = new THREE.InstancedMesh(poleBaseGeo, metal, lamps.length);
      const armM = new THREE.InstancedMesh(armGeo, metal, arms);
      const heads = new THREE.InstancedMesh(P.head, metal, arms);
      const glass = new THREE.InstancedMesh(P.glass, mat(F.cristal, { emissive: F.luz, emissiveIntensity: 0.5, roughness: 0.2 }), arms);
      const pools = new THREE.InstancedMesh(poolGeo, lampGlow[type].pool, arms), haloM = new THREE.InstancedMesh(haloGeo, lampGlow[type].halo, arms);
      pools.renderOrder = haloM.renderOrder = 2;
      let a = 0;
      lamps.forEach((l, n) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(l.x, F.alto / 2, l.y); dummy.scale.set(1, F.alto / 2.7, 1); dummy.updateMatrix();
        poles.setMatrixAt(n, dummy.matrix);
        dummy.scale.set(1, 1, 1);
        dummy.position.set(l.x, 0.2, l.y); dummy.updateMatrix();
        bases.setMatrixAt(n, dummy.matrix);
        const reach = l.double ? P.armD : P.arm;
        for (const sgn of l.double ? [1, -1] : [1]) {
          const ax = l.ax * sgn, az = l.az * sgn, hx = l.x + ax * reach, hz = l.y + az * reach;
          dummy.rotation.set(0, Math.atan2(ax, az), 0);
          dummy.position.set(l.x + ax * reach / 2, F.alto - 0.08, l.y + az * reach / 2);
          dummy.scale.set(1, 1, Math.max(0.01, reach / 0.55)); dummy.updateMatrix();
          armM.setMatrixAt(a, dummy.matrix);
          dummy.scale.set(1, 1, 1);
          dummy.position.set(hx, F.alto + P.headY, hz); dummy.updateMatrix();
          heads.setMatrixAt(a, dummy.matrix);
          dummy.position.y = F.alto + P.glassY; dummy.updateMatrix();
          glass.setMatrixAt(a, dummy.matrix);
          dummy.rotation.set(-TILT, 0, 0); dummy.updateMatrix();   // el halo mira a la cámara (inclinación fija)
          haloM.setMatrixAt(a, dummy.matrix);
          dummy.rotation.set(0, 0, 0); dummy.position.set(hx, 0.04, hz); dummy.scale.set(P.pool, 1, P.pool); dummy.updateMatrix();
          pools.setMatrixAt(a, dummy.matrix);
          dummy.scale.set(1, 1, 1);
          a++;
        }
        dummy.rotation.set(0, 0, 0);
      });
      poles.castShadow = heads.castShadow = bases.castShadow = true;
      group.add(poles, armM, heads, glass, bases, pools, haloM);
      disposables.push(poles, armM, heads, glass, bases, pools, haloM);
    }

    // Semáforos de los cruces con avenida (sim/semaforos.js): un poste en cada esquina, del lado
    // por el que llega el tráfico al que manda, con las tres luces arriba para que se vean desde la cámara
    for (const X of INTERSECTIONS) {
      if (!X.signal) continue;
      const corners = [
        [X.tx - 0.3, X.ty + X.th + 0.3, "h"],          // SO: los que van hacia el este
        [X.tx + X.tw + 0.3, X.ty - 0.3, "h"],          // NE: hacia el oeste
        [X.tx - 0.3, X.ty - 0.3, "v"],                 // NO: hacia el sur
        [X.tx + X.tw + 0.3, X.ty + X.th + 0.3, "v"],   // SE: hacia el norte
      ];
      for (const [x, z, axis] of corners) {
        if (!inChunk(Math.floor(x), Math.floor(z))) continue;
        add(new THREE.Mesh(sigPostGeo, mat("#2e3238")), group).position.set(x, 1.25, z);
        const box = add(new THREE.Mesh(sigBoxGeo, mat("#1e2226")), group);
        box.position.set(x, 2.55, z);
        if (axis === "v") box.rotation.y = Math.PI / 2;
        ["red", "amber", "green"].forEach((col, k) => {
          const l = new THREE.Mesh(sigLampGeo, sigMat(X.phase, axis, col));
          const off = (k - 1) * 0.2;
          l.position.set(x + (axis === "h" ? off : 0), 2.66, z + (axis === "v" ? off : 0));
          group.add(l);
        });
      }
    }

    // Decorado de cada barrio (data/barrios.js): macetas, bicis, contenedores, motos, palés...
    buildDecor(group, inChunk);

    // Fuentes
    for (const f of FOUNTAINS) {
      if (!inChunk(f.x, f.y)) continue;
      const fx = f.x + f.w / 2, fz = f.y + f.h / 2;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.96, 0.34, 32), mat("#a59e92")), group).position.set(fx, 0.17, fz);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.04, 32), mat("#5a9fbf")), group, false).position.set(fx, 0.33, fz);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.75, 12), mat("#c8c1b4")), group).position.set(fx, 0.5, fz);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.12, 0.1, 16), mat("#c8c1b4")), group).position.set(fx, 0.88, fz);
    }

    // Bancos
    for (const [i, j] of BENCHES) {
      if (!inChunk(i, j)) continue;
      add(new THREE.Mesh(benchSeat, mat("#6b4a2e")), group).position.set(i + 0.5, 0.4, j + 0.84);
      add(new THREE.Mesh(benchBack, mat("#6b4a2e")), group).position.set(i + 0.5, 0.6, j + 1.0);
      for (const ox of [-0.55, 0.55]) add(new THREE.Mesh(benchLeg, mat("#3a3a3a")), group, false).position.set(i + 0.5 + ox, 0.2, j + 0.84);
    }

    // Paradas de autobús: marquesina con cristal trasero, techo y banco
    STOPS.forEach((s, si) => {
      if (!inChunk(s.x, s.y)) return;
      const g = new THREE.Group();
      const glass = new THREE.MeshStandardMaterial({ color: "#a9c9d6", transparent: true, opacity: 0.45 });
      disposables.push(glass);
      add(new THREE.Mesh(stopRoof, mat("#4a4f56")), g).position.set(0, 2.2, 0);
      add(new THREE.Mesh(stopGlass, glass), g, false).position.set(0, 1.15, -0.3);
      for (const px of [-0.92, 0.92]) add(new THREE.Mesh(stopPost, mat("#4a4f56")), g).position.set(px, 1.1, -0.3);
      add(new THREE.Mesh(stopBench, mat("#6a6f76")), g).position.set(0, 0.42, -0.15);
      // poste con el cartel de la línea (número, color y EMT), mirando a la calzada y a la acera
      const bs = BUS_STOPS[si];
      add(new THREE.Mesh(stopPost, mat("#4a4f56")), g).position.set(1.15, 1.1, 0.25);
      const sign = add(new THREE.Mesh(stopPanelGeo, new THREE.MeshStandardMaterial({ map: lineSignTex(bs.line, bs.lineColor), side: THREE.DoubleSide, roughness: 0.6 })), g, false);
      sign.position.set(1.15, 2.0, 0.25);
      // centrada en las dos casillas de acera, de espaldas a los edificios
      if (s.axis === "h") { g.position.set(s.x + 1, 0, s.y + 0.5); g.rotation.y = s.dir < 0 ? 0 : Math.PI; }
      else { g.position.set(s.x + 0.5, 0, s.y + 1); g.rotation.y = s.dir < 0 ? -Math.PI / 2 : Math.PI / 2; }
      group.add(g);
    });

    // Mobiliario
    for (const p of PROPS) {
      if (!inChunk(p.x, p.y)) continue;
      const cx = p.x + p.w / 2, cz = p.y + p.h / 2;
      if (p.type === "orxata") {
        // carro de la orxatera: caja blanca con franjas azules, ruedas y sombrilla de rayas
        add(new THREE.Mesh(new THREE.BoxGeometry(p.w - 0.3, 0.75, p.h - 0.35), mat("#f4f1ea")), group).position.set(cx, 0.55, cz);
        for (let k = 0; k < 4; k++) add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.02), mat("#2f7fc1")), group, false).position.set(cx - 0.6 + k * 0.4, 0.55, cz + (p.h - 0.35) / 2 + 0.01);
        add(new THREE.Mesh(new THREE.BoxGeometry(p.w - 0.2, 0.05, p.h - 0.25), mat("#c9c3b5")), group).position.set(cx, 0.95, cz);
        for (const wx of [-0.55, 0.55]) { const w = add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 14), mat("#333")), group, false); w.rotation.x = Math.PI / 2; w.position.set(cx + wx, 0.17, cz + (p.h - 0.35) / 2 + 0.04); }
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 6), mat("#ddd")), group).position.set(cx - 0.3, 1.3, cz);
        const umb = add(new THREE.Mesh(umbrellaGeo, new THREE.MeshStandardMaterial({ map: stripesTex(), roughness: 0.8 })), group);
        umb.position.set(cx - 0.3, 2.1, cz);
        // vasos de orxata encima
        for (let k = 0; k < 3; k++) add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 8), mat("#f2e6c8")), group, false).position.set(cx + 0.2 + k * 0.14, 1.03, cz);
      } else if (p.type === "kiosk") {
        add(new THREE.Mesh(new THREE.BoxGeometry(p.w - 0.1, 1.3, p.h - 0.1), mat("#2f6b4a")), group).position.set(cx, 0.65, cz);
        add(new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.3, 0.1, p.h + 0.4), mat("#244f37")), group).position.set(cx, 1.36, cz);
        add(new THREE.Mesh(new THREE.BoxGeometry(p.w - 0.3, 0.35, 0.08), mat("#e9e2cf")), group).position.set(cx, 0.6, cz + p.h / 2);
      } else if (p.type === "table") {
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 20), mat("#e6e2d8")), group).position.set(cx, 0.72, cz);
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.7, 8), mat("#8c8c8c")), group).position.set(cx, 0.35, cz);
        // sillas de terraza de aluminio: asiento, cuatro patas y respaldo por fuera
        for (const [ox, oz] of [[-0.45, 0], [0.45, 0], [0, 0.45]]) {
          const ch = new THREE.Group();
          add(new THREE.Mesh(chairSeat, mat("#9a9a9a", { roughness: 0.4, metalness: 0.6 })), ch).position.y = 0.44;
          add(new THREE.Mesh(chairBack, mat("#9a9a9a", { roughness: 0.4, metalness: 0.6 })), ch).position.set(0, 0.66, 0.15);
          for (const [lx, lz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) add(new THREE.Mesh(chairLeg, mat("#7a7a7a", { metalness: 0.6, roughness: 0.4 })), ch, false).position.set(lx, 0.21, lz);
          ch.position.set(cx + ox, 0, cz + oz);
          ch.rotation.y = Math.atan2(ox, oz);   // el respaldo mira hacia fuera de la mesa
          group.add(ch);
        }
        if (p.umbrella) {   // sombrilla de terraza
          add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.1, 6), mat("#d8d8d8")), group).position.set(cx, 1.05, cz);
          add(new THREE.Mesh(umbrellaGeo, mat(hash(p.x, p.y) < 0.5 ? "#2f7d4f" : "#b5452f", { flatShading: true })), group).position.set(cx, 2.05, cz);
        }
      } else if (p.type === "bin") {
        const small = p.solid === false;
        add(new THREE.Mesh(small ? binSmall : binBig, mat("#4a5a3a")), group, !small)
          .position.set(cx, small ? 0.25 : 0.37, small ? p.y + 0.25 : cz);
      } else if (p.type === "dumpster") {
        add(new THREE.Mesh(new THREE.BoxGeometry(p.w - 0.15, 0.95, p.h - 0.15), mat("#5c6b4a")), group).position.set(cx, 0.48, cz);
        add(new THREE.Mesh(new THREE.BoxGeometry(p.w - 0.1, 0.06, p.h - 0.05), mat("#4a573b")), group).position.set(cx, 0.98, cz);
        add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.18), mat("#dddddd")), group).position.set(p.x - 0.1, 0.09, cz);   // bolsa
      } else if (p.type === "wreck") {   // coche quemado
        const body = add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 0.72), mat("#3a2f28")), group);
        body.position.set(cx, 0.24, cz); body.rotation.set(0.05, 0.15, -0.04);
        const cab = add(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.28, 0.64), mat("#1d1a18")), group);
        cab.position.set(cx - 0.05, 0.55, cz); cab.rotation.y = 0.15;
        add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.5), mat("#6a3a22")), group, false).position.set(cx + 0.45, 0.44, cz);
      }
    }
    // Ambientación de los sitios de trapicheo (data/scenes.js)
    for (const p of SCENE_PROPS) {
      if (!inChunk(p.x, p.y)) continue;
      const g = new THREE.Group();
      g.position.set(p.x + 0.5, 0, p.y + 0.5); g.rotation.y = -(p.rot || 0) * Math.PI / 2;
      const box = (w, h, d, color, x, y, z, extra) => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, extra)), g); m.position.set(x, y, z); return m; };
      if (p.type === "sofa") {
        box(0.9, 0.28, 0.5, "#6a4a3a", 0, 0.2, 0.03); box(0.9, 0.42, 0.14, "#4e3628", 0, 0.42, -0.2);
        box(0.12, 0.34, 0.5, "#4e3628", -0.45, 0.3, 0.03); box(0.12, 0.34, 0.5, "#4e3628", 0.45, 0.3, 0.03);
      } else if (p.type === "barrel") {
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.85, 14), mat("#4a4f56")), g).position.set(0, 0.42, 0);
        add(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 8), mat("#ff8a2a", { emissive: "#ff6a00", emissiveIntensity: 0.9 })), g, false).position.set(0, 1.0, 0);
      } else if (p.type === "mattress") {
        const m = box(0.9, 0.14, 0.5, "#d8d0b8", 0, 0.07, 0); m.rotation.z = 0.04;
      } else if (p.type === "cart") {
        box(0.42, 0.32, 0.6, "#a8b0b8", 0, 0.5, 0); box(0.08, 0.34, 0.6, "#8a9096", 0, 0.17, 0);
        box(0.46, 0.05, 0.05, "#c43b3b", 0, 0.7, 0.32); box(0.2, 0.15, 0.2, "#6fb4ff", 0.05, 0.66, -0.05);
      } else if (p.type === "crates") {
        box(0.45, 0.32, 0.4, "#b08a5a", -0.12, 0.16, -0.08); box(0.45, 0.32, 0.4, "#a07a4a", 0.12, 0.16, 0.18);
        box(0.45, 0.32, 0.4, "#c09a6a", -0.05, 0.48, 0.02);
      } else if (p.type === "blanket") {
        box(0.9, 0.02, 0.62, "#3a5a8a", 0, 0.01, 0);
        ["#d9a05a", "#d6a8ff", "#6fb4ff", "#ffd34d", "#e6e6e6", "#d9a05a"].forEach((c, k) => box(0.16, 0.08, 0.12, c, -0.25 + (k % 3) * 0.25, 0.05, -0.12 + Math.floor(k / 3) * 0.25));
      } else if (p.type === "hat") {
        // sombrero boca arriba con unas monedas (marrón y sin brillo: en negro con dorado parecía una cara)
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16), mat("#7a5634")), g).position.set(0, 0.01, 0);
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.1, 16), mat("#5e4026")), g).position.set(0, 0.06, 0);
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.005, 14), mat("#3a2818")), g, false).position.set(0, 0.112, 0);
        [[-0.05, 0.03], [0.04, -0.04], [0.06, 0.05]].forEach(([x, z]) =>
          add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 8), mat("#c9a645")), g, false).position.set(x, 0.118, z));
      } else if (p.type === "scrap") {
        ["#7a6a5a", "#5a5a5a", "#9a7a5a", "#6a5040", "#8a8a8a"].forEach((c, k) => {
          const m = box(0.5 - k * 0.05, 0.12, 0.18, c, (k % 2 - 0.5) * 0.2, 0.06 + k * 0.08, (k % 3 - 1) * 0.12);
          m.rotation.y = k * 0.9; m.rotation.z = (k % 2 ? 0.2 : -0.15);
        });
        box(0.5, 0.45, 0.45, "#d8d8d0", 0.25, 0.22, 0.2);   // lavadora destripada
      } else if (p.type === "valenbisi") {   // estación de Valenbisi (sim/transporte.js): tótem rojo y bicis ancladas
        box(0.22, 1.35, 0.14, "#d8262f", 0.42, 0.68, 0); box(0.18, 0.22, 0.02, "#1d2430", 0.42, 1.05, 0.08, { emissive: "#2a4a6a", emissiveIntensity: 0.4 });
        box(0.05, 0.4, 0.8, "#7a7e82", 0.2, 0.2, 0, { metalness: 0.6, roughness: 0.4 });   // la barra de los anclajes
        for (const z of [-0.28, 0, 0.28]) { const b = makeBike("#d8262f", true); b.scale.setScalar(0.75); b.position.set(-0.12, 0, z); g.add(b); }
      } else if (p.type === "taller") {     // neumáticos apilados y el carro de herramientas
        for (let k = 0; k < 3; k++) { const t = add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.08, 8, 16), mat("#1d1d1d", { roughness: 0.95 })), g); t.rotation.x = Math.PI / 2; t.position.set(-0.25, 0.08 + k * 0.15, 0); }
        box(0.32, 0.62, 0.26, "#c43b3b", 0.25, 0.31, 0); box(0.34, 0.03, 0.28, "#9a9a9a", 0.25, 0.63, 0);
        box(0.16, 0.2, 0.08, "#e0a020", 0.25, 0.1, 0.18);   // bidón de aceite
      } else if (p.type === "surtidor") {   // surtidor de gasolina con su manguera
        box(0.5, 1.15, 0.32, "#f2f2f2", 0, 0.58, 0); box(0.52, 0.16, 0.34, "#c43b3b", 0, 1.22, 0);
        box(0.3, 0.2, 0.02, "#10161c", 0, 0.9, 0.17, { emissive: "#3a8a5a", emissiveIntensity: 0.35 });
        box(0.06, 0.32, 0.06, "#1d1d1d", 0.2, 0.55, 0.19); box(0.3, 0.05, 0.3, "#5a5f58", 0, 0.025, 0);
        box(0.08, 2.4, 0.08, "#5a5f58", -0.4, 1.2, -0.3); box(0.55, 0.4, 0.08, "#e0a020", -0.4, 2.45, -0.3, { emissive: "#a06a10", emissiveIntensity: 0.3 });
      } else if (p.type === "taxi") {       // poste con el cartel verde de TAXI
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.2, 8), mat("#5a5f58")), g).position.set(0, 1.1, 0);
        add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.05), taxiSignMat), g, false).position.set(0, 2.15, 0);
      } else if (p.type === "deposito") {   // valla, cartel azul y un coche olvidado
        for (const x of [-0.45, 0.45]) box(0.05, 1.1, 0.05, "#9aa0a6", x, 0.55, -0.35);
        box(0.95, 0.85, 0.02, "#a0a6ac", 0, 0.55, -0.35, { transparent: true, opacity: 0.55 });
        box(0.6, 0.35, 0.04, "#2a5bd7", 0, 1.3, -0.33); box(0.5, 0.05, 0.045, "#f2f2f2", 0, 1.3, -0.31);
        const car = box(0.8, 0.3, 0.42, "#7a6a55", 0.05, 0.2, 0.15); car.rotation.y = 0.2;
        box(0.4, 0.2, 0.38, "#5a4a3a", 0, 0.45, 0.16).rotation.y = 0.2;
      } else if (p.type === "scooter") {
        box(0.2, 0.3, 0.75, "#c43b3b", 0, 0.32, 0); box(0.18, 0.12, 0.32, "#2a2a2a", 0, 0.52, 0.12);
        box(0.06, 0.5, 0.06, "#555", 0, 0.55, -0.33); box(0.45, 0.04, 0.04, "#9a9a9a", 0, 0.8, -0.33);
        for (const z of [-0.33, 0.33]) { const w = add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12), mat("#1d1d1d")), g); w.position.set(0, 0.15, z); w.rotation.z = Math.PI / 2; }
      }
      group.add(g);
    }
    // Las geometrías creadas aquí dentro (mobiliario y fuentes) se liberan con el trozo
    const known = new Set(disposables);
    group.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !sharedGeos.has(o.geometry) && !known.has(o.geometry)) { known.add(o.geometry); disposables.push(o.geometry); } });
  }
  const chairSeat = new THREE.BoxGeometry(0.3, 0.03, 0.3), chairBack = new THREE.BoxGeometry(0.3, 0.42, 0.03);
  const chairLeg = new THREE.CylinderGeometry(0.012, 0.012, 0.43, 5);
  const bollardGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.3, 8);
  const benchSeat = new THREE.BoxGeometry(1.35, 0.06, 0.34);
  const benchBack = new THREE.BoxGeometry(1.35, 0.3, 0.05);
  const benchLeg = new THREE.BoxGeometry(0.06, 0.4, 0.3);
  const binBig = new THREE.CylinderGeometry(0.26, 0.22, 0.75, 14);
  const binSmall = new THREE.CylinderGeometry(0.15, 0.13, 0.5, 10);
  const umbrellaGeo = new THREE.ConeGeometry(0.95, 0.35, 8);
  const stopRoof = new THREE.BoxGeometry(2.0, 0.06, 0.8), stopGlass = new THREE.BoxGeometry(1.85, 1.6, 0.03);
  const stopPost = new THREE.BoxGeometry(0.06, 2.2, 0.06), stopBench = new THREE.BoxGeometry(1.2, 0.06, 0.3);
  const stopSign = new THREE.BoxGeometry(0.06, 0.35, 0.35);
  const stopPanelGeo = new THREE.PlaneGeometry(0.42, 0.56);
  // Semáforos: geometrías y un material por fase, eje y color que se enciende o apaga cada fotograma
  const sigPostGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.5, 8), sigBoxGeo = new THREE.BoxGeometry(0.7, 0.18, 0.26);
  const sigLampGeo = new THREE.SphereGeometry(0.075, 10, 6);
  const SIG_ON = { red: "#ff3b30", amber: "#ffb020", green: "#35e07a" }, SIG_OFF = { red: "#3a1412", amber: "#3a2a0e", green: "#0f3320" };
  const sigMats = {};
  const sigMat = (phase, axis, col) => sigMats[`${phase}${axis}${col}`] || (sigMats[`${phase}${axis}${col}`] = new THREE.MeshBasicMaterial({ color: SIG_OFF[col] }));
  function updateSignals(time) {
    for (const phase of [0, 1]) for (const axis of ["h", "v"]) {
      const on = lightAt(time, { phase }, axis);
      for (const col of ["red", "amber", "green"]) {
        const m = sigMats[`${phase}${axis}${col}`];
        if (m) m.color.set(col === on ? SIG_ON[col] : SIG_OFF[col]);
      }
    }
  }
  // Cartel de la línea de autobús (data/bus.js): círculo con el número, «EMT» y «BUS»
  const lineSignTexs = {};
  function lineSignTex(n, color) {
    if (lineSignTexs[n]) return lineSignTexs[n];
    const c = document.createElement("canvas"); c.width = 96; c.height = 128;
    const q = c.getContext("2d");
    q.fillStyle = "#f4f4f0"; q.fillRect(0, 0, 96, 128);
    q.fillStyle = "#1d2a44"; q.fillRect(0, 0, 96, 26);
    q.fillStyle = "#fff"; q.font = "bold 18px sans-serif"; q.textAlign = "center"; q.textBaseline = "middle";
    q.fillText("EMT", 48, 14);
    q.fillStyle = color; q.beginPath(); q.arc(48, 70, 30, 0, Math.PI * 2); q.fill();
    q.fillStyle = "#fff"; q.font = "bold 40px sans-serif"; q.fillText(String(n), 48, 72);
    q.fillStyle = "#1d2a44"; q.font = "bold 14px sans-serif"; q.fillText("BUS", 48, 115);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return (lineSignTexs[n] = t);
  }
  /* ---------- Decorado de cada barrio (data/barrios.js) ---------- */
  // Todo en coordenadas locales: +z mira a la calle (desde la pared) o a la calzada (desde el bordillo)
  const potGeo = new THREE.CylinderGeometry(0.1, 0.075, 0.18, 10), plantGeo = new THREE.IcosahedronGeometry(0.14, 1);
  const flowerGeo = new THREE.SphereGeometry(0.035, 6, 4);
  const planterGeo = new THREE.BoxGeometry(0.85, 0.36, 0.38), shrubGeo = new THREE.IcosahedronGeometry(0.3, 1);
  const wheelGeo = new THREE.TorusGeometry(0.16, 0.018, 6, 16), bikeBarGeo = new THREE.BoxGeometry(0.025, 0.025, 0.42);
  const rackGeo = new THREE.BoxGeometry(1.1, 0.04, 0.04), rackLegGeo = new THREE.BoxGeometry(0.04, 0.5, 0.04);
  const cubGeo = new THREE.BoxGeometry(0.52, 0.72, 0.5), cubLidGeo = new THREE.BoxGeometry(0.56, 0.05, 0.54);
  const iglooGeo = new THREE.CylinderGeometry(0.24, 0.29, 0.8, 12);
  const chairSeatGeo = new THREE.BoxGeometry(0.34, 0.04, 0.32), chairBackGeo = new THREE.BoxGeometry(0.34, 0.36, 0.035);
  const palletGeo = new THREE.BoxGeometry(0.62, 0.12, 0.5), drumGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.44, 12);
  const drumRingGeo = new THREE.CylinderGeometry(0.155, 0.155, 0.025, 12);
  const fencePostGeo = new THREE.BoxGeometry(0.04, 1.0, 0.04), fenceFootGeo = new THREE.BoxGeometry(0.22, 0.09, 0.14);
  const fencePanelGeo = new THREE.PlaneGeometry(1.0, 0.9);
  const columnGeo = new THREE.CylinderGeometry(0.25, 0.27, 2.1, 14), posterGeo = new THREE.CylinderGeometry(0.275, 0.275, 1.05, 16, 1, true);
  const capGeo = new THREE.SphereGeometry(0.29, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), bulbGeo = new THREE.SphereGeometry(0.045, 6, 4);
  const scooterBody = new THREE.BoxGeometry(0.2, 0.3, 0.75), scooterSeat = new THREE.BoxGeometry(0.18, 0.12, 0.32);
  const scooterBar = new THREE.BoxGeometry(0.45, 0.04, 0.04), scooterStem = new THREE.BoxGeometry(0.06, 0.5, 0.06);
  const scooterWheel = new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12);
  const bulbHaloGeo = new THREE.PlaneGeometry(0.42, 0.42);
  const DECOR_GEOS = [potGeo, plantGeo, flowerGeo, planterGeo, shrubGeo, wheelGeo, bikeBarGeo, rackGeo, rackLegGeo, cubGeo, cubLidGeo,
    iglooGeo, chairSeatGeo, chairBackGeo, palletGeo, drumGeo, drumRingGeo, fencePostGeo, fenceFootGeo, fencePanelGeo, columnGeo,
    posterGeo, capGeo, bulbGeo, scooterBody, scooterSeat, scooterBar, scooterStem, scooterWheel, bulbHaloGeo];
  // carteles de la columna del Teatre
  const posterMat = (() => {
    const c = document.createElement("canvas"); c.width = 256; c.height = 96;
    const g = c.getContext("2d");
    g.fillStyle = "#e9e2cf"; g.fillRect(0, 0, 256, 96);
    const P = [["#c43b3b", "TEATRE"], ["#2a4f8a", "CONCERT"], ["#e0a030", "CIRC"], ["#3a7a5a", "JAZZ"], ["#7a3b6b", "FLAMENC"], ["#1d1d1d", "RAP"]];
    P.forEach(([col, t], k) => {
      const x = k * 43, y = (k % 2) * 6;
      g.fillStyle = col; g.fillRect(x + 2, y + 4, 40, 84);
      g.fillStyle = "rgba(255,255,255,.85)"; g.font = "bold 9px system-ui, sans-serif"; g.textAlign = "center";
      g.save(); g.translate(x + 22, y + 46); g.rotate(-Math.PI / 2); g.fillText(t, 0, 3); g.restore();
      g.fillStyle = "rgba(255,255,255,.3)"; g.fillRect(x + 8, y + 10, 28, 10);
    });
    return new THREE.MeshStandardMaterial({ map: canvasTexture(c, renderer), roughness: 0.9 });
  })();
  const fenceMat = new THREE.MeshStandardMaterial({ color: "#a0a6ac", map: railMat.map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.5 });
  const bulbGlow = glowMat(0xffd890);
  const BULBS = ["#fff2c0", "#ff5a5a", "#ffd34d", "#5ad48a", "#5a9aff", "#ff8ad0"];
  const CUBOS = ["#e0c030", "#2f6db5", "#3f8a3a", "#5a5f58", "#8a5a30"];   // envases, papel, vidrio, resto, orgánico
  const FLORES = ["#e0303a", "#ff6aa0", "#f2f2f2", "#ffb030", "#b05ad0"];

  function buildDecor(group, inChunk) {
    for (const d of DECOR) {
      if (d.type === "arbol" || !inChunk(Math.floor(d.x), Math.floor(d.y))) continue;
      const g = new THREE.Group();
      g.position.set(d.x, 0, d.y); g.rotation.y = d.rot || 0;
      const put = (geo, color, x, y, z, extra, shadows = true) => { const m = add(new THREE.Mesh(geo, color.isMaterial ? color : mat(color, extra)), g, shadows); m.position.set(x, y, z); return m; };
      const r = hash(Math.floor(d.x * 10), Math.floor(d.y * 10));
      if (d.type === "maceta") {
        for (let k = 0; k < d.n; k++) {
          const x = (k - (d.n - 1) / 2) * 0.26, s = 0.85 + hash(k, r * 100) * 0.4;
          put(potGeo, k % 2 ? "#a8543a" : "#b86a44", x, 0.09 * s, 0).scale.setScalar(s);
          const p = put(plantGeo, hash(k, 7) < 0.5 ? "#3f6a2e" : "#4f7a34", x, 0.24 * s, 0, { flatShading: true });
          p.scale.set(s, s * 0.9, s);
          for (let f = 0; f < 3; f++) put(flowerGeo, FLORES[Math.floor(hash(k + f, r * 50) * FLORES.length)], x + (hash(f, k) - 0.5) * 0.2, 0.3 * s, (hash(k, f) - 0.5) * 0.2, {}, false);
        }
      } else if (d.type === "jardinera") {
        put(planterGeo, "#b0aca2", 0, 0.18, 0);
        const sh = put(shrubGeo, d.verde ? "#4a7a3a" : "#5a8040", 0, 0.42, 0, { flatShading: true }); sh.scale.set(1.3, 0.7, 0.55);
        if (!d.verde) for (let f = 0; f < 4; f++) put(flowerGeo, FLORES[(f + Math.floor(r * 5)) % FLORES.length], -0.3 + f * 0.2, 0.55, (hash(f, r) - 0.5) * 0.2, {}, false);
      } else if (d.type === "bicis") {
        // aparcabicis: barra y bicis de cara a la calzada
        put(rackGeo, "#7a7e82", 0, 0.5, -0.05, { metalness: 0.6, roughness: 0.4 });
        for (const x of [-0.52, 0.52]) put(rackLegGeo, "#7a7e82", x, 0.25, -0.05, { metalness: 0.6, roughness: 0.4 });
        for (let k = 0; k < d.n; k++) {
          const x = -0.42 + k * (0.84 / Math.max(1, d.n - 1)), col = ["#c43b3b", "#2a4f8a", "#e9e9e9", "#3a6a3a", "#1d1d1d"][Math.floor(hash(k, r * 70) * 5)];
          for (const z of [-0.22, 0.22]) put(wheelGeo, "#1d1d1d", x, 0.17, z, {}, false).rotation.y = Math.PI / 2;
          put(bikeBarGeo, col, x, 0.32, 0, {}, false);
          put(bikeBarGeo, col, x, 0.25, -0.1, {}, false).rotation.x = 0.9;
          put(bikeBarGeo, "#3a3a3a", x, 0.45, 0.2, {}, false).scale.set(1, 1, 0.3);
        }
      } else if (d.type === "contenedores") {
        // contenedores de reciclaje en fila, de espaldas a la calzada
        for (let k = 0; k < d.n; k++) {
          const x = (k - (d.n - 1) / 2) * 0.58, col = CUBOS[(k + Math.floor(r * 3)) % CUBOS.length];
          if (col === "#3f8a3a") { put(iglooGeo, col, x, 0.4, 0); continue; }   // el iglú del vidrio
          put(cubGeo, col, x, 0.36, 0);
          put(cubLidGeo, shade(col, -0.25), x, 0.74, 0);
        }
      } else if (d.type === "moto") {
        g.rotation.y += Math.PI / 2 + (r - 0.5) * 0.3;                   // de lado contra la pared
        put(scooterBody, d.color, 0, 0.32, 0); put(scooterSeat, "#2a2a2a", 0, 0.52, 0.12);
        put(scooterStem, "#555555", 0, 0.55, -0.33); put(scooterBar, "#9a9a9a", 0, 0.8, -0.33);
        for (const z of [-0.33, 0.33]) put(scooterWheel, "#1d1d1d", 0, 0.15, z).rotation.z = Math.PI / 2;
      } else if (d.type === "silla") {
        // silla de enea o de plástico, de cara a la calle: los vecinos "a la fresca"
        put(chairSeatGeo, d.color, 0, 0.42, 0);
        put(chairBackGeo, d.color, 0, 0.62, -0.15);
        for (const [x, z] of [[-0.15, -0.14], [0.15, -0.14], [-0.15, 0.14], [0.15, 0.14]]) put(chairLeg, shade(d.color, -0.3), x, 0.21, z, {}, false);
      } else if (d.type === "pales") {
        for (let k = 0; k < d.n + 1; k++) { const m = put(palletGeo, k % 2 ? "#b8935a" : "#a8834a", 0, 0.06 + k * 0.13, 0); m.rotation.y = (hash(k, r * 30) - 0.5) * 0.25; }
      } else if (d.type === "bidones") {
        for (let k = 0; k < d.n; k++) {
          const x = (k - (d.n - 1) / 2) * 0.32, col = ["#2a5a9a", "#b03a2a", "#5a5f58", "#2f6a3a"][Math.floor(hash(k, r * 40) * 4)];
          put(drumGeo, col, x, 0.22, 0, { roughness: 0.5, metalness: 0.4 });
          for (const y of [0.12, 0.32]) put(drumRingGeo, shade(col, -0.3), x, y, 0, {}, false);
        }
      } else if (d.type === "valla") {
        // valla de obra metálica sobre sus pies de hormigón, a lo largo del bordillo (no cruzando la acera)
        for (const x of [-0.5, 0.5]) { put(fencePostGeo, "#9aa0a6", x, 0.55, 0); put(fenceFootGeo, "#b8b4aa", x, 0.045, 0); }
        put(fencePanelGeo, fenceMat, 0, 0.55, 0, {}, false);
      } else if (d.type === "columna") {
        put(columnGeo, "#2f4f3a", 0, 1.05, 0);
        put(posterGeo, posterMat, 0, 1.2, 0, {}, false).rotation.y = r * 6;
        put(capGeo, "#2a4434", 0, 2.1, 0);
      }
      if (d.type === "guirnalda") {
        // cable colgando entre fachadas con bombillas de colores (de noche brillan)
        g.rotation.y = 0; g.position.set(0, 0, 0);
        const pts = [], N = 12, sag = 0.35;
        for (let k = 0; k <= N; k++) {
          const t = k / N;
          pts.push(new THREE.Vector3(d.x + (d.x2 - d.x) * t, 3.1 - sag * 4 * t * (1 - t), d.y + (d.y2 - d.y) * t));
        }
        const lg = new THREE.BufferGeometry().setFromPoints(pts);
        const line = new THREE.Line(lg, cableMat);
        g.add(line); group.userData.lines = (group.userData.lines || []).concat(lg);
        for (let k = 1; k < N; k++) {
          const p = pts[k], col = BULBS[(k + Math.floor(r * 6)) % BULBS.length];
          put(bulbGeo, mat(col, { emissive: col, emissiveIntensity: 0.6 }), p.x, p.y - 0.06, p.z, {}, false);
          const h = new THREE.Mesh(bulbHaloGeo, bulbGlow); h.position.set(p.x, p.y - 0.06, p.z); h.rotation.x = -TILT; h.renderOrder = 2; g.add(h);
        }
      }
      group.add(g);
    }
  }
  const cableMat = new THREE.LineBasicMaterial({ color: "#2a2a2a" });

  const sharedGeos = new Set([benchSeat, benchBack, benchLeg, binBig, binSmall, signGeo, trunkGeo, canopyGeo, orangeGeo,
    tankGeo, acGeo, antennaGeo, chimneyGeo, skyGeo, poleGeo, armGeo, headGeo, lanternGeo, poleBaseGeo, awningGeo, umbrellaGeo,
    isabHeadGeo, isabGlassGeo, ledHeadGeo, ledGlassGeo, cobraHeadGeo, cobraGlassGeo, frondGeo, ...DECOR_GEOS,
    stopRoof, stopGlass, stopPost, stopBench, stopSign, stopPanelGeo, sigPostGeo, sigBoxGeo, sigLampGeo, bollardGeo, chairSeat, chairBack, chairLeg, boxGeo, railGeo]);

  function disposeChunk(c) {
    const x = c.extra;
    if (!x) return;
    pending.delete(x);
    scene.remove(x.group);
    for (const d of x.disposables) d.dispose();
    for (const bd of x.blds) if (bd.fadeMats) bd.fadeMats.forEach(m => m.dispose());
    for (const g of x.group.userData.lines || []) g.dispose();
    release(x.keys);
  }

  const chunks = createChunkCache({ scale: 2, flat: false, max: 20, onCreate: buildChunk, onDispose: disposeChunk });

  /* ---------- Interiores ---------- */
  const interiors = new Map();   // area → { group, disposables, light }
  function interiorFor(I) {
    let r = interiors.get(I.id);
    if (!r) {
      r = buildInterior3D(THREE, I, { mat, canvasTexture: c => canvasTexture(c, renderer) });
      scene.add(r.group);
      interiors.set(I.id, r);
      // se guardan los 3 últimos; el resto se libera
      if (interiors.size > 3) {
        const [oldId, old] = interiors.entries().next().value;
        scene.remove(old.group);
        for (const d of old.disposables) d.dispose();
        interiors.delete(oldId);
      }
    }
    return r;
  }

  // Dentro de un local, las luces de las farolas (que en la calle no se usan de día y aquí
  // sobran) se cuelgan de sus lámparas; el sol entra más flojo, como por la puerta y ventanas.
  function lightRoom(room) {
    sun.intensity *= 0.55;
    LAMP_LIGHTS.forEach((L, i) => {
      const l = room.lamps && room.lamps[i];
      if (!l) { L.intensity = 0; return; }
      L.color.set(l.color);
      L.position.set(l.x, l.y, l.z);
      L.distance = l.range;
      L.intensity = l.power;
    });
  }

  /* ---------- Personajes ---------- */
  // Cuerpo articulado: piernas y brazos cuelgan de un pivote (cadera y hombro) y la
  // cabeza va en su propio grupo, para poder animarlos. El frente es +z.
  // Las partes rígidas se funden (bake) en una malla con color por vértice; la cara
  // es una textura aparte para poder cambiar la expresión (parpadeo, enfado...).
  const torsoGeo = new THREE.CylinderGeometry(0.15, 0.12, 0.3, 12); torsoGeo.scale(1, 1, 0.72);
  const bellyGeo = new THREE.SphereGeometry(0.13, 10, 8); bellyGeo.scale(1, 0.9, 0.85);
  const hipsGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12); hipsGeo.scale(1, 1, 0.75);
  const skirtGeo = new THREE.CylinderGeometry(0.12, 0.17, 0.22, 12); skirtGeo.scale(1, 1, 0.8);
  const beltGeo = new THREE.CylinderGeometry(0.123, 0.123, 0.025, 12); beltGeo.scale(1, 1, 0.75);
  const jacketGeo = new THREE.CylinderGeometry(0.158, 0.13, 0.31, 14, 1, true, Math.PI * 0.14, Math.PI * 1.72); jacketGeo.scale(1, 1, 0.75);
  const hoodGeo = new THREE.TorusGeometry(0.09, 0.035, 6, 12, Math.PI * 1.3); hoodGeo.rotateZ(-Math.PI * 0.15); hoodGeo.rotateX(Math.PI / 2 - 0.4);
  const apronGeo = new THREE.BoxGeometry(0.2, 0.32, 0.01);
  const vestGeo = new THREE.CylinderGeometry(0.155, 0.128, 0.26, 12); vestGeo.scale(1, 1, 0.74);
  const shoulderGeo = new THREE.SphereGeometry(0.047, 8, 6);
  const legGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.3, 8); legGeo.translate(0, -0.15, 0);
  const RIDE_SHIN = 0.27;   // espinilla de quien va en bici o en moto (rideLegs)
  const shoeGeo = new THREE.BoxGeometry(0.08, 0.05, 0.14); shoeGeo.translate(0, -0.315, 0.025);
  const armGeo2 = new THREE.CylinderGeometry(0.042, 0.035, 0.27, 8); armGeo2.translate(0, -0.135, 0);
  const handGeo = new THREE.SphereGeometry(0.038, 8, 6); handGeo.translate(0, -0.29, 0);
  const chainGeo = new THREE.TorusGeometry(0.082, 0.011, 6, 18);           // joyas del jugador
  const watchGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.03, 10); watchGeo.translate(0, -0.25, 0);
  const medalGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.008, 12); medalGeo.rotateX(Math.PI / 2);
  const neckGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.06, 8);
  const headGeoP = new THREE.SphereGeometry(0.13, 18, 14);
  const earGeo = new THREE.SphereGeometry(0.03, 6, 5); earGeo.scale(0.5, 1, 0.8);
  const noseGeo = new THREE.BoxGeometry(0.035, 0.045, 0.045);
  // pelos: casquete con la frente despejada, melena, moño, rizos, rapado y gorra
  const capHair = new THREE.SphereGeometry(0.138, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const buzzHair = new THREE.SphereGeometry(0.133, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.36);
  const longBack = new THREE.CylinderGeometry(0.132, 0.15, 0.26, 12, 1, true, Math.PI * 0.42, Math.PI * 1.16);
  const bunGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const curlGeo = new THREE.IcosahedronGeometry(0.05, 0);
  const capCrown = new THREE.SphereGeometry(0.142, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.4);
  const capVisor = new THREE.CylinderGeometry(0.1, 0.1, 0.015, 12, 1, false, -Math.PI / 2, Math.PI); capVisor.scale(1, 1, 0.9);
  const beardGeo = new THREE.SphereGeometry(0.105, 10, 6, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.55, Math.PI * 0.3);
  const mustacheGeo = new THREE.BoxGeometry(0.07, 0.016, 0.02);
  const ringGeo = new THREE.RingGeometry(0.3, 0.38, 28);
  const dogBody = new THREE.CapsuleGeometry(0.08, 0.24, 4, 8); dogBody.rotateX(Math.PI / 2);
  const dogHead = new THREE.SphereGeometry(0.075, 10, 8), dogLeg = new THREE.CylinderGeometry(0.022, 0.022, 0.14, 6);
  const dogEar = new THREE.ConeGeometry(0.03, 0.06, 4);
  const cartGeo = new THREE.BoxGeometry(0.3, 0.32, 0.3), cartWheel = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10);

  /* Caras: textura que envuelve la cabeza (la cara está centrada en u = 0.25, que en una
     SphereGeometry es la dirección +z). Una por piel, ojos y expresión, compartidas. */
  const FACE_W = 128, FACE_H = 64, FX = 32, EYE_Y = 29;
  const faceMats = new Map();
  function faceMat(skin, eye, expr) {
    const key = skin + eye + expr;
    let m = faceMats.get(key);
    if (m) return m;
    const c = document.createElement("canvas"); c.width = FACE_W; c.height = FACE_H;
    const g = c.getContext("2d");
    g.fillStyle = skin; g.fillRect(0, 0, FACE_W, FACE_H);
    g.fillStyle = "rgba(220,90,80,.18)";                                   // colorete
    for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(FX + sx * 10, EYE_Y + 8, 3.5, 2.2, 0, 0, Math.PI * 2); g.fill(); }
    const brow = shade(eye === "#2a6fa0" || eye === "#4a8a5a" ? "#5a4030" : "#2a1d15", 0);
    g.strokeStyle = brow; g.lineWidth = 1.6; g.lineCap = "round";
    const eyes = (h, pupil = true) => {
      for (const sx of [-1, 1]) {
        const x = FX + sx * 6.5;
        g.fillStyle = "#f6f2ea"; g.beginPath(); g.ellipse(x, EYE_Y, 2.6, h, 0, 0, Math.PI * 2); g.fill();
        if (pupil) {
          g.fillStyle = eye; g.beginPath(); g.ellipse(x, EYE_Y + 0.3, 1.7, Math.min(h, 2), 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#111"; g.beginPath(); g.arc(x, EYE_Y + 0.3, 0.9, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#fff"; g.fillRect(x + 0.3, EYE_Y - 1.2, 0.9, 0.9);   // brillo
        }
      }
    };
    const browLine = (inner, outer) => { for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(FX + sx * 3.5, EYE_Y - 4.5 + inner); g.lineTo(FX + sx * 9.5, EYE_Y - 4.5 + outer); g.stroke(); } };
    const mouth = (draw) => { g.strokeStyle = "#7a3a30"; g.fillStyle = "#5a1f1a"; g.lineWidth = 1.3; draw(); };
    const MY = EYE_Y + 12;
    if (expr === "blink") {
      for (const sx of [-1, 1]) { g.strokeStyle = "#3a2a20"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(FX + sx * 4, EYE_Y + 0.5); g.lineTo(FX + sx * 9, EYE_Y + 0.5); g.stroke(); }
      g.strokeStyle = brow; g.lineWidth = 1.6; browLine(0, 0);
      mouth(() => { g.beginPath(); g.moveTo(FX - 3.5, MY); g.lineTo(FX + 3.5, MY); g.stroke(); });
    } else if (expr === "smile" || expr === "talk2") {
      eyes(expr === "smile" ? 1.8 : 2.4); g.strokeStyle = brow; browLine(-0.5, 0.5);
      mouth(() => { g.beginPath(); g.moveTo(FX - 5, MY - 1); g.quadraticCurveTo(FX, MY + 4.5, FX + 5, MY - 1); g.closePath(); g.fill(); g.stroke(); });
    } else if (expr === "angry") {
      eyes(2); g.strokeStyle = brow; g.lineWidth = 2; browLine(2.5, -1);
      mouth(() => { g.beginPath(); g.moveTo(FX - 4.5, MY + 1.5); g.quadraticCurveTo(FX, MY - 2.5, FX + 4.5, MY + 1.5); g.stroke();
        g.fillStyle = "#f0ece4"; g.fillRect(FX - 3, MY - 0.5, 6, 1.2); });
    } else if (expr === "shout") {
      eyes(2.2); g.strokeStyle = brow; g.lineWidth = 2; browLine(2.5, -1);
      mouth(() => { g.beginPath(); g.ellipse(FX, MY + 1, 4, 3.2, 0, 0, Math.PI * 2); g.fill(); });
    } else if (expr === "surprised") {
      eyes(3); g.strokeStyle = brow; browLine(-2, -2);
      mouth(() => { g.beginPath(); g.ellipse(FX, MY + 1, 2.2, 2.8, 0, 0, Math.PI * 2); g.fill(); });
    } else if (expr === "hurt") {
      for (const sx of [-1, 1]) {   // ojos apretados > <
        const x = FX + sx * 6.5; g.strokeStyle = "#2a1d15"; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(x - 2.5 * sx, EYE_Y - 1.8); g.lineTo(x + 2 * sx, EYE_Y); g.lineTo(x - 2.5 * sx, EYE_Y + 1.8); g.stroke();
      }
      g.strokeStyle = brow; browLine(-1.5, 1.5);
      mouth(() => { g.beginPath(); g.moveTo(FX - 4, MY + 1); for (let k = 1; k <= 4; k++) g.lineTo(FX - 4 + k * 2, MY + (k % 2 ? -1 : 1)); g.stroke(); });
    } else if (expr === "ko") {
      for (const sx of [-1, 1]) {   // ojos en X
        const x = FX + sx * 6.5; g.strokeStyle = "#2a1d15"; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(x - 2, EYE_Y - 2); g.lineTo(x + 2, EYE_Y + 2); g.moveTo(x + 2, EYE_Y - 2); g.lineTo(x - 2, EYE_Y + 2); g.stroke();
      }
      mouth(() => { g.beginPath(); g.ellipse(FX, MY + 1, 2.5, 1.6, 0, 0, Math.PI * 2); g.fill(); });
    } else if (expr === "sad") {
      eyes(2); g.strokeStyle = brow; browLine(-2, 1);
      mouth(() => { g.beginPath(); g.moveTo(FX - 4, MY + 2); g.quadraticCurveTo(FX, MY - 2, FX + 4, MY + 2); g.stroke(); });
    } else {   // neutral / talk (boca entreabierta)
      eyes(2.2); g.strokeStyle = brow; browLine(0, 0.5);
      if (expr === "talk") mouth(() => { g.beginPath(); g.ellipse(FX, MY + 0.5, 3, 1.8, 0, 0, Math.PI * 2); g.fill(); });
      else mouth(() => { g.beginPath(); g.moveTo(FX - 3.5, MY); g.quadraticCurveTo(FX, MY + 1.2, FX + 3.5, MY); g.stroke(); });
    }
    m = new THREE.MeshStandardMaterial({ map: canvasTexture(c, renderer), roughness: 0.7 });
    faceMats.set(key, m);
    return m;
  }

  function makePerson(color, ring, look, opts = {}) {
    const g = new THREE.Group();
    const body = new THREE.Group();   // todo lo que sube y baja con el paso
    g.add(body);
    const sit = !!opts.sit, lift = sit ? 0.1 : 0;   // sentado: cadera a la altura del asiento (0.45)
    if (sit) body.position.z = 0.03;
    const hipY = 0.37 + lift, shY = 0.66 + lift, headY = 0.84 + lift;
    const shirt = mat(color), pants = mat(look.pants), skin = mat(look.skin), hairM = mat(look.hair);
    const outer = look.top === "jacket" || look.top === "hoodie" ? mat(look.jacket) : shirt;   // mangas
    add(new THREE.Mesh(torsoGeo, shirt), body).position.y = 0.53 + lift;
    if (look.belly) add(new THREE.Mesh(bellyGeo, shirt), body).position.set(0, 0.48 + lift, 0.03);
    if (look.top === "jacket") { const j = add(new THREE.Mesh(jacketGeo, outer), body); j.position.y = 0.535 + lift; }
    if (look.top === "hoodie") {
      const j = add(new THREE.Mesh(vestGeo, outer), body); j.position.y = 0.53 + lift; j.scale.set(1.04, 1.15, 1.04);
      add(new THREE.Mesh(hoodGeo, outer), body).position.set(0, 0.69 + lift, -0.06);
    }
    if (look.top === "vest") { const v = add(new THREE.Mesh(vestGeo, mat(look.vestColor || "#f28a1e")), body); v.position.y = 0.545 + lift; v.scale.set(1.04, 1, 1.04); }
    if (look.apron) add(new THREE.Mesh(apronGeo, mat(look.apron)), body).position.set(0, 0.44 + lift, 0.115);
    if (look.skirt && !sit) add(new THREE.Mesh(skirtGeo, pants), body).position.y = hipY - 0.06;
    else add(new THREE.Mesh(hipsGeo, pants), body).position.y = hipY + 0.01;
    add(new THREE.Mesh(beltGeo, mat("#2a2420")), body, false).position.y = hipY + 0.05;
    add(new THREE.Mesh(neckGeo, skin), body, false).position.y = 0.71 + lift;

    // Cabeza: grupo propio (mira a los lados, asiente); la cara, malla aparte
    const head = new THREE.Group();
    head.position.y = headY;
    body.add(head);
    const face = new THREE.Mesh(headGeoP, faceMat(look.skin, look.eye, "neutral"));
    face.castShadow = true; head.add(face);
    for (const sx of [-1, 1]) add(new THREE.Mesh(earGeo, skin), head, false).position.set(sx * 0.128, -0.005, -0.005);
    add(new THREE.Mesh(noseGeo, mat(shade(look.skin, -0.1))), head, false).position.set(0, -0.02, 0.128);
    const hs = look.hairStyle;
    const hairAt = (geo, x, y, z, rx = 0) => { const h = add(new THREE.Mesh(geo, hairM), head); h.position.set(x, y, z); h.rotation.x = rx; return h; };
    if (hs === "cap") {
      const cm = mat(look.capColor);
      add(new THREE.Mesh(capCrown, cm), head).position.set(0, 0.012, -0.005);
      add(new THREE.Mesh(capVisor, cm), head).position.set(0, 0.035, 0.085);
    } else if (hs === "buzz") hairAt(buzzHair, 0, 0.008, -0.01, -0.3);
    else if (hs !== "bald") hairAt(capHair, 0, 0.012, -0.012, -0.32);
    if (hs === "bald") hairAt(new THREE.TorusGeometry(0.12, 0.022, 5, 14, Math.PI * 1.2), 0, -0.01, -0.01, Math.PI / 2).rotation.z = Math.PI * 1.4;
    if (hs === "long") hairAt(longBack, 0, -0.09, -0.012);
    if (hs === "bun") hairAt(bunGeo, 0, 0.11, -0.09);
    if (hs === "ponytail") { hairAt(bunGeo, 0, 0.05, -0.14).scale.set(0.7, 0.7, 0.7); hairAt(longBack, 0, -0.05, -0.04).scale.set(0.35, 0.8, 0.5); }
    if (hs === "curly") for (let k = 0; k < 9; k++) {
      const a = k / 9 * Math.PI * 2;
      hairAt(curlGeo, Math.cos(a) * 0.11, 0.06 + (k % 2) * 0.03, Math.sin(a) * 0.11 - 0.02).rotation.y = a;
      if (k < 3) hairAt(curlGeo, (k - 1) * 0.06, 0.13, -0.02);
    }
    if (look.beard === "full") add(new THREE.Mesh(beardGeo, hairM), head).position.set(0, 0.01, 0.005);
    if (look.beard === "full" || look.beard === "mustache") add(new THREE.Mesh(mustacheGeo, hairM), head, false).position.set(0, -0.052, 0.118);

    const legs = [], arms = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(sx * 0.065, hipY, 0);
      add(new THREE.Mesh(legGeo, look.skirt && !sit ? mat(look.tights) : pants), leg);
      if (sit) {
        // muslo hacia delante; la espinilla baja desde la rodilla hasta el suelo con el pie
        leg.rotation.x = -Math.PI / 2;
        const shin = new THREE.Group();
        shin.position.set(0, -0.29, 0); shin.rotation.x = Math.PI / 2;
        // en bici o en moto la espinilla es más corta: la rodilla queda doblada hacia el pedal (rideLegs)
        const shinLen = opts.ride ? RIDE_SHIN : hipY - 0.04;
        const sm = add(new THREE.Mesh(legGeo, pants), shin); sm.scale.y = shinLen / 0.3;
        add(new THREE.Mesh(shoeGeo, mat(look.shoes)), shin, false).position.y = -shinLen + 0.3;
        leg.add(shin); leg.userData.shin = shin;
      } else add(new THREE.Mesh(shoeGeo, mat(look.shoes)), leg, false);
      body.add(leg); legs.push(leg);
      const arm = new THREE.Group();
      arm.position.set(sx * 0.17 * (look.belly ? 1.06 : 1), shY - 0.01, 0);
      arm.rotation.z = sx * 0.08;
      add(new THREE.Mesh(shoulderGeo, outer), arm, false);
      add(new THREE.Mesh(armGeo2, outer), arm);
      add(new THREE.Mesh(handGeo, skin), arm, false);
      if (sit) { arm.rotation.x = -0.6; arm.rotation.z = -sx * 0.12; }   // manos hacia la mesa o el regazo
      body.add(arm); arms.push(arm);
    }
    // Joyas puestas: 1 cadena de oro, 2 + reloj, 3 + medallón
    if (look.bling > 0) {
      const gold = mat("#ffcf3a", { metalness: 0.85, roughness: 0.25, emissive: "#5a4000" });
      const ch = add(new THREE.Mesh(chainGeo, gold), body, false);
      ch.position.set(0, 0.665 + lift, 0.02); ch.rotation.x = Math.PI / 2 - 0.35; ch.scale.set(1, 0.8, 1);
      if (look.bling > 1) add(new THREE.Mesh(watchGeo, gold), arms[0], false);
      if (look.bling > 2) add(new THREE.Mesh(medalGeo, gold), body, false).position.set(0, 0.59 + lift, 0.105);
    }
    // complexión y estatura de cada uno (los críos, pequeños; los mayores, algo encorvados)
    body.scale.set(look.width, look.height, look.width);
    if (look.old && !sit) { body.rotation.x = 0.1; head.rotation.x = -0.12; }

    if (opts.dog) {   // perro a un lado, un poco por detrás
      const d = new THREE.Group();
      const fur = mat("#7a5a3a");
      add(new THREE.Mesh(dogBody, fur), d).position.y = 0.2;
      add(new THREE.Mesh(dogHead, mat("#6a4a2a")), d).position.set(0, 0.29, 0.22);
      for (const sx of [-1, 1]) add(new THREE.Mesh(dogEar, mat("#4a3420")), d, false).position.set(sx * 0.04, 0.36, 0.2);
      for (const [lx, lz] of [[-0.05, 0.12], [0.05, 0.12], [-0.05, -0.12], [0.05, -0.12]]) add(new THREE.Mesh(dogLeg, fur), d, false).position.set(lx, 0.07, lz);
      d.position.set(0.38, 0, -0.2);
      g.add(d);
    }
    if (opts.cart) {   // carro de la compra
      add(new THREE.Mesh(cartGeo, mat("#3a3a5a")), g).position.set(0.3, 0.26, 0.32);
      for (const sx of [-1, 1]) { const w = add(new THREE.Mesh(cartWheel, mat("#1d1d1d")), g, false); w.rotation.z = Math.PI / 2; w.position.set(0.3 + sx * 0.16, 0.06, 0.32); }
    }
    if (ring) {
      const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: 0.9 }));
      r.rotation.x = -Math.PI / 2; r.position.y = 0.02;
      g.add(r);
    }
    // Agente de la Local: franja reflectante amarillo-verde en el pecho (sim/persecucion.js)
    if (opts.cop) { const b = add(new THREE.Mesh(beltGeo, mat("#d8f03a")), body, false); b.position.y = 0.6 + lift; b.scale.set(1.3, 1.8, 1.3); }
    // Cada parte rígida (cuerpo, cabeza sin la cara, cada pierna, cada brazo, perro, carro)
    // se funde en UNA malla con el color en los vértices: 8 llamadas de dibujo por persona
    bake(body, m => m.parent === body);
    bake(head, m => m !== face);
    for (const x of opts.ride ? arms : [...legs, ...arms]) bake(x, () => true);   // montado: la rodilla se dobla al pedalear
    if (opts.dog) bake(g.children.find(c => c.isGroup && c !== body), () => true);
    if (opts.cart) bake(g, m => m.parent === g);
    g.userData = { body, head, face, legs, arms, sit, look, rest: { bodyRx: body.rotation.x, headRx: head.rotation.x, armRz: arms.map(a => a.rotation.z), armRx: arms.map(a => a.rotation.x) } };
    scene.add(g);
    return g;
  }

  const bakedGeos = new Map();   // se reutilizan entre personas iguales (no se liberan: hay pocas combinaciones)
  const bakedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4();
  function bake(root, pick) {
    const meshes = [];
    root.traverse(o => { if (o.isMesh && o.geometry !== ringGeo && pick(o)) meshes.push(o); });
    if (meshes.length < 2) return;
    root.updateMatrixWorld(true);
    _inv.copy(root.matrixWorld).invert();
    const key = meshes.map(m => m.geometry.uuid + m.material.color.getHexString() + m.matrixWorld.clone().premultiply(_inv).elements.map(v => v.toFixed(3)).join(",")).join("|");
    let geo = bakedGeos.get(key);
    if (!geo) {
      geo = mergeGeometries(meshes.map(m => {
        const gg = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(_m.copy(_inv).multiply(m.matrixWorld));
        for (const k of Object.keys(gg.attributes)) if (!["position", "normal", "uv"].includes(k)) gg.deleteAttribute(k);
        const n = gg.attributes.position.count, col = new Float32Array(n * 3), c = m.material.color;
        for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        gg.setAttribute("color", new THREE.BufferAttribute(col, 3));
        return gg;
      }));
      bakedGeos.set(key, geo);
    }
    for (const m of meshes) m.parent.remove(m);
    for (const c of [...root.children]) if (c.isGroup && !c.children.length) root.remove(c);   // espinillas vacías
    const merged = new THREE.Mesh(geo, bakedMat);
    merged.castShadow = merged.receiveShadow = true;
    root.add(merged);
  }

  /* ---------- Animación de las personas ----------
     Cada fotograma: andar (según lo que se ha movido), gestos en reposo (respirar,
     mirar alrededor, cambiar el peso, parpadear), hablar con el jugador y, si la
     simulación lo pide (sim/brawl.js), la acción de e.act = { type, until, fx, fy, hitAt }:
       greet (saluda), insult (amenaza), fight (guardia; puñetazo hacia hitAt),
       punch (pega), hurt (encaja), down (cae y se queda en el suelo), flee (huye)
     y la cara de e.say.mood: "angry" | "happy" | "scared" | "sad". */
  const ANIM_LEN = { punch: 0.4, hit: 0.45, fall: 0.6 };
  const ACT_POSE = { greet: "wave", insult: "insult", fight: "guard", punch: "punch", hurt: "hit", down: "fall", scared: "scared",
    cheer: "cheer", dance: "dance", drink: "drink", eat: "drink", smoke: "smoke", vomit: "vomit" };   // ocio: sim/ocio.js y sim/consumo.js
  const actOf = (e, now) => e.act && e.act.type && (e.act.until == null || now < e.act.until) ? e.act : null;
  const MOOD_FACE = { angry: "angry", happy: "smile", scared: "surprised", sad: "sad", greet: "smile", insult: "angry", fight: "angry", help: "surprised" };
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = k => 1 - (1 - k) * (1 - k);

  // Piernas de quien va en bici o en moto: muslo y espinilla (dos huesos) hasta el pie, que va
  // en el pedal (gira al avanzar) o en el piso del ciclomotor. Todo en el plano y-z del muñeco.
  const THIGH = 0.29;
  function legTo(leg, hz, hy, tz, ty, bodyRx) {
    const dz = tz - hz, dy = ty - hy, b = RIDE_SHIN;
    const d = Math.min(THIGH + b - 0.002, Math.max(Math.abs(THIGH - b) + 0.002, Math.hypot(dz, dy)));
    const th = Math.atan2(-dz, -dy);   // rotation.x que apunta la pierna recta al pie
    const al = Math.acos((THIGH * THIGH + d * d - b * b) / (2 * THIGH * d));
    const be = Math.acos((b * b + d * d - THIGH * THIGH) / (2 * b * d));
    leg.rotation.set(th - al - bodyRx, 0, 0);          // la rodilla, hacia delante
    leg.userData.shin.rotation.set(al + be, 0, 0);
  }
  function rideLegs(U, a, moved) {
    const F = RIDE_FIT[U.ride] || RIDE_FIT.bici, r = U.rest.bodyRx;
    const hy = 0.47 * Math.cos(r), hz = 0.03 + 0.47 * Math.sin(r);   // cadera (el cuerpo va inclinado)
    if (U.ride === "ciclo") {   // pies quietos en el piso del ciclomotor
      for (const leg of U.legs) legTo(leg, hz, hy, F.z + 0.05, 0.27 - F.lift, r);
      return;
    }
    a.pedal = (a.pedal || 0) + Math.min(moved, 6) * 0.09;
    const cz = F.z, cy = 0.22 - F.lift + 0.04;   // eje de los pedales (+ el grosor del zapato)
    U.legs.forEach((leg, i) => {
      const ph = a.pedal + i * Math.PI;
      legTo(leg, hz, hy, cz + Math.sin(ph) * 0.09, cy + Math.cos(ph) * 0.09, r);
    });
  }

  function animatePerson(a, e, moved, talking) {
    const U = a.obj.userData, { body, head, face, legs, arms, rest, look } = U;
    a.seed = a.seed ?? hash(a.x * 0.37, a.y * 0.11) * 100;
    const T = time + a.seed;
    // --- andar ---
    const goal = U.sit || U.ride ? 0 : Math.min(1, moved / 2.2);   // px por fotograma ≈ velocidad (montado: no anda)
    a.amp = (a.amp || 0) + (goal - (a.amp || 0)) * 0.2;
    a.phase = (a.phase || 0) + moved * 0.05;
    const sw = Math.sin(a.phase) * 0.55 * a.amp, idle = 1 - a.amp;
    // pose base (se rehace cada fotograma)
    body.rotation.set(rest.bodyRx, 0, 0);
    body.position.y = 0;
    head.rotation.set(rest.headRx, 0, 0);
    arms.forEach((arm, i) => { arm.rotation.set(rest.armRx[i], 0, rest.armRz[i]); });
    if (U.ride && legs[0].userData.shin) rideLegs(U, a, moved);
    if (!U.sit) {
      legs[0].rotation.set(sw, 0, 0); legs[1].rotation.set(-sw, 0, 0);
      arms[0].rotation.x = -sw * 0.8; arms[1].rotation.x = sw * 0.8;
      body.position.y = Math.abs(Math.cos(a.phase)) * 0.025 * a.amp;
      // en reposo: respiración y cambio de peso de una pierna a otra
      body.rotation.z = Math.sin(T * 0.45) * 0.025 * idle;
      body.position.y += Math.sin(T * 1.7) * 0.004 * idle;
      arms[0].rotation.z = rest.armRz[0] - Math.sin(T * 1.7) * 0.03 * idle;
      arms[1].rotation.z = rest.armRz[1] + Math.sin(T * 1.7) * 0.03 * idle;
    }
    // mirar alrededor de vez en cuando
    const look2 = Math.sin(T * 0.31) * Math.sin(T * 0.17 + 1);
    head.rotation.y = (Math.abs(look2) > 0.55 ? Math.sign(look2) * 0.45 : look2 * 0.3) * (0.4 + idle * 0.6);
    head.rotation.x += Math.sin(T * 0.23) * 0.06;

    const nowW = curWorld ? curWorld.time : time;
    const sayOn = e.say && (e.say.at == null || nowW >= e.say.at) && (e.say.until == null || nowW < e.say.until);
    const mood = (sayOn && e.say.mood) || e.mood;
    let expr = MOOD_FACE[mood] || "neutral";
    // hablando con el jugador: boca que se mueve y manos que gesticulan
    if (talking) {
      expr = Math.floor(time * 7 + a.seed) % 3 === 0 ? "neutral" : (MOOD_FACE[mood] === "smile" ? "talk2" : "talk");
      if (!U.sit) {
        arms[1].rotation.x = -0.9 + Math.sin(time * 4.2) * 0.35; arms[1].rotation.z = 0.25;
        arms[0].rotation.x = -0.3 + Math.sin(time * 3.1 + 1) * 0.2;
      }
      head.rotation.x += Math.sin(time * 5) * 0.05;
    }
    // acción pedida por la simulación
    const now = curWorld ? curWorld.time : time;
    const act = actOf(e, now);
    if (act) {
      if (a.actType !== act.type) { a.actType = act.type; a.actT0 = now; }
      const t = now - a.actT0;
      let kind = ACT_POSE[act.type], tt = t;
      if (act.type === "fight" && act.hitAt != null && Math.abs(now - act.hitAt) < 0.25) { kind = "punch"; tt = now - act.hitAt + 0.15; }
      if (act.type === "down" && t >= ANIM_LEN.fall) kind = "down";
      if (act.hurtAt != null && now - act.hurtAt >= 0 && now - act.hurtAt < 0.3 && act.type !== "down") { kind = "hit"; tt = now - act.hurtAt; }
      if (act.type === "flee" || (act.type === "fight" && act.run && kind !== "hit")) {   // corre: huyendo (susto) o persiguiéndote (rabia)
        arms[0].rotation.x = -sw * 1.3 - 0.3; arms[1].rotation.x = sw * 1.3 - 0.3;
        body.rotation.x += 0.15 * a.amp;
        expr = act.type === "flee" ? "surprised" : "angry";
      } else if (kind) {
        const len = ANIM_LEN[kind], once = kind === "punch" || kind === "hit" || kind === "fall";
        U.seed = a.seed;   // para que no bailen todos igual
        expr = poseAction(U, kind, once ? Math.min(tt, len) : tt + (kind === "dance" ? a.seed : 0), len || 1) || expr;
      }
    } else a.actType = null;
    // parpadeo cada pocos segundos
    if (expr === "neutral" && (T * 0.37) % 4 < 0.12) expr = "blink";
    if (a.expr !== expr) { a.expr = expr; face.material = faceMat(look.skin, look.eye, expr); }
  }

  // Poses de las acciones (devuelven la expresión de la cara). R = brazo derecho (el que pega).
  function poseAction(U, kind, t, len) {
    const { body, head, legs, arms } = U, R = arms[0], L = arms[1];
    const k = Math.min(1, t / len);
    if (kind === "wave") {
      const up = Math.min(1, t / 0.2);
      L.rotation.z = lerp(L.rotation.z, 2.5, up); L.rotation.x = lerp(L.rotation.x, -0.3, up);
      L.rotation.z += Math.sin(t * 14) * 0.3 * up;
      head.rotation.z = 0.12 * up;
      return "smile";
    }
    if (kind === "insult") {
      body.rotation.x += 0.15;
      R.rotation.x = -1.4 + Math.sin(t * 18) * 0.18; R.rotation.z = -0.1;   // señala con el dedo, temblando de rabia
      L.rotation.z = 0.7; L.rotation.x = 0.35;                              // la otra mano a la cintura
      head.rotation.x += 0.1 + Math.sin(t * 9) * 0.06;
      return Math.floor(t * 6) % 2 ? "shout" : "angry";
    }
    if (kind === "guard" || kind === "cheer") {
      const bob = Math.abs(Math.sin(t * 6)) * 0.03;
      body.position.y += bob;
      if (kind === "guard") {
        legs[0].rotation.x = -0.25; legs[1].rotation.x = 0.25;
        R.rotation.x = -1.3; R.rotation.z = 0.35; L.rotation.x = -1.5; L.rotation.z = -0.35;
        body.rotation.x += 0.12;
        return "angry";
      }
      R.rotation.z = -2.6 + Math.sin(t * 9) * 0.25; L.rotation.z = 2.6 + Math.sin(t * 9 + 1) * 0.25;
      return "shout";
    }
    if (kind === "punch") {
      // carga (0-30%), golpe (30-55%) y vuelta a la guardia
      const wind = Math.min(1, k / 0.3), hit = Math.max(0, Math.min(1, (k - 0.3) / 0.25)), back = Math.max(0, (k - 0.55) / 0.45);
      const ext = easeOut(hit) * (1 - back);
      R.rotation.x = lerp(lerp(-1.2, 0.4, wind), -1.65, ext); R.rotation.z = lerp(0.35, -0.05, ext);
      L.rotation.x = -1.4; L.rotation.z = -0.4;
      body.rotation.y = lerp(0.35 * wind, -0.35, ext);
      body.rotation.x += 0.1 + 0.15 * ext;
      legs[0].rotation.x = -0.3; legs[1].rotation.x = 0.3;
      return "shout";
    }
    if (kind === "hit") {
      const s = Math.sin(Math.min(1, k) * Math.PI);
      body.rotation.x -= 0.35 * s; body.position.y += 0.02 * s;
      head.rotation.x -= 0.5 * s; head.rotation.z = 0.25 * s;
      R.rotation.x = -0.9 * s; R.rotation.z = -0.6 * s; L.rotation.x = -0.9 * s; L.rotation.z = 0.6 * s;
      return "hurt";
    }
    if (kind === "scared") {   // encogido, tapándose la cara con los brazos
      body.rotation.x += 0.25; head.rotation.x += 0.3;
      R.rotation.x = -2.1; R.rotation.z = 0.5; L.rotation.x = -2.1; L.rotation.z = -0.5;
      legs[0].rotation.x = 0.15; legs[1].rotation.x = -0.1;
      body.position.x = Math.sin(t * 30) * 0.004;   // tiembla
      return "surprised";
    }
    // Ocio (sim/ocio.js, sim/consumo.js): bailar, beber o comer, fumar y vomitar
    if (kind === "dance") {
      const bpm = 2 * Math.PI * 2.1, beat = Math.sin(t * bpm);
      const style = Math.floor(t / 4 + (U.seed || 0)) % 3;
      body.position.y += Math.abs(beat) * 0.05;
      body.rotation.y = Math.sin(t * bpm / 2) * 0.35;
      legs[0].rotation.x = Math.max(0, beat) * 0.5; legs[1].rotation.x = Math.max(0, -beat) * 0.5;
      if (style === 0) {        // brazos arriba
        R.rotation.z = -2.5 + beat * 0.3; L.rotation.z = 2.5 - beat * 0.3; R.rotation.x = L.rotation.x = -0.2;
      } else if (style === 1) { // puños al ritmo
        R.rotation.x = -1.2 + beat * 0.5; L.rotation.x = -1.2 - beat * 0.5; R.rotation.z = 0.3; L.rotation.z = -0.3;
      } else {                  // uno arriba, otro a la cadera
        R.rotation.z = -2.7 + Math.sin(t * bpm) * 0.25; L.rotation.z = 0.7; L.rotation.x = 0.3;
      }
      head.rotation.x += Math.sin(t * bpm) * 0.12;
      return "smile";
    }
    if (kind === "drink" || kind === "smoke") {   // la mano a la boca (y vuelta)
      const up = Math.min(1, t / 0.35), down = kind === "drink" ? Math.max(0, (t - 1.3) / 0.4) : Math.max(0, (t - 1.9) / 0.4);
      const k2 = up * (1 - Math.min(1, down));
      R.rotation.x = lerp(R.rotation.x, -2.2, k2); R.rotation.z = lerp(R.rotation.z, 0.55, k2);
      if (kind === "drink") head.rotation.x -= 0.35 * k2;
      return kind === "smoke" && k2 > 0.9 ? "neutral" : "smile";
    }
    if (kind === "vomit") {     // doblado hacia delante, con arcadas
      const s2 = Math.min(1, t / 0.3);
      body.rotation.x += 0.7 * s2 + Math.max(0, Math.sin(t * 9)) * 0.12;
      head.rotation.x += 0.4 * s2;
      R.rotation.x = -0.6 * s2; L.rotation.x = -0.5 * s2; R.rotation.z = 0.2; L.rotation.z = -0.2;
      legs[0].rotation.x = -0.2 * s2; legs[1].rotation.x = 0.2 * s2;
      return "hurt";
    }
    if (kind === "fall" || kind === "down") {
      // cae de lado y se queda tumbado (de lado se lee mejor desde arriba que de espaldas)
      const f = kind === "down" ? 1 : easeOut(k);
      body.rotation.z = lerp(0, Math.PI / 2 - 0.06, f);
      body.position.y = 0.11 * f; body.position.x = -0.06 * f;
      legs[0].rotation.x = 0.15 * f; legs[1].rotation.x = -0.1 * f;
      R.rotation.z = -1.2 * f; L.rotation.z = 1.3 * f; R.rotation.x = 0; L.rotation.x = 0;
      head.rotation.y = 0.5 * f;
      return f > 0.6 ? "ko" : "hurt";
    }
    return null;
  }

  const actors = new Map();   // "npc:lola" / "walker:walker-0" / "player:local" → { obj, x, y, area }
  const nearCam = (e, r = ACTOR_R) => Math.abs(u(e.x) - camTarget.x) < r && Math.abs(u(e.y) - camTarget.z) < r;

  function syncActor(key, e, color, ring, visible, faceX, faceY, bob = 0, ride = null) {
    let a = actors.get(key);
    const sit = !!(e.sit || (ride && ride.t !== "patin"));   // en bici o en moto, sentado (sim/transporte.js)
    // Se ha levantado de la silla (o vuelve a sentarse) tras un roce: se rehace el muñeco (sim/brawl.js)
    if (a && !!a.obj.userData.sit !== sit) { scene.remove(a.obj); actors.delete(key); a = null; }
    if (!a) {
      if (!visible || !nearCam(e)) return;          // no se crea hasta que hace falta
      a = { obj: makePerson(color, ring, looksFor(key, e), { sit, ride: sit && ride ? ride.t : null, dog: e.dog, cart: e.cart, cop: e.kind === "cop" || e.role === "guardia" }), x: e.x, y: e.y }; actors.set(key, a);
      if (ride) mountRide(a.obj, ride);
    }
    a.seen = true;
    a.obj.visible = visible && nearCam(e);
    a.obj.position.set(u(e.x), bob, u(e.y));
    // orientación: la indicada, o la del movimiento desde el fotograma anterior (si no ha "saltado")
    let fx = faceX, fy = faceY;
    const act = actOf(e, curWorld ? curWorld.time : time);
    if (act && (act.fx || act.fy)) { fx = act.fx; fy = act.fy; }   // mira a quien saluda, insulta o pega
    if (fx == null) { fx = e.x - a.x; fy = e.y - a.y; if (Math.abs(fx) + Math.abs(fy) > 40) fx = fy = 0; }
    if (Math.abs(fx) + Math.abs(fy) > 0.01) a.obj.rotation.y = Math.atan2(fx, fy);
    const moved = Math.hypot(e.x - a.x, e.y - a.y);
    const talking = !!(curPlayer && curPlayer.dialog && e !== curPlayer && curPlayer.dialog.speaker && curPlayer.dialog.speaker === e.name);
    animatePerson(a, e, moved > 40 ? 0 : moved, talking);
    a.x = e.x; a.y = e.y;
  }

  /* ---------- Coches ---------- */
  const cars = new Map();
  // Carrocerías por perfil lateral extruido a lo ancho (con bisel para redondear los
  // cantos). El frente es +x. Cada modelo: chapa abajo, cristales y techo encima.
  function extrude(points, width, bevel = 0.03) {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
    geo.translate(0, 0, -(width - 2 * bevel) / 2);
    return geo;
  }
  const CAR = {
    // turismo: capó, parabrisas inclinado, techo y maletero
    car: {
      len: 1.44,
      body: extrude([[-0.72, 0.13], [0.72, 0.13], [0.74, 0.3], [0.66, 0.44], [0.3, 0.47], [-0.5, 0.47], [-0.7, 0.42], [-0.74, 0.26]], 0.68),
      glass: extrude([[0.3, 0.46], [0.08, 0.7], [-0.42, 0.7], [-0.56, 0.46]], 0.6, 0.02),
      roof: extrude([[0.06, 0.69], [-0.4, 0.69], [-0.4, 0.73], [0.06, 0.73]], 0.56, 0.02),
    },
    van: {
      len: 1.5,
      body: extrude([[-0.75, 0.13], [0.75, 0.13], [0.77, 0.32], [0.7, 0.48], [0.55, 0.52], [0.42, 0.9], [-0.74, 0.92], [-0.76, 0.3]], 0.72),
      glass: extrude([[0.56, 0.5], [0.43, 0.82], [0.25, 0.82], [0.25, 0.5]], 0.73, 0.01),
      roof: null,
    },
    bus: {
      len: 2.1,
      body: extrude([[-1.05, 0.12], [1.05, 0.12], [1.06, 1.0], [-1.06, 1.0]], 0.76, 0.05),
      glass: extrude([[-1.0, 0.55], [1.07, 0.55], [1.08, 0.92], [-1.0, 0.92]], 0.79, 0.01),
      roof: extrude([[-0.6, 1.0], [0.2, 1.0], [0.2, 1.12], [-0.6, 1.12]], 0.5, 0.03),   // aire acondicionado
    },
  };
  const tyreGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.104, 10);
  const lightGeo = new THREE.BoxGeometry(0.03, 0.06, 0.12), mirrorGeo = new THREE.BoxGeometry(0.06, 0.05, 0.06);
  const stripeGeo = new THREE.BoxGeometry(1.46, 0.07, 0.7);
  const beaconGeo = new THREE.BoxGeometry(0.12, 0.07, 0.3), taxiSign = new THREE.BoxGeometry(0.16, 0.07, 0.24);
  const plateGeo = new THREE.BoxGeometry(0.01, 0.05, 0.2);
  const busDoorGeo = new THREE.BoxGeometry(0.34, 0.7, 0.02), busDoorFrame = new THREE.BoxGeometry(0.38, 0.04, 0.025);
  const busSignGeo = new THREE.BoxGeometry(0.02, 0.1, 0.5), busStripeGeo = new THREE.BoxGeometry(2.13, 0.05, 0.795);
  const glassMat = () => mat("#1e2a36", { roughness: 0.15, metalness: 0.6 });
  // Moto de Iñaki (sim/inaki.js): scooter azul con él montado (pelo negro, chaqueta negra).
  // El frente es +x, como los coches.
  const motoGeo = {
    floor: new THREE.BoxGeometry(0.42, 0.06, 0.22),
    tail: extrude([[-0.42, 0.2], [-0.05, 0.2], [0.02, 0.32], [-0.1, 0.5], [-0.4, 0.5], [-0.5, 0.4]], 0.3, 0.05),
    shield: extrude([[0.2, 0.18], [0.32, 0.18], [0.36, 0.72], [0.28, 0.76], [0.24, 0.6]], 0.3, 0.04),
    fender: extrude([[0.24, 0.22], [0.48, 0.22], [0.46, 0.32], [0.3, 0.34]], 0.14, 0.03),
    seat: new THREE.BoxGeometry(0.46, 0.07, 0.24),
    stem: new THREE.CylinderGeometry(0.025, 0.025, 0.3, 8),
    bar: new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8),
    grip: new THREE.CylinderGeometry(0.026, 0.026, 0.09, 8),
    lamp: new THREE.SphereGeometry(0.055, 10, 8),
    wheel: new THREE.CylinderGeometry(0.15, 0.15, 0.08, 16),
    hub: new THREE.CylinderGeometry(0.07, 0.07, 0.084, 10),
    pipe: new THREE.CylinderGeometry(0.03, 0.04, 0.34, 8),
    mirror: new THREE.BoxGeometry(0.02, 0.05, 0.07),
    box: new THREE.BoxGeometry(0.26, 0.2, 0.3),
  };
  function makeMoto(c) {
    const g = makeMotoBody(c.color);
    // Iñaki montado: sentado, mirando al frente (+x), con las manos en el manillar
    const rider = makePerson("#141414", null, looksFor("inaki", { name: "Iñaki", look: INAKI.look }), { sit: true });
    scene.remove(rider); g.add(rider);
    rider.rotation.y = Math.PI / 2;
    rider.position.set(-0.24, 0.1, 0);
    const U = rider.userData;
    U.arms.forEach((a, i) => { a.rotation.x = -1.25; a.rotation.z = (i ? -1 : 1) * -0.28; });
    U.body.rotation.x = 0.12;              // un poco echado hacia delante
    U.head.rotation.x = -0.1;
    scene.add(g);
    return { obj: g, lights: null, doors: null, rider };
  }
  // La carrocería del scooter, sin nadie encima (Iñaki y los ciclomotores de los jugadores)
  function makeMotoBody(color) {
    const g = new THREE.Group();
    const paint = mat(color, { roughness: 0.3, metalness: 0.35 }), dark = mat("#1a1a1a", { roughness: 0.9 });
    const chrome = mat("#c9ccd2", { roughness: 0.25, metalness: 0.9 });
    add(new THREE.Mesh(motoGeo.floor, mat("#2a2a2a")), g).position.set(0.05, 0.2, 0);
    add(new THREE.Mesh(motoGeo.tail, paint), g);
    add(new THREE.Mesh(motoGeo.shield, paint), g);
    add(new THREE.Mesh(motoGeo.fender, paint), g);
    add(new THREE.Mesh(motoGeo.seat, mat("#151515", { roughness: 0.6 })), g).position.set(-0.24, 0.535, 0);
    add(new THREE.Mesh(motoGeo.box, paint), g).position.set(-0.52, 0.62, 0);   // baúl trasero
    const stem = add(new THREE.Mesh(motoGeo.stem, chrome), g, false); stem.position.set(0.32, 0.86, 0); stem.rotation.z = -0.25;
    const bar = add(new THREE.Mesh(motoGeo.bar, chrome), g, false); bar.position.set(0.28, 1.0, 0); bar.rotation.x = Math.PI / 2;
    for (const z of [0.24, -0.24]) {
      const gr = add(new THREE.Mesh(motoGeo.grip, dark), g, false); gr.position.set(0.28, 1.0, z); gr.rotation.x = Math.PI / 2;
      add(new THREE.Mesh(motoGeo.mirror, chrome), g, false).position.set(0.27, 1.12, z * 0.85);
    }
    add(new THREE.Mesh(motoGeo.lamp, mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1 })), g, false).position.set(0.37, 0.92, 0);
    add(new THREE.Mesh(lightGeo, mat("#b01818", { emissive: "#c01818", emissiveIntensity: 0.7 })), g, false).position.set(-0.67, 0.6, 0);
    for (const x of [0.36, -0.36]) {
      const t = add(new THREE.Mesh(motoGeo.wheel, dark), g, false); t.position.set(x, 0.15, 0); t.rotation.x = Math.PI / 2;
      const h = add(new THREE.Mesh(motoGeo.hub, chrome), g, false); h.position.set(x, 0.15, 0); h.rotation.x = Math.PI / 2;
    }
    const pipe = add(new THREE.Mesh(motoGeo.pipe, chrome), g, false); pipe.position.set(-0.4, 0.2, -0.14); pipe.rotation.z = Math.PI / 2 + 0.15;
    return g;
  }

  /* ---------- Bicis, patinetes y ciclomotores (sim/transporte.js) ----------
     El frente es +x, como los coches. Montado, el vehículo cuelga del muñeco: se gira
     para mirar a +z (adonde mira la persona) y se coloca bajo la cadera. */
  const bikeGeo = {
    wheel: new THREE.TorusGeometry(0.19, 0.022, 6, 18),
    tube: new THREE.CylinderGeometry(0.018, 0.018, 1, 6),
    saddle: new THREE.BoxGeometry(0.2, 0.04, 0.09),
    basket: new THREE.BoxGeometry(0.16, 0.12, 0.22),
    bar: new THREE.CylinderGeometry(0.016, 0.016, 0.42, 6),
    deck: new THREE.BoxGeometry(0.62, 0.04, 0.14),
    small: new THREE.CylinderGeometry(0.075, 0.075, 0.04, 12),
    helmet: new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  };
  const lockGeo = new THREE.TorusGeometry(0.06, 0.015, 6, 10, Math.PI);
  const UP = new THREE.Vector3(0, 1, 0);
  function tube(g, m, a, b) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    const t = add(new THREE.Mesh(bikeGeo.tube, m), g, false);
    t.scale.y = len;
    t.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    t.quaternion.setFromUnitVectors(UP, d.normalize());
    return t;
  }
  function makeBike(color, valenbisi) {
    const g = new THREE.Group();
    const paint = mat(color, { roughness: 0.4, metalness: 0.4 }), dark = mat("#1a1a1a", { roughness: 0.9 }), chrome = mat("#c9ccd2", { roughness: 0.3, metalness: 0.8 });
    for (const x of [0.36, -0.36]) add(new THREE.Mesh(bikeGeo.wheel, dark), g).position.set(x, 0.2, 0);
    tube(g, paint, [-0.36, 0.2, 0], [0, 0.22, 0]); tube(g, paint, [0, 0.22, 0], [-0.12, 0.5, 0]); tube(g, paint, [-0.36, 0.2, 0], [-0.12, 0.5, 0]);
    tube(g, paint, [0, 0.22, 0], [0.27, 0.5, 0]); tube(g, paint, [-0.12, 0.47, 0], [0.27, 0.5, 0]); tube(g, chrome, [0.27, 0.5, 0], [0.36, 0.2, 0]);
    tube(g, chrome, [0.27, 0.5, 0], [0.25, 0.63, 0]);
    const bar = add(new THREE.Mesh(bikeGeo.bar, dark), g, false); bar.rotation.x = Math.PI / 2; bar.position.set(0.25, 0.63, 0);
    add(new THREE.Mesh(bikeGeo.saddle, dark), g).position.set(-0.13, 0.53, 0);
    if (valenbisi) {
      add(new THREE.Mesh(bikeGeo.basket, mat("#9a9da2", { metalness: 0.5, roughness: 0.5 })), g).position.set(0.42, 0.5, 0);
      tube(g, mat("#e9e9e9"), [-0.36, 0.34, 0.03], [0.0, 0.34, 0.03]);   // la franja blanca del guardabarros
    }
    return g;
  }
  function makePatin(color) {
    const g = new THREE.Group();
    const paint = mat(color, { roughness: 0.4, metalness: 0.3 }), dark = mat("#1a1a1a", { roughness: 0.9 }), chrome = mat("#c9ccd2", { roughness: 0.3, metalness: 0.8 });
    add(new THREE.Mesh(bikeGeo.deck, paint), g).position.set(0, 0.1, 0);
    for (const x of [0.3, -0.3]) { const w = add(new THREE.Mesh(bikeGeo.small, dark), g, false); w.position.set(x, 0.075, 0); w.rotation.x = Math.PI / 2; }
    tube(g, chrome, [0.3, 0.1, 0], [0.26, 1.0, 0]);
    const bar = add(new THREE.Mesh(bikeGeo.bar, dark), g, false); bar.rotation.x = Math.PI / 2; bar.position.set(0.26, 1.0, 0);
    add(new THREE.Mesh(lightGeo, mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1 })), g, false).position.set(0.3, 0.9, 0);
    return g;
  }
  const makeRideMesh = (t, color) => t === "ciclo" ? makeMotoBody(color) : t === "patin" ? makePatin(color) : makeBike(color, t === "valenbisi");
  // Dónde va el vehículo respecto a quien lo monta: adelante (z) y abajo (lift: lo que sube el muñeco)
  const RIDE_FIT = { bici: { z: 0.13, lift: 0.08 }, valenbisi: { z: 0.13, lift: 0.08 }, patin: { z: 0.04, lift: 0.1 }, ciclo: { z: 0.24, lift: 0.1 } };
  function mountRide(obj, ride) {
    const F = RIDE_FIT[ride.t] || RIDE_FIT.bici;
    const v = makeRideMesh(ride.t, ride.color);
    v.rotation.y = -Math.PI / 2;
    v.position.set(0, -F.lift, F.z);
    obj.add(v);
    const U = obj.userData;
    U.ride = ride.t;
    // manos al manillar (el patinete, de pie y más estirado)
    U.rest.armRx = U.arms.map(() => ride.t === "patin" ? -0.95 : -1.2);
    U.rest.armRz = U.arms.map((a, i) => (i ? 1 : -1) * 0.22);
    U.rest.bodyRx = ride.t === "patin" ? 0.04 : 0.14;
    if (ride.casco) {
      const h = add(new THREE.Mesh(bikeGeo.helmet, mat("#e8e8e8", { roughness: 0.35, metalness: 0.2 })), U.head, false);
      h.position.set(0, 0.02, -0.005); h.scale.set(1.04, 0.95, 1.1);
    }
  }
  const parked = new Map();   // aparcados: id → { obj, sig }
  for (const geo of Object.values(bikeGeo)) sharedGeos.add(geo);   // las estaciones de Valenbisi las usan en los trozos del mapa
  // Cartel de TAXI (paradas de taxi)
  const taxiSignMat = (() => {
    const c = document.createElement("canvas"); c.width = 128; c.height = 48;
    const g = c.getContext("2d");
    g.fillStyle = "#1d3a2a"; g.fillRect(0, 0, 128, 48);
    g.fillStyle = "#4ad46a"; g.font = "bold 34px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("TAXI", 64, 26);
    return new THREE.MeshStandardMaterial({ map: canvasTexture(c, renderer), emissive: "#2a8a3a", emissiveIntensity: 0.35, roughness: 0.6 });
  })();

  function makeCar(c) {
    if (c.model === "moto") return makeMoto(c);
    const g = new THREE.Group();
    const model = c.police ? "car" : c.model || "car";
    const M = CAR[model === "taxi" ? "car" : model];
    const paint = mat(c.color, { roughness: 0.35, metalness: 0.3 });
    add(new THREE.Mesh(M.body, paint), g);
    add(new THREE.Mesh(M.glass, glassMat()), g);
    if (M.roof) add(new THREE.Mesh(M.roof, model === "bus" ? mat("#e9e9e9") : paint), g);
    const len = M.len, half = len / 2, wz = model === "bus" ? 0.33 : 0.31;
    const wx = model === "bus" ? [0.7, -0.62] : [half - 0.28, -half + 0.28];
    for (const x of wx) for (const z of [wz, -wz]) {
      const t = add(new THREE.Mesh(tyreGeo, mat("#1a1a1a", { roughness: 0.9 })), g, false);
      t.position.set(x, 0.14, z); t.rotation.x = Math.PI / 2;
      const h2 = add(new THREE.Mesh(hubGeo, mat("#9a9da2", { roughness: 0.4, metalness: 0.8 })), g, false);
      h2.position.set(x, 0.14, z); h2.rotation.x = Math.PI / 2;
    }
    // faros delante, pilotos detrás, matrícula y retrovisores
    const fy = model === "bus" ? 0.3 : 0.32;
    for (const z of [0.22, -0.22]) {
      add(new THREE.Mesh(lightGeo, mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 0.8 })), g, false).position.set(half + 0.025, fy, z);
      add(new THREE.Mesh(lightGeo, mat("#b01818", { emissive: "#c01818", emissiveIntensity: 0.6 })), g, false).position.set(-half - 0.025, fy + 0.04, z);
    }
    add(new THREE.Mesh(plateGeo, mat("#f2f2f2")), g, false).position.set(-half - 0.03, fy - 0.08, 0);
    if (model !== "bus") for (const z of [0.36, -0.36]) add(new THREE.Mesh(mirrorGeo, paint), g, false).position.set(model === "van" ? 0.48 : 0.24, 0.5, z);
    let doors = null;
    if (model === "bus") {
      // puertas del lado de la acera (+z): delantera y central, que se abren en la parada (sim/bus.js)
      doors = [0.62, -0.1].map(x => {
        const d = add(new THREE.Mesh(busDoorGeo, glassMat()), g, false);
        d.position.set(x, 0.5, 0.385);
        const frame = add(new THREE.Mesh(busDoorFrame, mat("#f2c230")), g, false);
        frame.position.set(x, 0.5, 0.39);
        return { d, frame, x, open: 0 };
      });
      // letrero de destino en la frente, en naranja LED, y el número de línea en el lateral
      add(new THREE.Mesh(busSignGeo, new THREE.MeshBasicMaterial({ color: "#ffb020" })), g, false).position.set(1.07, 0.85, 0);
      add(new THREE.Mesh(busStripeGeo, mat("#f2f2f2")), g, false).position.set(0, 0.42, 0);
    }
    if (model === "taxi") add(new THREE.Mesh(taxiSign, mat("#4ad46a", { emissive: "#2a8a3a", emissiveIntensity: 0.8 })), g, false).position.set(-0.17, 0.77, 0);
    let lights = null;
    if (c.police) {
      add(new THREE.Mesh(stripeGeo, mat("#1f4fb8")), g, false).position.y = 0.32;
      const l1 = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: "#4d8dff" }));
      const l2 = new THREE.Mesh(beaconGeo, new THREE.MeshBasicMaterial({ color: "#ffffff" }));
      l1.position.set(-0.17, 0.765, -0.14); l2.position.set(-0.17, 0.765, 0.14);
      l1.scale.z = l2.scale.z = 0.45;
      g.add(l1, l2);
      lights = [l1, l2];
    }
    scene.add(g);
    return { obj: g, lights, doors };
  }

  /* ---------- La plaza de inicio (data/plaza.js, sim/plaza.js) ---------- */
  // Sombrilla de rayas rojas y blancas (carro de la orxatera)
  let stripes = null;
  function stripesTex() {
    if (stripes) return stripes;
    const c = document.createElement("canvas"); c.width = 64; c.height = 8;
    const q = c.getContext("2d");
    for (let k = 0; k < 8; k++) { q.fillStyle = k % 2 ? "#ffffff" : "#e0503a"; q.fillRect(k * 8, 0, 8, 8); }
    stripes = new THREE.CanvasTexture(c); stripes.colorSpace = THREE.SRGBColorSpace;
    return stripes;
  }
  // Las mochilas que hacen de postes de las porterías
  const mochilas = [];
  for (const [x, y, col] of [[PORTERIA.x - 4, PORTERIA.y0, "#c43b3b"], [PORTERIA.x - 4, PORTERIA.y1, "#2f6fb0"], [PORTERIA_CRIOS.x + 4, PORTERIA.y0, "#3a8a4a"], [PORTERIA_CRIOS.x + 4, PORTERIA.y1, "#d4a020"]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.18), mat(col));
    m.position.set(u(x), 0.15, u(y)); m.castShadow = true; m.rotation.y = (x * 7 % 10) / 10;
    scene.add(m); mochilas.push(m);
  }
  // La pelota: blanca con manchas, rueda según va
  const ballTex = (() => {
    const c = document.createElement("canvas"); c.width = 64; c.height = 32;
    const q = c.getContext("2d"); q.fillStyle = "#fafafa"; q.fillRect(0, 0, 64, 32);
    q.fillStyle = "#1e1e1e"; for (const [x, y] of [[8, 8], [30, 6], [52, 10], [18, 24], [42, 22], [62, 26], [0, 24]]) { q.beginPath(); q.arc(x, y, 4.5, 0, Math.PI * 2); q.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(u(BALL_R), 16, 10), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.5 }));
  ball.castShadow = true;
  scene.add(ball);
  let ballPrev = null;
  function syncBall(world, street) {
    const b = world.pilota;
    for (const m of mochilas) m.visible = street;
    ball.visible = !!(street && b);
    if (!ball.visible) return;
    ball.position.set(u(b.x), u(BALL_R), u(b.y));
    if (ballPrev) {   // que ruede: gira según lo que ha avanzado
      const dx = u(b.x) - ballPrev[0], dz = u(b.y) - ballPrev[1], r = u(BALL_R);
      ball.rotation.z -= dx / r; ball.rotation.x += dz / r;
    }
    ballPrev = [u(b.x), u(b.y)];
  }
  // Palomas: picotean junto a la fuente y salen volando si alguien pasa cerca (solo dibujo)
  const pigeonBody = new THREE.SphereGeometry(0.09, 8, 6), pigeonHead = new THREE.SphereGeometry(0.05, 6, 5), pigeonWing = new THREE.BoxGeometry(0.2, 0.01, 0.08);
  const pigeonMat = mat("#8a8f99"), pigeonMat2 = mat("#5d6470"), pigeonNeck = mat("#5e8a7a");
  const pigeons = [];
  for (let k = 0; k < PALOMAS.n; k++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(pigeonBody, k % 3 ? pigeonMat : pigeonMat2); body.scale.set(1.3, 0.85, 0.9); body.position.y = 0.1; g.add(body);
    const head = new THREE.Mesh(pigeonHead, pigeonNeck); head.position.set(0.11, 0.17, 0); g.add(head);
    const wl = new THREE.Mesh(pigeonWing, pigeonMat2), wr = new THREE.Mesh(pigeonWing, pigeonMat2);
    wl.position.set(0, 0.14, 0.08); wr.position.set(0, 0.14, -0.08); g.add(wl, wr);
    const a = (k * 2.399) % (Math.PI * 2), r = u(PALOMAS.spread) * (0.3 + ((k * 37) % 10) / 14);
    const home = [u(PALOMAS.center.x) + Math.cos(a) * r, u(PALOMAS.center.y) + Math.sin(a) * r * 0.6];
    g.position.set(home[0], 0, home[1]);
    scene.add(g);
    pigeons.push({ g, wl, wr, home, fly: 0, t: k, ang: a, peck: k * 0.7 });
  }
  function syncPigeons(world, street, dt) {
    for (const pg of pigeons) pg.g.visible = street;
    if (!street) return;
    const who = [...Object.values(world.players).filter(q => !q.off && (q.area || STREET) === STREET), ...world.walkers.slice(0, 0)];
    for (const pg of pigeons) {
      pg.t += dt;
      const scared = who.some(q => Math.abs(u(q.x) - pg.g.position.x) < 1.6 && Math.abs(u(q.y) - pg.g.position.z) < 1.6);
      if (scared && pg.fly <= 0) pg.fly = 4 + (pg.t % 3);
      if (pg.fly > 0) {
        pg.fly -= dt;
        // vuelan en círculo por encima de la plaza y bajan a su sitio
        pg.ang += dt * 1.6;
        const land = pg.fly < 1.2, k = land ? pg.fly / 1.2 : 1;
        const cx = u(PALOMAS.center.x), cz = u(PALOMAS.center.y);
        const tx = land ? pg.home[0] : cx + Math.cos(pg.ang) * 2.4, tz = land ? pg.home[1] : cz + Math.sin(pg.ang) * 1.6;
        pg.g.position.x += (tx - pg.g.position.x) * Math.min(1, dt * 3);
        pg.g.position.z += (tz - pg.g.position.z) * Math.min(1, dt * 3);
        pg.g.position.y += ((land ? 0 : 3.2) * k - pg.g.position.y) * Math.min(1, dt * 3);
        const flap = Math.sin(pg.t * 28) * 0.9;
        pg.wl.rotation.x = flap; pg.wr.rotation.x = -flap;
        pg.g.rotation.y = -pg.ang - Math.PI / 2;
      } else {
        pg.g.position.y = 0; pg.wl.rotation.x = pg.wr.rotation.x = 0;
        // picotean el suelo y se dan la vuelta de vez en cuando
        const peck = Math.max(0, Math.sin(pg.t * 3 + pg.peck)) ** 6;
        pg.g.children[1].position.y = 0.17 - peck * 0.1;
        if (Math.sin(pg.t * 0.7 + pg.peck) > 0.995) pg.g.rotation.y += 0.8;
      }
    }
  }

  /* ---------- Marcadores ---------- */
  // Conos de visión de la Local (render/vision.js): una textura blanca del cono y otra del
  // círculo entero; el color de la alerta lo pone el material. Una malla por cono, reutilizadas.
  function coneTex(full) {
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const g = c.getContext("2d"); g.translate(256, 256);
    paintCone(g, 250, "#ffffff", { full, line: 5 });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
  const coneTexs = { cone: coneTex(false), full: coneTex(true) };
  const coneGeo = new THREE.PlaneGeometry(2, 2); coneGeo.rotateX(-Math.PI / 2);
  const cones = [];
  function coneMesh(i) {
    if (cones[i]) return cones[i];
    const m = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ map: coneTexs.cone, transparent: true, depthWrite: false, toneMapped: false }));
    m.renderOrder = 2;
    scene.add(m); cones[i] = m;
    return m;
  }

  // Objetivo del encargo: aro pulsante y flecha en el suelo
  const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.56, 32), new THREE.MeshBasicMaterial({ color: "#ffd34d", transparent: true, depthWrite: false }));
  targetRing.rotation.x = -Math.PI / 2;
  scene.add(targetRing);
  const arrowShape = new THREE.Shape([new THREE.Vector2(0.28, 0), new THREE.Vector2(-0.16, 0.2), new THREE.Vector2(-0.16, -0.2)]);
  const arrow = new THREE.Mesh(new THREE.ShapeGeometry(arrowShape), new THREE.MeshBasicMaterial({ color: "#ffd34d", side: THREE.DoubleSide }));
  arrow.rotation.x = -Math.PI / 2;
  const arrowHolder = new THREE.Group();
  arrowHolder.add(arrow);
  scene.add(arrowHolder);

  // Botín visible: móvil en las mesas, destellos en el escaparate
  const loot = new Map();
  function lootFor(s) {
    if (loot.has(s.id)) return loot.get(s.id);
    let obj;
    if (s.type === "table") {
      obj = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.22), mat("#6fb4ff", { emissive: "#2a5d99", emissiveIntensity: 0.6 }));
      obj.position.set(u(s.x) + 0.12, 0.76, u(s.y) - 0.05);
    } else {
      obj = new THREE.Group();
      for (const [dx, dy] of WINDOW_SPARKLES) {   // escaparate de la joyería (fachada norte)
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: "#fff0aa" }));
        sp.position.set(u(s.x + dx), 0.55, u(s.y + dy) - 0.1);
        obj.add(sp);
      }
    }
    scene.add(obj);
    loot.set(s.id, obj);
    return obj;
  }

  // Escondites: caja pequeña junto al punto (en la calle, apartada de muros y contenedores)
  const stashMarks = new Map();
  function stashMarkFor(pt) {
    if (stashMarks.has(pt.id)) return stashMarks.get(pt.id);
    let x = pt.x, y = pt.y;
    if ((pt.area || STREET) === STREET) {
      for (const [ox, oy] of [[0, 0], [0, -8], [0, 8], [8, 0], [-8, 0]]) {
        if (!hitsMap(pt.x + ox, pt.y + oy, 4)) { x = pt.x + ox; y = pt.y + oy; break; }
      }
    }
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), new THREE.MeshStandardMaterial({ color: "#6b6359" })));
    m.position.set(u(x), 0.11, u(y));
    stashMarks.set(pt.id, m);
    return m;
  }

  // Carteles de las casas en venta / compradas (ver render/homeSigns.js)
  const updateHomeSigns = createHomeSigns3D({ THREE, add, u, canvasTexture: c => canvasTexture(c, renderer) });

  /* ---------- Proyección mundo → pantalla (para la interfaz y el clic) ---------- */
  const v3 = new THREE.Vector3();
  function project(xpx, ypx, h) {
    v3.set(u(xpx), h, u(ypx)).project(camera);
    return { x: (v3.x + 1) / 2 * CW, y: (1 - v3.y) / 2 * CH };
  }
  const view = {
    head: e => { const s = project(e.x, e.y, e.kind === "stash" || e.kind === "spot" ? 0.5 : e.kind === "door" || e.kind === "exit" ? 1.6 : e.sit ? 1.0 : e.kind === "rider" ? 1.35 : 1.1); s.y -= 10; return s; },
    foot: e => { const s = project(e.x, e.y, 0); s.y += 10; return s; },
    point: (x, y) => project(x, y, 1.0),
  };

  /* ---------- Actualización por fotograma ---------- */
  let time = 0, lastPlayerId = null, lastArea = STREET;

  // Hasta dónde puede ir el centro de la cámara sin enseñar el vacío fuera del mapa
  let halfX = VIEW_H * aspect / 2, halfZ = (VIEW_H / 2 - hudShift) / Math.sin(TILT);

  // La ventana cambió de tamaño (main.js ya ajustó el canvas de la interfaz)
  function resize() {
    CW = overlayCanvas.width; CH = overlayCanvas.height;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(CW, CH, false);
    aspect = CW / CH;
    hudShift = (VIEW_H * HUD_H / CH) / 2;
    Object.assign(camera, { left: -VIEW_H * aspect / 2, right: VIEW_H * aspect / 2, top: VIEW_H / 2 + hudShift, bottom: -VIEW_H / 2 + hudShift });
    camera.updateProjectionMatrix();
    halfX = VIEW_H * aspect / 2; halfZ = (VIEW_H / 2 - hudShift) / Math.sin(TILT);
    snapCamera = true;
  }

  function updateCamera(p, dt, bounds) {
    const [bw, bh] = bounds;
    // si la zona cabe en pantalla se centra; si no, se sigue al jugador sin salirse
    const hx = halfX / camera.zoom, hz = halfZ / camera.zoom;
    const tx = bw <= 2 * hx ? bw / 2 : clamp(u(p.x), hx, bw - hx);
    const tz = bh <= 2 * hz ? bh / 2 + 0.5 : clamp(u(p.y), hz, bh - hz);
    if (snapCamera) { camTarget.set(tx, 0, tz); snapCamera = false; }
    else {
      const k = 1 - Math.exp(-dt * 6);
      camTarget.x += (tx - camTarget.x) * k;
      camTarget.z += (tz - camTarget.z) * k;
    }
    camera.position.set(camTarget.x, Math.sin(TILT) * 50, camTarget.z + Math.cos(TILT) * 50);
    camera.lookAt(camTarget);
    camera.updateMatrixWorld();
    sun.position.copy(camTarget).add(SUN_OFFSET);
    sun.target.position.copy(camTarget);
    sun.target.updateMatrixWorld();
  }

  // Carga los trozos que se ven (con margen para los edificios altos del sur) y oculta el resto
  function updateChunks() {
    const vis = chunks.visible(camTarget.x - halfX - 3, camTarget.z - 13, camTarget.x + halfX + 3, camTarget.z + 12, 6);
    const set = new Set(vis);
    for (const c of vis) if (c.extra.steps.length) advance(c.extra, true);
    const next = pending.values().next();             // un paso de un trozo precargado
    if (!next.done) advance(next.value, false);
    loadedBuildings = [];
    for (const c of vis) loadedBuildings.push(...c.extra.blds);
    return set;
  }
  let lastVisible = new Set();

  // Los edificios que tapan al jugador se vuelven translúcidos.
  // Los genéricos comparten material: al fundirse usan una copia propia.
  function updateBuildingFade(p, dt) {
    const px = u(p.x), pz = u(p.y), behind = 1 / Math.tan(TILT);
    for (const bd of loadedBuildings) {
      const { b, h } = bd;
      const hides = px > b.x - 0.4 && px < b.x + b.w + 0.4 && pz < b.y + 0.2 && pz > b.y - h * behind - 0.6;
      const goal = hides ? 0.28 : 1;
      if (!hides && bd.opacity >= 0.999) continue;
      bd.opacity += (goal - bd.opacity) * (1 - Math.exp(-dt * 10));
      if (bd.opacity > 0.995 && !hides) bd.opacity = 1;
      const transparent = bd.opacity < 0.99;
      for (const x of bd.extras) x.visible = !transparent;
      if (!bd.own) {
        if (transparent && !bd.fadeMats) bd.fadeMats = bd.baseMats.map(m => { const c = m.clone(); c.transparent = true; c.depthWrite = false; return c; });
        bd.mesh.material = transparent ? bd.fadeMats : bd.baseMats;
        if (transparent) for (const m of bd.fadeMats) m.opacity = bd.opacity;
        continue;
      }
      for (const m of bd.baseMats) {
        if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
        m.opacity = transparent ? bd.opacity : 1;
        m.depthWrite = !transparent;
      }
    }
  }

  let curWorld = null, curPlayer = null;   // para la animación (hora de las acciones y diálogo abierto)
  let lastSync = null;
  function syncWorld(world, p, area) {
    curWorld = world; curPlayer = p;
    const dt = lastSync == null ? 0 : Math.min(0.1, Math.max(0, time - lastSync)); lastSync = time;
    const street = area === STREET;
    const here = e => (e.area || STREET) === area && !e.off;   // off: fuera de su horario (sim/nocturnas.js)
    for (const a of actors.values()) a.seen = false;
    for (const n of world.npcs) syncActor(`npc:${n.id}`, n, n.color, null, n.present && here(n), 0, 1, Math.abs(Math.sin(time * 2 + n.x)) * 0.02);
    for (const l of world.locals) if (here(l) || actors.has(`local:${l.id}`)) syncActor(`local:${l.id}`, l, l.color, null, here(l), l.face[0], l.face[1], l.sit ? 0 : Math.abs(Math.sin(time * 1.5 + l.x)) * 0.015);
    for (const w of world.walkers) syncActor(`walker:${w.id}`, w, w.color, null, street);
    for (const k of world.cops || []) syncActor(`cop:${k.id}`, k, k.color, null, street);   // agentes de la Local a pie (sim/persecucion.js)
    for (const q of Object.values(world.players)) {
      const me = q === p;
      const gang = q.gang && !q.gangHide && GANGS[q.gang];          // con los colores de su banda (sim/gangs.js)
      const lk = (q.look ? ":" + Object.values(q.look).join("") : "") + (gang ? ":" + q.gang : "") + (q.bling ? ":b" + q.bling : "");   // si cambia el aspecto (o las joyas), se rehace el muñeco
      const ride = q.montado || null;   // en bici, patinete o ciclomotor (sim/transporte.js)
      const rk = ride ? `:r${ride.t}${ride.color}${ride.casco ? 1 : 0}` : "";
      syncActor(`player:${q.id}${lk}${rk}`, q, gang ? gang.colors.shirt : (q.look && q.look.shirt) || (me ? "#1fd6c4" : "#d6a21f"), me ? "#1fd6c4" : "#d6a21f", here(q),
        q.fx || q.fy ? q.fx : 0, q.fx || q.fy ? q.fy : 1, ride ? RIDE_FIT[ride.t].lift : 0, ride);
    }
    for (const [key, a] of actors) if (!a.seen) { scene.remove(a.obj); actors.delete(key); }

    const blink = Math.floor(time * 4) % 2;
    updateSignals(world.time);   // semáforos (sim/semaforos.js)
    syncBall(world, street);     // la pelota de los críos (sim/plaza.js)
    syncPigeons(world, street, dt);
    // coches que ya no existen (autobuses de paso, sim/bus.js): fuera de la escena
    {
      const live = new Set(world.cars.map(c => c.id));
      for (const [id, k] of cars) if (!live.has(id)) { scene.remove(k.obj); cars.delete(id); }
    }
    for (const c of world.cars) {
      const show = street && !(c.hidden > 0) && nearCam(c);
      let k = cars.get(c.id);
      if (!k) { if (!show) continue; k = makeCar(c); cars.set(c.id, k); }
      k.obj.visible = show;
      if (!show) continue;
      k.obj.position.set(u(c.x), 0, u(c.y));
      k.obj.rotation.y = c.axis === "h" ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      if (k.rider) {   // Iñaki: la cabeza mira a los lados cuando va despacio (o se gira hacia ti si le hablas)
        const hd = k.rider.userData.head, slow = 1 - Math.min(1, (c.v || 0) / 60);
        hd.rotation.y = Math.sin(time * 0.9 + 1.3) * 0.5 * slow;
        k.obj.position.y = Math.sin(time * 38) * 0.004 * (0.4 + slow);   // el motor hace vibrar la moto
      }
      if (k.doors) for (const d of k.doors) {   // las puertas del bus se abren deslizando hacia fuera
        d.open += ((c.doors ? 1 : 0) - d.open) * Math.min(1, dt * 6);
        d.d.position.set(d.x - d.open * 0.3, 0.5, 0.385 + d.open * 0.06);
        d.d.visible = d.open < 0.97;
      }
      if (k.lights) {
        k.lights[0].material.color.set(blink ? "#4d8dff" : "#ffffff");
        k.lights[1].material.color.set(blink ? "#ffffff" : "#4d8dff");
      }
    }

    // Bicis, patinetes y ciclomotores aparcados (sim/transporte.js)
    {
      const live = new Set();
      for (const v of world.vehs || []) {
        if (!street || !nearCam(v)) continue;
        live.add(v.id);
        let k = parked.get(v.id);
        const sig = v.vtype + v.color + (v.locked ? 1 : 0) + (v.dmg >= 60 ? "x" : "");
        if (k && k.sig !== sig) { scene.remove(k.obj); parked.delete(v.id); k = null; }
        if (!k) {
          const obj = makeRideMesh(v.vtype, v.color);
          if (v.locked) add(new THREE.Mesh(lockGeo, mat("#e0c030", { metalness: 0.7, roughness: 0.3 })), obj, false).position.set(-0.3, 0.3, 0.05);
          if (v.dmg >= 60) obj.rotation.z = 0.04;
          scene.add(obj); k = { obj, sig }; parked.set(v.id, k);
        }
        k.obj.position.set(u(v.x), 0, u(v.y));
        k.obj.rotation.y = Math.atan2(-(v.fy || 0), v.fx || (v.fy ? 0 : 1));
      }
      for (const [id, k] of parked) if (!live.has(id)) { scene.remove(k.obj); parked.delete(id); }
    }

    // Conos de visión de la Local (según la visibilidad de la zona del jugador y la alerta)
    let nc = 0;
    if (street) for (const v of visionCones(world, p, time, (e, r) => nearCam(e, ACTOR_R + u(r)))) {
      const m = coneMesh(nc++);
      m.visible = true;
      m.material.map = v.full ? coneTexs.full : coneTexs.cone;
      m.material.color.set(v.color);
      const pulse = v.state === "sees" || v.state === "chase" ? 0.8 + 0.2 * Math.sin(time * 9) : 1;
      m.material.opacity = pulse;
      m.position.set(u(v.x), 0.035 + nc * 0.0005, u(v.y));
      m.rotation.y = -v.ang;
      m.scale.setScalar(u(v.R) * 1.024);      // el cono de la textura llega a 250 de 256 px
    }
    for (let i = nc; i < cones.length; i++) cones[i].visible = false;

    // Objetivo del encargo (o la puerta / la salida por la que se llega a él)
    const target = jobGuide(world, p);
    targetRing.visible = !!target;
    arrowHolder.visible = !!target && dist(target, p) > 70;
    if (target) {
      const k = (Math.sin(time * 5) + 1) / 2;
      targetRing.position.set(u(target.x), 0.04, u(target.y));
      targetRing.scale.setScalar(1 + k * 0.35);
      targetRing.material.opacity = 0.55 + k * 0.45;
      const a = Math.atan2(target.y - p.y, target.x - p.x);
      arrowHolder.position.set(u(p.x) + Math.cos(a) * 0.85, 0.05, u(p.y) + Math.sin(a) * 0.85);
      arrowHolder.rotation.y = -a;
    }

    for (const s of world.spots) {
      const obj = lootFor(s);
      obj.visible = street && !(s.cd > 0) && nearCam(s);
      if (s.type === "window" && obj.visible) {
        const k = (Math.sin(time * 4) + 1) / 2;
        obj.children[0].scale.setScalar(0.7 + k * 0.6);
        obj.children[1].scale.setScalar(1.3 - k * 0.6);
      }
    }

    for (const pt of world.stashPoints) {
      if (!here(pt) && !stashMarks.has(pt.id)) continue;   // cientos de escondites de viviendas: solo se crea el de donde estás
      const s = getStash(world, pt.id, p.id);
      const m = stashMarkFor(pt);
      m.visible = here(pt);
      m.material.color.set(!s ? "#6b6359" : s.suspicion >= 50 ? "#ff6b6b" : s.suspicion >= 20 ? "#ffb04d" : "#8fbf6a");
    }
    updateHomeSigns(world, p, pt => here(pt) && nearCam(pt, 40), id => (portalById(id) || { sign: {} }).sign.side);
  }

  /* ---------- Interfaz pública ---------- */
  return {
    name: "3D",
    resize,
    reset() { snapCamera = true; },

    draw(world, playerId, dt) {
      time += dt;
      lastPlayerId = playerId;
      const p = world.players[playerId];
      const area = areaOfEntity(p);
      if (area !== lastArea) { snapCamera = true; lastArea = area; }
      const I = interiorOf(p);

      for (const [id, r] of interiors) r.group.visible = !!I && id === I.id;
      // en los locales pequeños la cámara se acerca un poco
      const zoom = I ? clamp(Math.min(VIEW_H / (I.h + 1.5), VIEW_H * aspect / (I.w + 1.5)), 1, 1.6) : 1;
      if (camera.zoom !== zoom) { camera.zoom = zoom; camera.updateProjectionMatrix(); }
      if (I) {
        // Dentro de un local: se esconde la calle y se enciende la luz del local
        const room = interiorFor(I);
        for (const c of lastVisible) if (c.extra) c.extra.group.visible = false;
        lastVisible = new Set();
        outside.visible = false;
        updateCamera(p, dt, [I.w, I.h]);
        roomLight.color.set(room.light.color);
        roomLight.position.set(room.light.x, room.light.y, room.light.z);
        roomLight.distance = room.light.range;
        roomLight.intensity = 10;
        if (room.tick) room.tick(time, roomLight);   // pubs y discotecas: luces que se mueven (render/ocio3d.js)
        hemi.intensity = I.venue && I.kind === "disco" ? HEMI_ROOM * 0.45 : HEMI_ROOM;
      } else {
        outside.visible = true;
        roomLight.intensity = 0;
        hemi.intensity = HEMI_STREET;
        updateCamera(p, dt, [COLS, ROWS]);
        const vis = updateChunks();
        for (const c of lastVisible) if (!vis.has(c) && c.extra) c.extra.group.visible = false;
        for (const c of vis) c.extra.group.visible = true;
        lastVisible = vis;
        updateBuildingFade(p, dt);
      }
      applyDayNight(world, !!I);
      if (I) lightRoom(interiorFor(I));
      syncWorld(world, p, area);
      renderer.render(scene, camera);
      overlay.clear();
      overlay.drawLabels(world, p, view);
      overlay.drawUI(world, p);
    },

    // Entidad bajo el cursor: la más cercana en pantalla (medida a media altura)
    pickAt(sx, sy, world) {
      const p = world.players[lastPlayerId];
      let best = null, bestD = 30;
      for (const e of interactables(world, areaOfEntity(p))) {
        if (!nearCam(e)) continue;
        const s = project(e.x, e.y, e.kind === "npc" || e.kind === "walker" || e.kind === "local" ? 0.5 : 0.25);
        const d = Math.hypot(s.x - sx, s.y - sy);
        if (d < bestD) { bestD = d; best = e; }
      }
      // Otros jugadores (online): clic encima = menú entre jugadores (sim/social.js)
      for (const q of Object.values(world.players)) {
        if (q === p || q.x == null || (q.area || "street") !== ((p && p.area) || "street") || !nearCam(q)) continue;
        const s = project(q.x, q.y, 0.5);
        const d = Math.hypot(s.x - sx, s.y - sy);
        if (d < bestD) { bestD = d; best = q; }
      }
      return best ? best.id : null;
    },
  };
}
