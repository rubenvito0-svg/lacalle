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
import { BUILD, ROAD, WALK, GRID, VIS, BUILDINGS, TREES, BENCHES, PROPS, FOUNTAINS, LAMPS, STOPS, WINDOW_SPARKLES } from "../data/map.js";
import { hourOf, daylightAt, goldenAt, sunAt } from "../sim/clock.js";
import { SCENE_PROPS } from "../data/scenes.js";
import { activeCars, interactables } from "../sim/world.js";
import { playerZone } from "../sim/player.js";
import { getStash } from "../sim/stashes.js";
import { createHomeSigns3D } from "./homeSigns.js";
import { listingById } from "../data/properties.js";
import { hitsMap, tileAt } from "../sim/map.js";
import { STREET, interiorOf, areaOfEntity } from "../sim/areas.js";
import { drawBuilding } from "./mapLayer.js";
import { createChunkCache, CHUNK } from "./groundChunks.js";
import { buildInterior3D } from "./interior3d.js";
import { shade } from "./util.js";
import { HUD_H, jobGuide } from "./overlay.js";
import { visionCones, paintCone } from "./vision.js";
import { GANGS } from "../data/gangs.js";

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
  return L;
}

/* ===================================================================== */

export function createRenderer3D(glCanvas, overlayCanvas, overlay) {
  let CW = overlayCanvas.width, CH = overlayCanvas.height;   // cambian con resize()
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));   // más de 1.5 apenas se nota y cuesta mucha GPU
  renderer.setSize(CW, CH, false);
  renderer.shadowMap.enabled = true;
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
  scene.add(sun, sun.target);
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
  const poolMat = glowMat(0xffa850), haloMat = glowMat(0xffd08a);
  const poolGeo = new THREE.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2);
  const haloGeo = new THREE.PlaneGeometry(1.1, 1.1);
  const LAMP_LIGHTS = Array.from({ length: 4 }, () => {   // cada luz cuesta en TODOS los píxeles, aunque esté apagada
    const l = new THREE.PointLight(0xffb866, 0, 6, 1.6);
    scene.add(l);
    return l;
  });
  const tmpColor = new THREE.Color();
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
    poolMat.visible = haloMat.visible = dark > 0.02;
    poolMat.opacity = 0.5 * dark; haloMat.opacity = 0.8 * dark;
    if (dark < 0.05) { for (const l of LAMP_LIGHTS) l.intensity = 0; return; }
    const d2 = l => (l.x - camTarget.x) ** 2 + (l.y - camTarget.z) ** 2;
    const near = LAMPS.filter(l => Math.abs(l.x - camTarget.x) < 22 && Math.abs(l.y - camTarget.z) < 18)
      .sort((a, b) => d2(a) - d2(b));
    const N = LAMP_LIGHTS.length;
    const limit = near.length > N ? Math.sqrt(d2(near[N])) : Infinity;
    LAMP_LIGHTS.forEach((L, i) => {
      const l = near[i];
      if (!l) { L.intensity = 0; return; }
      L.position.set(l.x + (l.ax || 0) * 0.55, 2.3, l.y + (l.az || 0) * 0.55);
      const fade = Math.min(1, Math.max(0, (limit - Math.sqrt(d2(l))) / 4));
      L.intensity = 5 * dark * fade;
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

  function makeBuilding(b, group, disposables, keys) {
    if (b.core) return makeCoreBuilding(b, group, disposables);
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

    // Naranjos: tres mallas instanciadas por trozo (troncos, copas y naranjas)
    const trees = TREES.filter(([i, j]) => inChunk(i, j));
    if (trees.length) {
      const trunks = new THREE.InstancedMesh(trunkGeo, mat("#6b5040"), trees.length);
      // copa hecha de varias bolas de follaje, cada una con su tono de verde
      const LOBES = [[0, 0, 0, 1.15], [0.28, -0.08, 0.12, 0.85], [-0.26, -0.05, 0.16, 0.8], [0.05, 0.18, -0.2, 0.8], [-0.1, 0.22, 0.2, 0.7]];
      const canopies = new THREE.InstancedMesh(canopyGeo, mat("#ffffff", { flatShading: true, roughness: 0.85 }), trees.length * LOBES.length);
      const leaf = new THREE.Color();
      const oranges = new THREE.InstancedMesh(orangeGeo, mat("#f08a24"), trees.length * 8);
      trees.forEach(([i, j], n) => {
        dummy.position.set(i + 0.5, 0.55, j + 0.5); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        trunks.setMatrixAt(n, dummy.matrix);
        const rot = hash(i, j) * 6, cs = Math.cos(rot), sn = Math.sin(rot);
        LOBES.forEach(([ox, oy, oz, sc], k) => {
          dummy.position.set(i + 0.5 + ox * cs - oz * sn, 1.45 + oy, j + 0.5 + ox * sn + oz * cs);
          dummy.scale.set(sc, sc * 0.85, sc); dummy.rotation.set(0, rot + k, 0); dummy.updateMatrix();
          canopies.setMatrixAt(n * LOBES.length + k, dummy.matrix);
          canopies.setColorAt(n * LOBES.length + k, leaf.setHSL(0.28 + hash(i + k, j) * 0.05, 0.6, 0.11 + hash(k, i + j) * 0.05 + oy * 0.12));
        });
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        for (let k = 0; k < 8; k++) {
          const a = hash(i + k, j) * Math.PI * 2, e = (hash(k, i + j) - 0.3) * 1.2;
          dummy.position.set(i + 0.5 + Math.cos(a) * Math.cos(e) * 0.6, 1.45 + Math.sin(e) * 0.5, j + 0.5 + Math.sin(a) * Math.cos(e) * 0.6);
          dummy.updateMatrix();
          oranges.setMatrixAt(n * 8 + k, dummy.matrix);
        }
      });
      for (const m of [trunks, canopies]) { m.castShadow = true; m.receiveShadow = true; }
      group.add(trunks, canopies, oranges);
      disposables.push(trunks, canopies, oranges);
    }

    // Farolas: poste, brazo (dos en las medianas) y luminaria
    const lamps = LAMPS.filter(l => inChunk(Math.floor(l.x), Math.floor(l.y)));
    if (lamps.length) {
      const arms = lamps.reduce((s, l) => s + (l.double ? 2 : 1), 0);
      const poles = new THREE.InstancedMesh(poleGeo, mat("#2e2e30"), lamps.length);
      const armM = new THREE.InstancedMesh(armGeo, mat("#2e2e30"), arms);
      // farol de tipo fernandino: sombrerete oscuro, cristal cálido y pie más grueso
      const heads = new THREE.InstancedMesh(headGeo, mat("#2e2e30", { roughness: 0.5, metalness: 0.5 }), arms);
      const glass = new THREE.InstancedMesh(lanternGeo, mat("#fff0c0", { emissive: "#ffcf7a", emissiveIntensity: 0.5, roughness: 0.2 }), arms);
      const bases = new THREE.InstancedMesh(poleBaseGeo, mat("#2e2e30", { roughness: 0.5, metalness: 0.5 }), lamps.length);
      const pools = new THREE.InstancedMesh(poolGeo, poolMat, arms), haloM = new THREE.InstancedMesh(haloGeo, haloMat, arms);
      pools.renderOrder = haloM.renderOrder = 2;
      let a = 0;
      lamps.forEach((l, n) => {
        dummy.position.set(l.x, 1.35, l.y); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        poles.setMatrixAt(n, dummy.matrix);
        dummy.position.set(l.x, 0.2, l.y); dummy.updateMatrix();
        bases.setMatrixAt(n, dummy.matrix);
        for (const sgn of l.double ? [1, -1] : [1]) {
          const ax = l.ax * sgn, az = l.az * sgn;
          dummy.rotation.y = Math.atan2(ax, az);
          dummy.position.set(l.x + ax * 0.27, 2.62, l.y + az * 0.27); dummy.updateMatrix();
          armM.setMatrixAt(a, dummy.matrix);
          dummy.position.set(l.x + ax * 0.55, 2.62, l.y + az * 0.55); dummy.updateMatrix();
          heads.setMatrixAt(a, dummy.matrix);
          dummy.position.y = 2.47; dummy.updateMatrix();
          glass.setMatrixAt(a, dummy.matrix);
          dummy.rotation.set(-TILT, 0, 0); dummy.updateMatrix();   // el halo mira a la cámara (inclinación fija)
          haloM.setMatrixAt(a, dummy.matrix);
          dummy.rotation.set(0, 0, 0); dummy.position.set(l.x + ax * 0.55, 0.04, l.y + az * 0.55); dummy.updateMatrix();
          pools.setMatrixAt(a, dummy.matrix);
          a++;
        }
        dummy.rotation.set(0, 0, 0);
      });
      poles.castShadow = heads.castShadow = bases.castShadow = true;
      group.add(poles, armM, heads, glass, bases, pools, haloM);
      disposables.push(poles, armM, heads, glass, bases, pools, haloM);
    }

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
    for (const s of STOPS) {
      if (!inChunk(s.x, s.y)) continue;
      const g = new THREE.Group();
      const glass = new THREE.MeshStandardMaterial({ color: "#a9c9d6", transparent: true, opacity: 0.45 });
      disposables.push(glass);
      add(new THREE.Mesh(stopRoof, mat("#4a4f56")), g).position.set(0, 2.2, 0);
      add(new THREE.Mesh(stopGlass, glass), g, false).position.set(0, 1.15, -0.3);
      for (const px of [-0.92, 0.92]) add(new THREE.Mesh(stopPost, mat("#4a4f56")), g).position.set(px, 1.1, -0.3);
      add(new THREE.Mesh(stopBench, mat("#6a6f76")), g).position.set(0, 0.42, -0.15);
      add(new THREE.Mesh(stopSign, mat("#c43b3b")), g).position.set(0.95, 2.45, 0.2);
      // centrada en las dos casillas de acera, de espaldas a los edificios
      if (s.axis === "h") { g.position.set(s.x + 1, 0, s.y + 0.5); g.rotation.y = s.dir < 0 ? 0 : Math.PI; }
      else { g.position.set(s.x + 0.5, 0, s.y + 1); g.rotation.y = s.dir < 0 ? -Math.PI / 2 : Math.PI / 2; }
      group.add(g);
    }

    // Mobiliario
    for (const p of PROPS) {
      if (!inChunk(p.x, p.y)) continue;
      const cx = p.x + p.w / 2, cz = p.y + p.h / 2;
      if (p.type === "kiosk") {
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
  const sharedGeos = new Set([benchSeat, benchBack, benchLeg, binBig, binSmall, signGeo, trunkGeo, canopyGeo, orangeGeo,
    tankGeo, acGeo, antennaGeo, chimneyGeo, skyGeo, poleGeo, armGeo, headGeo, lanternGeo, poleBaseGeo, awningGeo, umbrellaGeo,
    stopRoof, stopGlass, stopPost, stopBench, stopSign, bollardGeo, chairSeat, chairBack, chairLeg, boxGeo, railGeo]);

  function disposeChunk(c) {
    const x = c.extra;
    if (!x) return;
    pending.delete(x);
    scene.remove(x.group);
    for (const d of x.disposables) d.dispose();
    for (const bd of x.blds) if (bd.fadeMats) bd.fadeMats.forEach(m => m.dispose());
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
  const shoeGeo = new THREE.BoxGeometry(0.08, 0.05, 0.14); shoeGeo.translate(0, -0.315, 0.025);
  const armGeo2 = new THREE.CylinderGeometry(0.042, 0.035, 0.27, 8); armGeo2.translate(0, -0.135, 0);
  const handGeo = new THREE.SphereGeometry(0.038, 8, 6); handGeo.translate(0, -0.29, 0);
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
        const sm = add(new THREE.Mesh(legGeo, pants), shin); sm.scale.y = (hipY - 0.04) / 0.3;
        add(new THREE.Mesh(shoeGeo, mat(look.shoes)), shin, false).position.y = -(hipY - 0.04) + 0.3;
        leg.add(shin);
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
    for (const x of [...legs, ...arms]) bake(x, () => true);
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

  function animatePerson(a, e, moved, talking) {
    const U = a.obj.userData, { body, head, face, legs, arms, rest, look } = U;
    a.seed = a.seed ?? hash(a.x * 0.37, a.y * 0.11) * 100;
    const T = time + a.seed;
    // --- andar ---
    const goal = U.sit ? 0 : Math.min(1, moved / 2.2);   // px por fotograma ≈ velocidad
    a.amp = (a.amp || 0) + (goal - (a.amp || 0)) * 0.2;
    a.phase = (a.phase || 0) + moved * 0.05;
    const sw = Math.sin(a.phase) * 0.55 * a.amp, idle = 1 - a.amp;
    // pose base (se rehace cada fotograma)
    body.rotation.set(rest.bodyRx, 0, 0);
    body.position.y = 0;
    head.rotation.set(rest.headRx, 0, 0);
    arms.forEach((arm, i) => { arm.rotation.set(rest.armRx[i], 0, rest.armRz[i]); });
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
      if (act.type === "flee") {   // corre: brazos doblados y cara de susto
        arms[0].rotation.x = -sw * 1.3 - 0.3; arms[1].rotation.x = sw * 1.3 - 0.3;
        body.rotation.x += 0.15 * a.amp;
        expr = "surprised";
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

  function syncActor(key, e, color, ring, visible, faceX, faceY, bob = 0) {
    let a = actors.get(key);
    // Se ha levantado de la silla (o vuelve a sentarse) tras un roce: se rehace el muñeco (sim/brawl.js)
    if (a && !!a.obj.userData.sit !== !!e.sit) { scene.remove(a.obj); actors.delete(key); a = null; }
    if (!a) {
      if (!visible || !nearCam(e)) return;          // no se crea hasta que hace falta
      a = { obj: makePerson(color, ring, looksFor(key, e), { sit: e.sit, dog: e.dog, cart: e.cart, cop: e.kind === "cop" || e.role === "guardia" }), x: e.x, y: e.y }; actors.set(key, a);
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
  const glassMat = () => mat("#1e2a36", { roughness: 0.15, metalness: 0.6 });
  function makeCar(c) {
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
    return { obj: g, lights };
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
    head: e => { const s = project(e.x, e.y, e.kind === "stash" || e.kind === "spot" ? 0.5 : e.kind === "door" || e.kind === "exit" ? 1.6 : e.sit ? 1.0 : 1.1); s.y -= 10; return s; },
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
  function syncWorld(world, p, area) {
    curWorld = world; curPlayer = p;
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
      const lk = (q.look ? ":" + Object.values(q.look).join("") : "") + (gang ? ":" + q.gang : "");   // si cambia el aspecto, se rehace el muñeco
      syncActor(`player:${q.id}${lk}`, q, gang ? gang.colors.shirt : (q.look && q.look.shirt) || (me ? "#1fd6c4" : "#d6a21f"), me ? "#1fd6c4" : "#d6a21f", here(q),
        q.fx || q.fy ? q.fx : 0, q.fx || q.fy ? q.fy : 1);
    }
    for (const [key, a] of actors) if (!a.seen) { scene.remove(a.obj); actors.delete(key); }

    const blink = Math.floor(time * 4) % 2;
    for (const c of world.cars) {
      const show = street && !(c.hidden > 0) && nearCam(c);
      let k = cars.get(c.id);
      if (!k) { if (!show) continue; k = makeCar(c); cars.set(c.id, k); }
      k.obj.visible = show;
      if (!show) continue;
      k.obj.position.set(u(c.x), 0, u(c.y));
      k.obj.rotation.y = c.axis === "h" ? (c.dir > 0 ? 0 : Math.PI) : (c.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      if (k.lights) {
        k.lights[0].material.color.set(blink ? "#4d8dff" : "#ffffff");
        k.lights[1].material.color.set(blink ? "#ffffff" : "#4d8dff");
      }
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
      const s = getStash(world, pt.id, p.id);
      const m = stashMarkFor(pt);
      m.visible = here(pt);
      m.material.color.set(!s ? "#6b6359" : s.suspicion >= 50 ? "#ff6b6b" : s.suspicion >= 20 ? "#ffb04d" : "#8fbf6a");
    }
    updateHomeSigns(world, p, pt => here(pt) && nearCam(pt, 40), id => (listingById(id) || { sign: {} }).sign.side);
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
      return best ? best.id : null;
    },
  };
}
