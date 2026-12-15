/* =====================================================================
   INTERIORES EN 3D
   Monta la estancia de un local como un grupo de Three.js: suelo (con la
   misma textura que el 2D), pared del fondo pintada (zócalo, cuadros,
   carteles... ver interiorWalls.js), paredes en "corte" (la del sur baja,
   para ver dentro desde la cámara), muebles con detalle y lámparas.
   1 casilla = 1 metro; x del interior = X, y del interior = Z.

   Los muebles se montan con piezas sencillas (cajas, cilindros, bolas) que
   se agrupan por material en InstancedMesh: un bar entero son unas pocas
   decenas de llamadas de dibujo, aunque tenga cientos de botellas.
   ===================================================================== */
import { T } from "../config.js";
import { hash } from "../util.js";
import { ITEM_LOOK, roomLamps } from "../data/interiors.js";
import { drawInteriorFloor } from "./interior2d.js";
import { paintBackWall, WALL_H, WALL_T } from "./interiorWalls.js";
import { shade } from "./util.js";
import { decorVenue } from "./ocio3d.js";

const FRONT_H = 0.3;
const GOODS = ["#d45a3a", "#e0c04a", "#5a9a4a", "#4a7ac9", "#e8e8e8", "#a05ac9", "#d48a3a", "#3aa0a0", "#c9302c", "#f2e6c9"];
// Género según el local: cajas de farmacia, botes del súper, libros...
const GOODS_BY_KIND = {
  farmacia: ["#f4f4f4", "#e8f2f4", "#3f9a5a", "#4a7ac9", "#f4f4f4", "#e0c04a", "#c9302c"],
  estanc:   ["#f4f4f4", "#c9302c", "#1d1d1d", "#d4a52a", "#2a4fa0", "#e8e8e8"],
  bazar:    ["#e0559b", "#3fc1c9", "#f2d14b", "#7ad44a", "#e0782a", "#a05ac9", "#ffffff", "#c9302c"],
  hogar:    ["#8a2a2a", "#2a4a6a", "#3a5a3a", "#d9c9a8", "#5a3a5a", "#c9a04a", "#2a2a2a"],
};
const BOTTLES = ["#2f6a3a", "#7a4a1a", "#d9e6e0", "#3a2a1a", "#a0601a", "#1a3a2a", "#c9c0a0", "#6a1a2a"];
const FRUIT = ["#f0902a", "#c9302c", "#7ab03a", "#f2d14b", "#5a2a4a", "#e0602a"];
// Fondo de los muebles pegados a la pared del fondo (metros)
const WALL_D = { fridge: 0.65, oven: 0.6, shelf: 0.45, bookshelf: 0.4, bottles: 0.28, tools: 0.1, tv: 0.08, screen: 0.08,
  mirror: 0.05, lift: 0.12, flatdoor: 0.08, mailbox: 0.25, washer: 0.6, kitchen: 0.6 };

// THREE: el módulo; tools: { mat, canvasTexture }
export function buildInterior3D(THREE, I, tools) {
  const { mat, canvasTexture } = tools;
  const group = new THREE.Group();
  const disposables = [];
  const own = (o) => { disposables.push(o); return o; };
  const K = createKit(THREE, group, own, mat);

  // Suelo
  const c = document.createElement("canvas");
  c.width = I.w * T * 2; c.height = I.h * T * 2;
  drawInteriorFloor(c.getContext("2d"), I, 2);
  // solo la parte de dentro de las paredes (el borde de casillas es muro)
  const tex = own(canvasTexture(c));
  tex.repeat.set((I.w - 2) / I.w, (I.h - 2) / I.h);
  tex.offset.set(1 / I.w, 1 / I.h);
  const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(I.w - 2, I.h - 2)), own(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 })));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(I.w / 2, 0, I.h / 2);
  floor.receiveShadow = true;
  group.add(floor);

  // Pared del fondo: pintada con su zócalo y sus adornos
  const inW = I.w - 2, inH = I.h - 2;
  const wc = document.createElement("canvas");
  const PXM = 64;
  wc.width = Math.round((inW + 2 * WALL_T) * PXM); wc.height = Math.round(WALL_H * PXM);
  paintBackWall(wc.getContext("2d"), I, PXM);
  const backTex = own(canvasTexture(wc));
  const backMat = own(new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.9 }));
  const wallMat = mat(I.wall), wallDark = mat(shade(I.wall, -0.18)), cap = mat(shade(I.wall, -0.55));
  const north = new THREE.Mesh(own(new THREE.BoxGeometry(inW + 2 * WALL_T, WALL_H, WALL_T)), [wallDark, wallDark, cap, wallDark, backMat, wallDark]);
  north.position.set(I.w / 2, WALL_H / 2, 1 - WALL_T / 2);
  north.receiveShadow = true; north.castShadow = true;
  group.add(north);
  K.box(WALL_T, WALL_H, inH, wallDark, 1 - WALL_T / 2, WALL_H / 2, I.h / 2);                        // oeste
  K.box(WALL_T, WALL_H, inH, wallDark, I.w - 1 + WALL_T / 2, WALL_H / 2, I.h / 2);                  // este
  // remate oscuro arriba de los muros cortados (se lee mejor la planta)
  K.box(WALL_T + 0.02, 0.03, inH + 2 * WALL_T, cap, 1 - WALL_T / 2, WALL_H + 0.015, I.h / 2, { shadow: false });
  K.box(WALL_T + 0.02, 0.03, inH + 2 * WALL_T, cap, I.w - 1 + WALL_T / 2, WALL_H + 0.015, I.h / 2, { shadow: false });
  // rodapié de las paredes de los lados
  const plinth = mat(shade(I.wall, -0.45));
  K.box(0.03, 0.1, inH, plinth, 1 + 0.015, 0.05, I.h / 2, { shadow: false });
  K.box(0.03, 0.1, inH, plinth, I.w - 1 - 0.015, 0.05, I.h / 2, { shadow: false });
  // sur: muro bajo con el hueco de la puerta
  const [dx] = I.door, zS = I.h - 1 + WALL_T / 2;
  const leftW = dx - 1 + WALL_T, rightW = I.w - 1 - (dx + 1) + WALL_T;
  if (leftW > 0) { K.box(leftW, FRONT_H, WALL_T, wallDark, 1 - WALL_T + leftW / 2, FRONT_H / 2, zS); K.box(leftW, 0.03, WALL_T + 0.02, cap, 1 - WALL_T + leftW / 2, FRONT_H + 0.015, zS, { shadow: false }); }
  if (rightW > 0) { K.box(rightW, FRONT_H, WALL_T, wallDark, dx + 1 + rightW / 2, FRONT_H / 2, zS); K.box(rightW, 0.03, WALL_T + 0.02, cap, dx + 1 + rightW / 2, FRONT_H + 0.015, zS, { shadow: false }); }
  // marco de la puerta y felpudo de luz en la salida
  K.box(0.08, FRONT_H + 0.1, WALL_T + 0.04, plinth, dx + 0.04, (FRONT_H + 0.1) / 2, zS);
  K.box(0.08, FRONT_H + 0.1, WALL_T + 0.04, plinth, dx + 0.96, (FRONT_H + 0.1) / 2, zS);
  const exit = new THREE.Mesh(own(new THREE.PlaneGeometry(0.9, 0.5)), own(new THREE.MeshBasicMaterial({ color: "#f0dcae" })));
  exit.rotation.x = -Math.PI / 2; exit.position.set(dx + 0.5, 0.01, I.h - 1 + 0.25);
  group.add(exit);
  K.box(0.8, 0.015, 0.5, "#5a4a3a", dx + 0.5, 0.008, I.h - 1.35, { shadow: false });   // felpudo de dentro

  // Muebles
  const ctx = { THREE, I, K, mat, own, group };
  for (const it of I.items) buildItem(ctx, it);

  // Lámparas: la pieza, su charco de luz en el suelo y un halo. Las luces de verdad (hasta 4)
  // las pone el render en las posiciones que se devuelven en "lamps".
  const lamps = roomLamps(I);
  const glow = own(glowTexture(THREE));
  const pools = [];
  for (const L of lamps) {
    buildLamp(ctx, L);
    const pr = L.hang ? 2.6 : 2.0;
    const pool = new THREE.Mesh(own(new THREE.PlaneGeometry(pr * 2, pr * 2)),
      own(new THREE.MeshBasicMaterial({ map: glow, color: L.color, transparent: true, opacity: L.type === "neon" ? 0.35 : L.type === "fluor" ? 0.08 : 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(L.x, 0.02, L.hang ? L.z : L.z + 0.9);
    group.add(pool); pools.push(pool);
    const halo = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: glow, color: L.color, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
    halo.scale.setScalar(L.type === "araña" ? 1.6 : 0.9);
    halo.position.set(L.x, L.hang ? L.y - 0.2 : L.y, L.hang ? L.z : L.z + 0.1);
    group.add(halo);
  }
  K.flush();

  // Luces de verdad: como mucho 4, repartidas (si hay más lámparas se escogen separadas)
  const step = Math.max(1, lamps.length / 4);
  const real = [];
  for (let k = 0; k < Math.min(4, lamps.length); k++) {
    const L = lamps[Math.floor(k * step)];
    real.push({ color: L.color, x: L.x, y: L.hang ? L.y - 0.35 : L.y, z: L.hang ? L.z : L.z + 0.4, range: L.hang ? 6.5 : 5, power: L.type === "fluor" ? 1.6 : L.type === "neon" ? 5 : 3 });
  }

  // La luz general del local la pone el render (una sola luz fija en la escena, para no
  // recompilar materiales al entrar y salir): aquí solo se dice dónde y de qué tono.
  const light = { color: I.light, x: I.w / 2, y: WALL_H + 0.4, z: I.h / 2 + 0.5, range: Math.max(I.w, I.h) * 1.6 };
  // Pubs, coctelerías y discotecas: neón, pista, bola de espejos... (render/ocio3d.js)
  const venue = I.venue ? decorVenue(THREE, I, { group, own, mat, canvasTexture }) : null;
  return { group, disposables, light, lamps: real, tick: venue ? venue.tick : null };
}

/* ---------- Piezas instanciadas ---------- */
function createKit(THREE, group, own, mat) {
  const geos = new Map(), batches = new Map();
  const dummy = new THREE.Object3D();
  const geo = (k, make) => { let g = geos.get(k); if (!g) { g = own(make()); geos.set(k, g); } return g; };
  const M = (c, extra) => (typeof c === "string" ? mat(c, extra || {}) : c);
  function add(gk, make, material, shadow, x, y, z, sx, sy, sz, o) {
    const key = `${gk}|${material.uuid}|${shadow}`;
    let b = batches.get(key);
    if (!b) { b = { g: geo(gk, make), m: material, shadow, list: [] }; batches.set(key, b); }
    dummy.position.set(x, y, z);
    dummy.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    b.list.push(dummy.matrix.clone());
  }
  return {
    M,
    box(w, h, d, c, x, y, z, o = {}) {
      add("box", () => new THREE.BoxGeometry(1, 1, 1), M(c, o.m), o.shadow !== false && w * h * d > 0.003, x, y, z, w, h, d, o);
    },
    cyl(r, h, c, x, y, z, o = {}) {
      const t = o.taper == null ? 1 : o.taper, seg = o.seg || 14;
      add(`cyl${t}:${seg}`, () => new THREE.CylinderGeometry(t, 1, 1, seg), M(c, o.m), o.shadow !== false && r * r * h > 0.002, x, y, z, r, h, r, o);
    },
    ball(r, c, x, y, z, o = {}) {
      add("ball", () => new THREE.SphereGeometry(1, 12, 8), M(c, o.m), o.shadow !== false && r > 0.08, x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), o);
    },
    leaf(r, c, x, y, z, o = {}) {
      add("ico", () => new THREE.IcosahedronGeometry(1, 0), M(c, { flatShading: true }), true, x, y, z, r, r * (o.sy || 1), r, o);
    },
    flush() {
      for (const b of batches.values()) {
        const m = new THREE.InstancedMesh(b.g, b.m, b.list.length);
        b.list.forEach((mx, i) => m.setMatrixAt(i, mx));
        m.instanceMatrix.needsUpdate = true;
        m.castShadow = b.shadow; m.receiveShadow = true;
        m.computeBoundingSphere();
        own(m); group.add(m);
      }
      batches.clear();
    },
  };
}

function glowTexture(THREE) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.3, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const glowMat = (mat, color, k = 1.2) => mat(color, { emissive: color, emissiveIntensity: k });
const glass = (mat, color = "#cfe8f0", op = 0.28) => mat(color, { transparent: true, opacity: op, roughness: 0.05, metalness: 0.1, depthWrite: false });
const metal = (mat, color = "#c9ccd0") => mat(color, { metalness: 0.7, roughness: 0.3 });

/* ---------- Lámparas ---------- */
function buildLamp({ K, mat, I }, L) {
  const bulb = glowMat(mat, L.color, 2.2);
  const { x, y, z } = L;
  switch (L.type) {
    case "colgante": {       // cable y pantalla esmaltada
      const shadeC = { bar: "#2f5f4a", mercat: "#e8e8e8", forn: "#c9b8a0", estanc: "#6a3a22" }[I.kind] || "#2a2a2a";
      K.box(0.015, 3.4 - y, 0.015, "#1a1a1a", x, (3.4 + y) / 2, z, { shadow: false });
      K.cyl(0.17, 0.16, shadeC, x, y - 0.05, z, { taper: 0.25, shadow: false });
      K.ball(0.06, bulb, x, y - 0.14, z, { shadow: false });
      break;
    }
    case "bombilla": {       // bombilla de obra con platillo de chapa
      K.box(0.012, 3.4 - y, 0.012, "#1a1a1a", x, (3.4 + y) / 2, z, { shadow: false });
      K.cyl(0.26, 0.06, metal(mat, "#7a7e82"), x, y - 0.02, z, { taper: 0.3, shadow: false });
      K.ball(0.06, bulb, x, y - 0.1, z, { shadow: false });
      break;
    }
    case "fluor": {          // tubo fluorescente colgado de dos cables
      for (const d of [-0.5, 0.5]) K.box(0.01, 3.4 - y, 0.01, "#3a3a3a", x + d, (3.4 + y) / 2, z, { shadow: false });
      K.box(1.3, 0.06, 0.16, "#e8eaec", x, y + 0.03, z, { shadow: false });
      K.box(1.22, 0.04, 0.1, glowMat(mat, L.color, 1.8), x, y - 0.01, z, { shadow: false });
      break;
    }
    case "araña": {          // lámpara de araña: aro dorado con velitas
      const gold = metal(mat, "#c9a45a");
      K.box(0.015, 3.6 - y, 0.015, gold, x, (3.6 + y) / 2, z, { shadow: false });
      K.cyl(0.05, 0.35, gold, x, y - 0.1, z, { shadow: false });
      K.cyl(0.42, 0.03, gold, x, y - 0.25, z, { shadow: false, seg: 18 });
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, cx = x + Math.cos(a) * 0.42, cz = z + Math.sin(a) * 0.42;
        K.cyl(0.02, 0.1, "#f4efe4", cx, y - 0.18, cz, { shadow: false, seg: 6 });
        K.ball(0.035, bulb, cx, y - 0.1, cz, { shadow: false, sy: 1.5 });
      }
      break;
    }
    case "aplique": {        // aplique de pared
      K.box(0.12, 0.18, 0.04, metal(mat, "#b08a3a"), x, y, z - 0.08, { shadow: false });
      K.cyl(0.11, 0.16, glowMat(mat, L.color, 1.4), x, y + 0.08, z, { taper: 1.4, shadow: false, m: undefined });
      break;
    }
    case "neon": {           // tubos de neón en la pared (o en el techo)
      const c2 = "#3fc1c9";
      if (L.hang) {
        K.box(1.6, 0.04, 0.04, glowMat(mat, L.color, 2.5), x, y, z, { shadow: false });
        K.box(1.6, 0.04, 0.04, glowMat(mat, c2, 2.5), x, y, z + 0.25, { shadow: false });
        for (const d of [-0.7, 0.7]) K.box(0.01, 3.4 - y, 0.01, "#2a2a2a", x + d, (3.4 + y) / 2, z + 0.12, { shadow: false });
      } else {
        K.box(1.1, 0.04, 0.04, glowMat(mat, L.color, 2.5), x, y + 0.25, z - 0.06, { shadow: false });
        K.box(0.04, 0.5, 0.04, glowMat(mat, c2, 2.5), x - 0.6, y, z - 0.06, { shadow: false });
      }
      break;
    }
  }
}

/* ---------- Orientación: hacia dónde mira el frente de un mueble ----------
   S: hacia la cámara (lo normal). W/E: pegado a la pared este/oeste, mira al centro.
   D: góndola en medio de la tienda, con género por los dos lados. */
function facing(it, I) {
  const touchE = it.x + it.w >= I.w - 1.01, touchW = it.x <= 1.01, touchN = it.y <= 1.01;
  const stacked = I.items.some(o => o !== it && o.t === it.t && Math.abs(o.x - it.x) < 0.01 && Math.abs(o.y - (it.y + it.h)) < 0.05);
  if (it.w <= 1.05 && (it.h > it.w + 0.1 || stacked || it.y >= 1.5)) {
    if (touchE) return "W";
    if (touchW) return "E";
  }
  if (!touchN && !touchE && !touchW && it.w >= 2 && it.h <= 1.05 && (it.t === "shelf" || it.t === "bookshelf")) return "D";
  return "S";
}

/* Marco local de un mueble: u a lo largo, v desde la parte de atrás hacia delante, y altura.
   box(u, v, y, lu, lv, ly, color): caja centrada en (u, v, y) del marco. */
function frameOf(ctx, it, f, depth) {
  const { I, K } = ctx;
  const wallItem = it.y < 1;
  if (f === "W" || f === "E") {
    const xb = f === "W" ? it.x + it.w : it.x, s = f === "W" ? -1 : 1;
    return { len: it.h, depth, f,
      at: (u, v) => [xb + s * v, it.y + u],
      box: (u, v, y, lu, lv, ly, c, o) => K.box(lv, ly, lu, c, xb + s * v, y, it.y + u, o) };
  }
  const zb = wallItem ? 1 : f === "D" ? it.y + it.h / 2 : it.y + Math.max(0, it.h - depth);
  return { len: it.w, depth, f,
    at: (u, v) => [it.x + u, zb + v],
    box: (u, v, y, lu, lv, ly, c, o) => K.box(lu, ly, lv, c, it.x + u, y, zb + v, o) };
}

// Fila de género en una balda: cajitas, botes y botellas de colores, apretadas
function goodsRow(ctx, F, y, v0, v1, seed, palette, opts = {}) {
  const { K } = ctx;
  let u = 0.06, k = 0;
  const maxH = opts.maxH || 0.3;
  while (u < F.len - 0.08) {
    const r = hash(seed * 31 + k, 97), r2 = hash(k * 7 + 3, seed * 13);
    const lu = opts.books ? 0.03 + r * 0.04 : 0.07 + r * 0.1;
    if (u + lu > F.len - 0.05) break;
    const ly = (opts.books ? 0.6 : 0.35) * maxH + r2 * maxH * (opts.books ? 0.4 : 0.65), lv = Math.min(v1 - v0, 0.1 + r2 * 0.12);
    const c = palette[Math.floor(hash(k, seed * 999) * palette.length)];
    if (r2 < 0.08 && !opts.full) { u += lu + 0.03; k++; continue; }   // hueco
    if (!opts.books && r < 0.25) { const [wx, wz] = F.at(u + lu / 2, v1 - lv / 2); K.cyl(lu * 0.45, ly, c, wx, y + ly / 2, wz, { shadow: false, seg: 8 }); }
    else F.box(u + lu / 2, v1 - lv / 2, y + ly / 2, lu, lv, ly, c, { shadow: false });
    u += lu + 0.01; k++;
  }
}

/* ---------- Muebles ---------- */
function buildItem(ctx, it) {
  const { I, K, mat } = ctx;
  const L = ITEM_LOOK[it.t];
  if (!L || L.shape === "flat") return;               // las alfombras van pintadas en el suelo
  const cx = it.x + it.w / 2, cz = it.y + it.h / 2;
  const B = BUILDERS[it.t];
  if (B) { B(ctx, it, L, cx, cz); return; }
  genericItem(ctx, it, L, cx, cz);
}

// Lo de siempre: caja con tapa de otro color y, si tiene, frente (pantalla, puerta...)
function genericItem(ctx, it, L, cx, cz) {
  const { K, mat, THREE, own, group } = ctx;
  if (L.shape === "cyl") {
    const r = Math.min(it.w, it.h) / 2 * (L.size || 0.8);
    const base = L.onTop || 0;
    K.cyl(r, L.h, L.color, cx, base + L.h / 2, cz);
    K.cyl(r * 0.98, 0.02, L.top, cx, base + L.h + 0.01, cz, { shadow: false });
    return;
  }
  const inWall = it.y < 1;
  const d = inWall ? (WALL_D[it.t] || 0.16) : it.h;
  const z = inWall ? 1 + d / 2 : cz;
  const base = L.onTop != null ? L.onTop : (L.wall != null && L.wall > 0 ? L.wall : 0);
  const sw = L.size ? Math.min(it.w, L.size) : it.w, sd = L.size ? Math.min(d, L.size) : d;
  K.box(sw, L.h, sd, L.color, cx, base + L.h / 2, z);
  K.box(sw * 0.96, 0.02, sd * 0.96, L.top, cx, base + L.h + 0.01, z, { shadow: false });
  if (L.front) K.box(sw * 0.86, L.h * 0.7, 0.02, L.glow ? glowMat(mat, L.front, 0.6) : L.front, cx, base + L.h * 0.55, z + sd / 2 + 0.011, { shadow: false });
  if (L.goods) {
    for (let k = 0; k < Math.max(3, Math.round(it.w * 4)); k++) {
      const gx = it.x + 0.15 + hash(k, it.seed * 1000) * (it.w - 0.3), gz = z + (hash(k * 3, it.seed * 50) - 0.5) * sd * 0.7;
      K.box(0.16, 0.14, 0.12, GOODS[Math.floor(hash(k, it.seed * 999) * GOODS.length)], gx, base + L.h + 0.07, gz, { shadow: false });
    }
  }
}

const BUILDERS = {
  // Estantería: montantes, trasera, baldas y género apretado (por los dos lados si es góndola)
  shelf(ctx, it, L) { shelfLike(ctx, it, L, false); },
  bookshelf(ctx, it, L) { shelfLike(ctx, it, L, true); },

  // Mostrador / barra: encimera que sobresale, frontal con listones y zócalo oscuro
  counter(ctx, it, L, cx, cz) {
    const { K, I } = ctx;
    const isBar = I.kind === "bar" || I.kind === "mercat";
    const front = shade(L.color, -0.12);
    K.box(it.w - 0.04, 0.92, it.h - 0.1, L.color, cx, 0.46, cz + 0.02);
    K.box(it.w + 0.06, 0.06, it.h + 0.08, L.top, cx, 0.95, cz + 0.02);                       // encimera
    K.box(it.w - 0.04, 0.1, 0.02, shade(L.color, -0.45), cx, 0.05, it.y + it.h - 0.07, { shadow: false });   // zócalo
    const n = Math.max(2, Math.round(it.w / (isBar ? 0.35 : 0.6)));
    for (let k = 1; k < n; k++) K.box(0.02, 0.75, 0.015, front, it.x + k * it.w / n, 0.5, it.y + it.h - 0.07, { shadow: false });
    if (isBar) {
      K.box(it.w - 0.1, 0.03, 0.03, metal(ctx.mat, "#c9a45a"), cx, 0.25, it.y + it.h + 0.04, { shadow: false });   // reposapiés de latón
      for (let k = 0; k < it.w / 1.2; k++) {   // vasos y platillos sobre la barra
        const gx = it.x + 0.4 + hash(k, it.seed * 33) * (it.w - 0.8);
        K.cyl(0.035, 0.1, glass(ctx.mat, "#e8f0f0", 0.5), gx, 1.03, cz + 0.2, { shadow: false, seg: 8 });
      }
    }
  },

  // Vitrina: mueble bajo, urna de cristal y lo que se vende dentro iluminado
  glass(ctx, it, L, cx, cz) {
    const { K, I, mat } = ctx;
    K.box(it.w, 0.55, it.h, L.color, cx, 0.275, cz);
    K.box(it.w - 0.06, 0.02, it.h - 0.06, glowMat(mat, "#fff4dc", 0.5), cx, 0.56, cz, { shadow: false });
    K.box(it.w - 0.04, 0.42, it.h - 0.04, glass(mat, "#dff0f4", 0.12), cx, 0.78, cz, { shadow: false });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(0.025, 0.44, 0.025, metal(mat), cx + sx * (it.w / 2 - 0.02), 0.78, cz + sz * (it.h / 2 - 0.02), { shadow: false });
    for (const sz of [-1, 1]) K.box(it.w, 0.025, 0.025, metal(mat), cx, 1.0, cz + sz * (it.h / 2 - 0.02), { shadow: false });
    const kind = I.kind;
    const n = Math.round(it.w * (kind === "joyeria" || kind === "compro" ? 7 : 4));
    for (let k = 0; k < n; k++) {
      const gx = it.x + 0.12 + (k + 0.5) / n * (it.w - 0.24), gz = cz + (hash(k, it.seed * 7) - 0.5) * (it.h - 0.4);
      if (kind === "forn") K.ball(0.08, ["#c98a3a", "#e0b070", "#8a5a2a", "#f0d090"][k % 4], gx, 0.62, gz, { sy: 0.55, sz: 1.4, shadow: false });
      else if (kind === "carnisseria") K.box(0.2, 0.06, 0.14, ["#b5453a", "#d46a6a", "#8a2a2a", "#e8a0a0"][k % 4], gx, 0.6, gz, { shadow: false });
      else if (kind === "joyeria" || kind === "compro") K.box(0.05, 0.03, 0.05, metal(mat, k % 3 ? "#e8c84a" : "#e0e4e8"), gx, 0.6, gz, { shadow: false });
      else K.box(0.12, 0.08, 0.1, GOODS[k % GOODS.length], gx, 0.61, gz, { shadow: false });
    }
  },

  // Nevera: armazón, fondo iluminado, baldas con latas y botellas, puerta de cristal y tirador
  fridge(ctx, it, L) {
    const { K, I, mat } = ctx;
    const f = facing(it, I), F = frameOf(ctx, it, f, Math.min(0.7, it.y < 1 ? WALL_D.fridge : (f === "S" ? it.h : it.w)));
    const H = L.h, d = F.depth;
    F.box(F.len / 2, 0.02, H / 2, F.len, 0.04, H, L.color);                                        // trasera
    for (const u of [0.025, F.len - 0.025]) F.box(u, d / 2, H / 2, 0.05, d, H, L.color);            // costados
    F.box(F.len / 2, d / 2, H - 0.08, F.len, d, 0.16, L.color);                                     // techo
    F.box(F.len / 2, d / 2, 0.08, F.len, d, 0.16, shade(L.color, -0.25));                           // zócalo
    F.box(F.len / 2, 0.05, H / 2, F.len - 0.1, 0.01, H - 0.3, glowMat(mat, "#eaf6ff", 0.9), { shadow: false });   // fondo de luz
    const doors = Math.max(1, Math.round(F.len / 0.8));
    for (let k = 1; k <= 4; k++) {
      const y = 0.2 + k * (H - 0.35) / 5;
      F.box(F.len / 2, d / 2, y, F.len - 0.1, d - 0.08, 0.015, "#9aa4aa", { shadow: false });
      goodsRow(ctx, F, y + 0.01, 0.08, d - 0.06, it.seed * 10 + k, k % 2 ? BOTTLES : GOODS, { maxH: 0.22, full: true });
    }
    for (let k = 0; k < doors; k++) {
      const u = (k + 0.5) * F.len / doors;
      F.box(u, d - 0.01, H / 2, F.len / doors - 0.04, 0.015, H - 0.32, glass(mat, "#dff2fa", 0.2), { shadow: false });
      F.box(u + F.len / doors / 2 - 0.08, d + 0.02, H / 2, 0.025, 0.03, 0.5, metal(mat), { shadow: false });
    }
    F.box(F.len / 2, d + 0.01, H - 0.08, F.len - 0.02, 0.02, 0.14, L.front || "#3a8fd6", { shadow: false });   // cartel de arriba
  },

  // Botellero detrás de la barra: espejo, dos baldas y botellas de todas las formas
  bottles(ctx, it, L, cx) {
    const { K, mat } = ctx;
    const base = L.wall || 1.1, d = WALL_D.bottles;
    K.box(it.w, 0.9, 0.02, metal(mat, "#8a9aa0"), cx, base + 0.4, 1.01, { shadow: false });   // espejo
    for (const y of [base - 0.05, base + 0.38]) {
      K.box(it.w + 0.1, 0.04, d, shade(L.color, 0.1), cx, y, 1 + d / 2);
      let u = 0.08, k = 0;
      while (u < it.w - 0.08) {
        const r = hash(it.seed * 17 + k, y * 10 | 0), h = 0.22 + r * 0.14, rr = 0.03 + hash(k, it.seed) * 0.015;
        const c = BOTTLES[Math.floor(hash(k * 5, it.seed * 3 + y) * BOTTLES.length)];
        const bx = it.x + u, bz = 1 + 0.08 + hash(k, 77) * 0.1;
        K.cyl(rr, h * 0.7, mat(c, { roughness: 0.15, metalness: 0.2 }), bx, y + 0.02 + h * 0.35, bz, { shadow: false, seg: 8 });
        K.cyl(rr * 0.35, h * 0.3, mat(c, { roughness: 0.15, metalness: 0.2 }), bx, y + 0.02 + h * 0.85, bz, { shadow: false, seg: 6 });
        u += rr * 2 + 0.035; k++;
      }
    }
  },

  // Taburete de barra: pie cromado, aro para los pies y asiento
  stool(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.cyl(0.16, 0.03, metal(mat, "#5a5a5a"), cx, 0.015, cz, { shadow: false });
    K.cyl(0.025, L.h, metal(mat), cx, L.h / 2, cz);
    K.cyl(0.13, 0.015, metal(mat), cx, 0.25, cz, { shadow: false, seg: 12 });
    K.cyl(0.17, 0.07, L.top, cx, L.h + 0.02, cz);
  },

  // Mesa redonda de bar: pie, peana y tablero
  table(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    const r = Math.min(it.w, it.h) / 2 * (L.size || 0.8);
    K.cyl(0.2, 0.03, metal(mat, "#3a3a3a"), cx, 0.015, cz, { shadow: false });
    K.cyl(0.04, L.h, "#3a3a3a", cx, L.h / 2, cz);
    K.cyl(r, 0.04, L.top, cx, L.h, cz, { seg: 20 });
    K.cyl(r + 0.01, 0.02, shade(L.color, -0.2), cx, L.h - 0.025, cz, { seg: 20, shadow: false });
    if (hash(it.seed, 5) < 0.6) {   // algo encima: un café, una caña, un servilletero
      K.cyl(0.035, 0.09, hash(it.seed, 6) < 0.5 ? "#f4efe4" : glass(mat, "#e8c060", 0.7), cx + 0.1, L.h + 0.065, cz - 0.05, { shadow: false, seg: 8 });
      K.box(0.08, 0.08, 0.04, metal(mat), cx - 0.12, L.h + 0.06, cz + 0.05, { shadow: false });
    }
  },

  // Silla: asiento, cuatro patas y respaldo en el lado contrario a la mesa más cercana
  chair(ctx, it, L, x, cz) {
    const { K, I } = ctx;
    let best = null, bd = 9;
    for (const o of I.items) if (o.t === "table" || o.t === "desk" || o.t === "cards") {
      const d2 = Math.hypot(o.x + o.w / 2 - x, o.y + o.h / 2 - cz);
      if (d2 < bd) { bd = d2; best = o; }
    }
    K.box(0.38, 0.04, 0.38, L.top, x, 0.45, cz);
    for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) K.box(0.035, 0.44, 0.035, L.color, x + lx, 0.22, cz + lz, { shadow: false });
    let ax = 0, az = 1;
    if (best && bd < 2) {
      const tx = best.x + best.w / 2 - x, tz = best.y + best.h / 2 - cz;
      if (Math.abs(tx) > Math.abs(tz)) { ax = -Math.sign(tx); az = 0; } else { ax = 0; az = -Math.sign(tz); }
    }
    K.box(ax ? 0.035 : 0.38, 0.42, az ? 0.035 : 0.38, L.color, x + ax * 0.17, 0.68, cz + az * 0.17);
    K.box(ax ? 0.04 : 0.34, 0.1, az ? 0.04 : 0.34, L.top, x + ax * 0.17, 0.82, cz + az * 0.17, { shadow: false });
  },

  // Bancos (de iglesia, de espera) y sofás: la gente mira al norte, el respaldo va al sur
  pew(ctx, it, L, x) { bench(ctx, it, L, x, false); },
  sofa(ctx, it, L, x) { bench(ctx, it, L, x, true); },

  // Tragaperras: mueble, pantalla, rodillos, botonera y luz de arriba
  slot(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    const w = Math.min(it.w, 0.7), d = Math.min(it.h, 0.6), fz = cz + d / 2;
    K.box(w, L.h, d, L.color, cx, L.h / 2, cz);
    K.box(w - 0.1, 0.35, 0.02, glowMat(mat, L.front, 1.0), cx, 1.2, fz + 0.01, { shadow: false });
    for (let k = -1; k <= 1; k++) K.box(0.14, 0.2, 0.02, "#f4f2ea", cx + k * 0.17, 0.85, fz + 0.01, { shadow: false });
    K.box(w - 0.06, 0.06, 0.16, "#1a1a1a", cx, 0.62, fz + 0.06, { shadow: false });
    for (let k = -1; k <= 1; k++) K.box(0.08, 0.03, 0.06, glowMat(mat, ["#ff3a3a", "#ffd34d", "#3fe07a"][k + 1], 1), cx + k * 0.15, 0.66, fz + 0.08, { shadow: false });
    K.box(w, 0.1, d, glowMat(mat, L.top, 1.2), cx, L.h + 0.05, cz, { shadow: false });
    K.box(w * 0.5, 0.08, 0.1, "#2a2a2a", cx, 0.3, fz + 0.04, { shadow: false });
  },

  // Tele y pantallas: marco fino y pantalla encendida con algo de imagen
  tv(ctx, it, L, cx) { screenLike(ctx, it, L, cx); },
  screen(ctx, it, L, cx) { screenLike(ctx, it, L, cx); },

  // Horno de pan: acero, puerta con ventana encendida, bandejas
  oven(ctx, it, L, cx) {
    const { K, mat } = ctx;
    const d = WALL_D.oven, z = 1 + d / 2;
    K.box(it.w, L.h, d, metal(mat, L.color), cx, L.h / 2, z);
    for (const y of [0.45, 1.1]) {
      K.box(it.w - 0.2, 0.4, 0.02, "#2a2a2a", cx, y, 1 + d + 0.01, { shadow: false });
      K.box(it.w - 0.35, 0.28, 0.02, glowMat(mat, L.front, 1.2), cx, y, 1 + d + 0.02, { shadow: false });
      K.box(it.w - 0.3, 0.03, 0.04, metal(mat), cx, y + 0.24, 1 + d + 0.04, { shadow: false });
    }
  },

  // Caja de fruta: listones y fruta a montones
  crate(ctx, it, L, cx, cz) {
    const { K, I } = ctx;
    const h = 0.4 + (it.w > 1.5 ? 0.25 : 0);   // las dobles van en escalón
    K.box(it.w - 0.05, h, it.h - 0.05, L.color, cx, h / 2, cz);
    for (const y of [h * 0.3, h * 0.7]) K.box(it.w - 0.03, 0.05, it.h - 0.03, shade(L.color, -0.2), cx, y, cz, { shadow: false });
    const n = Math.round(it.w * it.h * 22);
    const c1 = FRUIT[Math.floor(hash(it.seed, 1) * FRUIT.length)], c2 = FRUIT[Math.floor(hash(it.seed, 2) * FRUIT.length)];
    for (let k = 0; k < n; k++) {
      const fx = it.x + 0.1 + hash(k, it.seed * 3) * (it.w - 0.2), fz = it.y + 0.1 + hash(it.seed * 5, k) * (it.h - 0.2);
      const c = it.w > 1.5 && fx > cx ? c2 : c1;
      K.ball(0.07, c, fx, h + 0.02 + hash(k, 9) * 0.05, fz, { shadow: false });
    }
    if (I.kind === "fruteria" || I.kind === "mercat") K.box(0.18, 0.1, 0.02, "#f4f2ea", it.x + 0.15, h + 0.12, it.y + it.h - 0.02, { shadow: false });   // precio
  },

  // Cabina del locutorio: tabiques, cristal, teléfono y banqueta
  booth(ctx, it, L, cx, cz) {
    const { K, I, mat } = ctx;
    const f = facing(it, I), F = frameOf(ctx, it, f, it.w);
    K.box(it.w, 0.05, it.h, L.top, cx, L.h, cz, { shadow: false });
    F.box(0.03, F.depth / 2, L.h / 2, 0.04, F.depth, L.h, L.color);
    F.box(F.len - 0.03, F.depth / 2, L.h / 2, 0.04, F.depth, L.h, L.color);
    F.box(F.len / 2, 0.05, 1.35, 0.18, 0.08, 0.26, "#2a2a2a");
    F.box(F.len / 2, 0.08, 1.15, 0.36, 0.2, 0.03, shade(L.color, -0.3), { shadow: false });
    F.box(F.len / 2, F.depth - 0.02, L.h / 2 + 0.1, F.len - 0.1, 0.02, L.h - 0.3, glass(mat, L.front, 0.3), { shadow: false });
  },

  // Lavadora: mueble blanco, ojo de buey y panel
  washer(ctx, it, L) {
    const { K, I, mat } = ctx;
    const f = facing(it, I), F = frameOf(ctx, it, f, 0.65);
    F.box(F.len / 2, F.depth / 2, L.h / 2, F.len - 0.06, F.depth, L.h, L.color);
    F.box(F.len / 2, F.depth + 0.005, L.h - 0.08, F.len - 0.1, 0.01, 0.1, "#9aa4aa", { shadow: false });
    const [x, z] = F.at(F.len / 2, F.depth + 0.01);
    const rot = f === "S" || f === "D" ? { rx: Math.PI / 2 } : { rz: Math.PI / 2 };
    K.cyl(0.25, 0.03, metal(mat, "#b8bcc0"), x, 0.42, z, { ...rot, shadow: false, seg: 18 });
    K.cyl(0.19, 0.04, glass(mat, "#5a7a9a", 0.8), x, 0.42, z, { ...rot, shadow: false, seg: 18 });
    if (hash(it.seed, 3) < 0.5) K.cyl(0.15, 0.045, ["#c9302c", "#2a4fa0", "#f2d14b", "#e8e8e8"][Math.floor(hash(it.seed, 4) * 4)], x, 0.4, z, { ...rot, shadow: false, seg: 12 });
  },

  // Sillón de barbero: pie cromado, asiento de cuero y reposabrazos
  barber(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.cyl(0.24, 0.04, metal(mat), cx, 0.02, cz, { shadow: false });
    K.cyl(0.06, 0.4, metal(mat), cx, 0.22, cz);
    K.box(0.5, 0.12, 0.5, L.color, cx, 0.46, cz);
    K.box(0.5, 0.6, 0.1, L.color, cx, 0.8, cz + 0.22);
    for (const s of [-1, 1]) K.box(0.06, 0.06, 0.42, metal(mat), cx + s * 0.25, 0.65, cz, { shadow: false });
  },

  // Espejo de pared con repisa (en la peluquería, con botes)
  mirror(ctx, it, L, cx) {
    const { K, I, mat } = ctx;
    const base = L.wall || 1.2;
    K.box(it.w, L.h + 0.08, 0.04, "#2a2a2a", cx, base + L.h / 2, 1.02, { shadow: false });
    K.box(it.w - 0.08, L.h, 0.02, mat("#cfe0ea", { metalness: 0.9, roughness: 0.08 }), cx, base + L.h / 2, 1.05, { shadow: false });
    if (I.kind === "perruqueria") {
      K.box(it.w, 0.03, 0.2, "#e8e8e8", cx, base - 0.08, 1.1);
      for (let k = 0; k < it.w * 5; k++) K.cyl(0.03, 0.12 + hash(k, 3) * 0.08, GOODS[k % GOODS.length], it.x + 0.15 + k * 0.2, base, 1.1, { shadow: false, seg: 8 });
    }
  },

  // Mesa de oficina: tablero, costados y faldón
  desk(ctx, it, L, cx, cz) {
    const { K } = ctx;
    K.box(it.w, 0.04, it.h, L.top, cx, L.h, cz);
    for (const s of [-1, 1]) K.box(0.04, L.h, it.h - 0.1, L.color, cx + s * (it.w / 2 - 0.04), L.h / 2, cz);
    K.box(it.w - 0.1, 0.4, 0.02, L.color, cx, L.h - 0.25, it.y + 0.08, { shadow: false });
    K.box(0.35, 0.03, 0.25, "#f4f4f4", cx - it.w * 0.25, L.h + 0.035, cz + 0.1, { shadow: false, ry: 0.3 });   // papeles
  },

  // Ordenador: pantalla en su pie y teclado
  computer(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    const y = L.onTop || 0.75;
    K.box(0.08, 0.02, 0.08, "#2a2a2a", cx, y + 0.01, cz - 0.05, { shadow: false });
    K.box(0.03, 0.15, 0.03, "#2a2a2a", cx, y + 0.08, cz - 0.07, { shadow: false });
    K.box(0.42, 0.28, 0.03, "#1a1a1a", cx, y + 0.28, cz - 0.05);
    K.box(0.38, 0.23, 0.01, glowMat(mat, L.front, 0.9), cx, y + 0.28, cz - 0.03, { shadow: false });
    K.box(0.34, 0.015, 0.12, "#3a3a3a", cx, y + 0.01, cz + 0.12, { shadow: false });
  },

  // Puesto del mercado: mostrador, género a montones, postes y toldo a rayas
  stall(ctx, it, L, cx, cz) {
    const { K } = ctx;
    K.box(it.w, L.h - 0.05, it.h, L.color, cx, (L.h - 0.05) / 2, cz);
    K.box(it.w + 0.06, 0.05, it.h + 0.06, L.top, cx, L.h, cz);
    const kind = Math.floor(hash(it.seed, 8) * 3);   // fruta, pescado o embutido
    const n = Math.round(it.w * 14);
    for (let k = 0; k < n; k++) {
      const gx = it.x + 0.12 + hash(k, it.seed * 3) * (it.w - 0.24), gz = it.y + 0.15 + hash(it.seed * 5, k) * (it.h - 0.3);
      if (kind === 0) K.ball(0.07, FRUIT[(k + Math.floor(gx * 2)) % FRUIT.length], gx, L.h + 0.07, gz, { shadow: false });
      else if (kind === 1) K.ball(0.05, k % 3 ? "#b8c4cc" : "#e09080", gx, L.h + 0.05, gz, { sx: 3, shadow: false, ry: hash(k, 1) * 3 });
      else K.cyl(0.05, 0.25, k % 2 ? "#8a2a2a" : "#c9905a", gx, L.h + 0.05, gz, { rz: Math.PI / 2, shadow: false, seg: 8 });
    }
    const pole = "#5a4a3a";
    for (const px of [it.x + 0.05, it.x + it.w - 0.05]) K.box(0.05, 1.95, 0.05, pole, px, 0.975, it.y + 0.05);
    const c = hash(it.seed, 3) < 0.5 ? "#b5452f" : "#2f7d4f", n2 = Math.round(it.w / 0.25);
    for (let k = 0; k < n2; k++) K.box(it.w / n2 + 0.005, 0.04, 0.85, k % 2 ? "#f1ece0" : c, it.x + (k + 0.5) * it.w / n2, 1.96, it.y + 0.28, { rx: 0.22 });
    K.box(0.6, 0.22, 0.02, "#f4f2ea", cx, 1.75, it.y + 0.7, { shadow: false, rx: 0.22 });   // cartel del puesto
  },

  // Altar: mesa de piedra con mantel, frontal dorado y cruz
  altar(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.box(it.w, L.h, it.h * 0.8, L.color, cx, L.h / 2, cz);
    K.box(it.w + 0.06, 0.03, it.h * 0.8 + 0.06, "#ffffff", cx, L.h + 0.015, cz, { shadow: false });
    K.box(it.w * 0.6, 0.5, 0.02, metal(mat, "#c9a45a"), cx, 0.55, cz + it.h * 0.4 + 0.01, { shadow: false });
    K.box(0.05, 0.5, 0.05, metal(mat, "#c9a45a"), cx, L.h + 0.25, cz);
    K.box(0.25, 0.05, 0.05, metal(mat, "#c9a45a"), cx, L.h + 0.38, cz);
  },

  // Candelabro con velas encendidas
  candles(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.cyl(0.03, L.h, metal(mat, L.color), cx, L.h / 2, cz);
    K.cyl(0.12, 0.03, metal(mat, L.color), cx, 0.015, cz, { shadow: false });
    for (let k = -1; k <= 1; k++) {
      K.cyl(0.02, 0.14, "#f4efe4", cx + k * 0.1, L.h + 0.07, cz, { shadow: false, seg: 6 });
      K.ball(0.025, glowMat(mat, "#ffcf70", 2.5), cx + k * 0.1, L.h + 0.17, cz, { sy: 1.6, shadow: false });
    }
  },

  // Escalera: peldaños que suben hacia el norte y barandilla
  stairs(ctx, it, L) {
    const { K, mat } = ctx;
    const n = 7;
    for (let k = 0; k < n; k++) {
      const hh = (k + 1) * (L.h / n);
      K.box(it.w, hh, it.h / n, k % 2 ? L.color : L.top, it.x + it.w / 2, hh / 2, it.y + it.h - (k + 0.5) * it.h / n);
      K.box(it.w, 0.02, 0.03, shade(L.color, -0.4), it.x + it.w / 2, hh, it.y + it.h - k * it.h / n - 0.01, { shadow: false });
    }
    K.box(0.04, 0.04, Math.hypot(it.h, L.h), metal(mat, "#5a3a22"), it.x + 0.05, L.h / 2 + 0.85, it.y + it.h / 2, { rx: Math.atan2(L.h, it.h) });
  },

  // Ascensor: puertas de acero con junta, marco y botonera
  lift(ctx, it, L, cx) {
    const { K, mat } = ctx;
    K.box(it.w, L.h + 0.1, 0.06, shade(L.color, -0.3), cx, (L.h + 0.1) / 2, 1.03);
    K.box(it.w - 0.2, L.h - 0.05, 0.04, metal(mat, L.front), cx, (L.h - 0.05) / 2, 1.07, { shadow: false });
    K.box(0.015, L.h - 0.05, 0.05, "#3a3a3a", cx, (L.h - 0.05) / 2, 1.08, { shadow: false });
    K.box(0.12, 0.2, 0.03, "#2a2a2a", it.x + it.w + 0.15, 1.15, 1.02, { shadow: false });
    K.ball(0.025, glowMat(mat, "#ffb84a", 1.5), it.x + it.w + 0.15, 1.18, 1.04, { shadow: false });
    K.box(0.3, 0.08, 0.02, glowMat(mat, "#ff5a3a", 0.8), cx, L.h + 0.18, 1.04, { shadow: false });   // indicador de planta
  },

  // Buzones: cajetines con su ranura
  mailbox(ctx, it, L) {
    const { K, I } = ctx;
    const f = it.x <= 1.01 ? "E" : it.x + it.w >= I.w - 1.01 ? "W" : "S";
    const F = frameOf(ctx, it, f, 0.25), base = L.wall || 1.0;
    F.box(F.len / 2, 0.12, base + L.h / 2 - 0.4, F.len, 0.24, L.h, L.color);
    const cols = Math.max(2, Math.round(F.len / 0.35)), rows = 3;
    for (let j = 0; j < rows; j++) for (let k = 0; k < cols; k++) {
      const u = (k + 0.5) * F.len / cols, y = base - 0.4 + (j + 0.5) * L.h / rows;
      F.box(u, 0.25, y, F.len / cols - 0.05, 0.015, L.h / rows - 0.05, L.top, { shadow: false });
      F.box(u, 0.26, y + 0.06, 0.14, 0.01, 0.015, "#2a2a2a", { shadow: false });
    }
  },

  // Puerta de un piso: hoja, marco, pomo y placa
  flatdoor(ctx, it, L, cx) {
    const { K, mat } = ctx;
    K.box(it.w, L.h + 0.1, 0.05, shade(L.color, -0.35), cx, (L.h + 0.1) / 2, 1.02);
    K.box(it.w - 0.16, L.h, 0.04, L.color, cx, L.h / 2, 1.05);
    for (const y of [0.55, 1.4]) K.box(it.w - 0.4, 0.55, 0.01, shade(L.color, 0.12), cx, y, 1.075, { shadow: false });
    K.ball(0.035, metal(mat, "#c9a45a"), cx + it.w / 2 - 0.2, 1.0, 1.09, { shadow: false });
    K.box(0.14, 0.08, 0.01, metal(mat, "#c9a45a"), cx, 1.75, 1.08, { shadow: false });
  },

  // Planta: maceta y hojas a capas
  plant(ctx, it, L, cx, cz) {
    const { K } = ctx;
    const r = Math.min(it.w, it.h) / 2 * (L.size || 0.8);
    K.cyl(r * 0.8, 0.45, L.color, cx, 0.225, cz, { taper: 1.25 });
    K.cyl(r * 0.95, 0.02, "#3a2a1a", cx, 0.45, cz, { shadow: false });
    const greens = ["#3e7a35", "#4e8a3e", "#2f6a2f", "#5a9a45"];
    for (let k = 0; k < 6; k++) {
      const a = k * 1.1 + it.seed * 6, rr = r * (0.55 + hash(k, it.seed * 9) * 0.35);
      K.leaf(rr, greens[k % 4], cx + Math.cos(a) * r * 0.35, 0.55 + k * 0.12 + hash(k, 2) * 0.1, cz + Math.sin(a) * r * 0.35, { sy: 1.3, ry: a });
    }
  },

  // Moto en el taller: chasis, depósito, sillín, manillar y ruedas
  moto(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    for (const wx of [it.x + 0.3, it.x + it.w - 0.3]) {
      K.cyl(0.28, 0.1, "#1d1d1d", wx, 0.28, cz, { rx: Math.PI / 2, seg: 16 });
      K.cyl(0.14, 0.11, metal(mat), wx, 0.28, cz, { rx: Math.PI / 2, seg: 10, shadow: false });
    }
    K.box(it.w - 0.7, 0.18, 0.22, "#2a2a2a", cx, 0.42, cz);
    K.box(0.5, 0.26, 0.32, L.color, cx + 0.15, 0.62, cz);
    K.box(0.45, 0.08, 0.26, "#1a1a1a", cx - 0.3, 0.7, cz);
    K.box(0.05, 0.4, 0.05, metal(mat), it.x + it.w - 0.4, 0.75, cz, { rz: -0.35 });
    K.box(0.05, 0.05, 0.6, "#1a1a1a", it.x + it.w - 0.33, 0.95, cz);
    K.box(0.12, 0.1, 0.12, glowMat(mat, "#fff4c0", 0.4), it.x + it.w - 0.22, 0.85, cz, { shadow: false });
  },

  // Banco de trabajo: tablero grueso, patas, balda y cacharros encima
  workbench(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.box(it.w, 0.08, it.h - 0.1, L.top, cx, L.h - 0.04, cz);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(0.07, L.h - 0.08, 0.07, L.color, cx + sx * (it.w / 2 - 0.08), (L.h - 0.08) / 2, cz + sz * (it.h / 2 - 0.12));
    K.box(it.w - 0.1, 0.04, it.h - 0.2, L.color, cx, 0.25, cz);
    for (let k = 0; k < it.w * 2; k++) K.box(0.3, 0.18, 0.22, ["#c9302c", "#2a4fa0", "#b08a5a", "#3a3a3a"][k % 4], it.x + 0.3 + k * 0.5, 0.37, cz, { shadow: false });
    K.box(0.18, 0.14, 0.12, metal(mat, "#4a5a6a"), it.x + 0.2, L.h + 0.07, cz);   // tornillo de banco
    for (let k = 0; k < 4; k++) K.box(0.25, 0.03, 0.05, metal(mat, "#7a7e82"), it.x + 0.8 + k * 0.6, L.h + 0.015, cz + hash(k, it.seed) * 0.3 - 0.15, { shadow: false, ry: hash(it.seed, k) * 2 });
  },

  // Panel de herramientas colgado en la pared
  tools(ctx, it, L, cx) {
    const { K, mat } = ctx;
    const base = L.wall || 1.0;
    K.box(it.w, 0.9, 0.03, "#c9b48a", cx, base + 0.45, 1.02, { shadow: false });
    for (let k = 0; k < it.w * 4; k++) {
      const tx = it.x + 0.15 + k * 0.25, th = 0.2 + hash(k, it.seed) * 0.3;
      K.box(0.03, th, 0.03, metal(mat, k % 3 ? "#5a5e62" : "#c9302c"), tx, base + 0.75 - th / 2, 1.05, { shadow: false });
      K.box(0.1, 0.04, 0.03, metal(mat, "#5a5e62"), tx, base + 0.75, 1.05, { shadow: false });
    }
  },

  // Neumáticos apilados
  tires(ctx, it, L, cx, cz) {
    const { K } = ctx;
    const n = 2 + Math.floor(hash(it.seed, 2) * 3);
    for (let k = 0; k < n; k++) {
      K.cyl(0.36, 0.2, L.color, cx + (hash(k, 3) - 0.5) * 0.06, 0.1 + k * 0.21, cz, { seg: 16 });
      K.cyl(0.2, 0.205, "#3a3a3a", cx, 0.1 + k * 0.21, cz, { seg: 12, shadow: false });
    }
  },

  // Palé con cajas retractiladas
  pallet(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.box(it.w - 0.1, 0.12, it.h - 0.1, L.color, cx, 0.06, cz);
    for (let k = 0; k < 5; k++) K.box(0.1, 0.02, it.h - 0.1, shade(L.color, 0.15), it.x + 0.1 + k * (it.w - 0.3) / 4 + 0.05, 0.13, cz, { shadow: false });
    const layers = 2 + Math.floor(hash(it.seed, 4) * 2), n = 3;
    for (let j = 0; j < layers; j++) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      if (j === layers - 1 && hash(a + b * 3, it.seed * 7) < 0.3) continue;
      const bw = (it.w - 0.2) / n, bd = (it.h - 0.2) / n;
      K.box(bw - 0.03, 0.34, bd - 0.03, hash(a, b + j) < 0.5 ? "#b08a5a" : "#c09a6a", it.x + 0.1 + (a + 0.5) * bw, 0.31 + j * 0.35, it.y + 0.1 + (b + 0.5) * bd);
    }
    K.box(it.w - 0.15, layers * 0.35, it.h - 0.15, glass(mat, "#e8f0f4", 0.15), cx, 0.14 + layers * 0.35 / 2, cz, { shadow: false });   // film
  },

  // Carretilla elevadora
  forklift(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.box(it.w - 0.1, 0.7, it.h - 0.6, L.color, cx, 0.5, cz + 0.2);
    K.box(it.w - 0.2, 0.08, 0.6, "#2a2a2a", cx, 1.9, cz + 0.1);
    for (const s of [-1, 1]) K.box(0.05, 1.5, 0.05, "#2a2a2a", cx + s * (it.w / 2 - 0.12), 1.15, cz + 0.35);
    for (const s of [-1, 1]) K.box(0.08, 2.2, 0.08, "#3a3a3a", cx + s * 0.25, 1.1, it.y + 0.1);
    for (const s of [-1, 1]) K.box(0.08, 0.04, 0.7, metal(mat, "#5a5a5a"), cx + s * 0.18, 0.1, it.y - 0.1);
    K.box(0.4, 0.1, 0.35, "#1a1a1a", cx, 0.9, cz + 0.3);
    for (const [sx, sz] of [[-1, 0.3], [1, 0.3], [-1, -0.5], [1, -0.5]]) K.cyl(0.18, 0.12, "#1d1d1d", cx + sx * (it.w / 2 - 0.02), 0.18, cz + sz, { rz: Math.PI / 2, seg: 12 });
  },

  // Caja fuerte
  safe(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    const w = Math.min(it.w, 0.8), d = Math.min(it.h, 0.7), fz = cz + d / 2;
    K.box(w, L.h, d, metal(mat, L.color), cx, L.h / 2, cz);
    K.box(w - 0.1, L.h - 0.1, 0.02, metal(mat, shade(L.color, 0.08)), cx, L.h / 2, fz + 0.01, { shadow: false });
    K.cyl(0.08, 0.03, metal(mat, L.front), cx, L.h * 0.6, fz + 0.03, { rx: Math.PI / 2, shadow: false });
    K.box(0.04, 0.2, 0.04, metal(mat, "#d0d4d8"), cx + 0.22, L.h * 0.45, fz + 0.04, { shadow: false });
  },

  // Cajas de cartón apiladas con su cinta
  boxes(ctx, it, L, cx, cz) {
    const { K } = ctx;
    const n = 2 + Math.floor(hash(it.seed, 9) * 3);
    let y = 0;
    for (let k = 0; k < n; k++) {
      const s = 0.75 - k * 0.12 + hash(k, it.seed) * 0.1, h = 0.32 + hash(it.seed, k) * 0.15;
      const ox = (hash(k * 3, it.seed) - 0.5) * 0.15, oz = (hash(it.seed * 2, k) - 0.5) * 0.15, ry = (hash(k, 4) - 0.5) * 0.5;
      K.box(s * it.w, h, s * it.h, k % 2 ? L.color : shade(L.color, 0.08), cx + ox, y + h / 2, cz + oz, { ry });
      K.box(s * it.w + 0.005, 0.005, 0.06, "#d9c9a0", cx + ox, y + h + 0.002, cz + oz, { ry, shadow: false });
      y += h;
    }
  },

  // Sacos (de harina, de patatas)
  sacks(ctx, it, L, cx, cz) {
    const { K } = ctx;
    for (let k = 0; k < 4; k++) {
      const sx = it.x + 0.28 + (k % 2) * 0.44, sz = it.y + 0.3 + Math.floor(k / 2) * 0.4;
      K.ball(0.25, k % 2 ? L.color : L.top, sx, 0.2, sz, { sy: 0.85, sz: 0.75, ry: hash(k, it.seed) });
    }
    K.ball(0.24, L.top, cx, 0.52, cz, { sy: 0.8, sz: 0.7 });
  },

  // Terminal de apuestas / máquina de lotería
  terminal(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    const w = Math.min(it.w, 0.6), d = Math.min(it.h, 0.5);
    K.box(w, 0.9, d, L.color, cx, 0.45, cz);
    K.box(w, 0.5, 0.12, L.color, cx, 1.05, cz - d / 2 + 0.06);
    K.box(w - 0.08, 0.36, 0.02, glowMat(mat, L.front, 0.9), cx, 1.06, cz - d / 2 + 0.13, { shadow: false, rx: -0.25 });
    K.box(w - 0.1, 0.03, 0.2, "#1a1a1a", cx, 0.91, cz + 0.05, { shadow: false });
  },

  // Caja registradora
  register(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    const y = L.onTop || 1.0;
    K.box(0.36, 0.12, 0.32, L.color, cx, y + 0.06, cz);
    K.box(0.3, 0.06, 0.18, L.top, cx, y + 0.15, cz + 0.04, { rx: -0.3 });
    K.box(0.16, 0.09, 0.03, "#1a1a1a", cx, y + 0.24, cz - 0.1, { shadow: false });
    K.box(0.13, 0.05, 0.01, glowMat(mat, L.front, 1.2), cx, y + 0.24, cz - 0.08, { shadow: false });
  },

  // Cafetera de bar con tazas encima
  coffee(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    const y = L.onTop || 1.0;
    K.box(0.55, L.h, 0.4, metal(mat, L.color), cx, y + L.h / 2, cz);
    K.box(0.5, 0.06, 0.02, glowMat(mat, L.front, 0.5), cx, y + L.h - 0.08, cz + 0.21, { shadow: false });
    for (const s of [-1, 1]) K.cyl(0.04, 0.08, "#2a2a2a", cx + s * 0.13, y + 0.18, cz + 0.22, { shadow: false });
    for (let k = 0; k < 4; k++) K.cyl(0.035, 0.05, "#f4efe4", cx - 0.18 + k * 0.12, y + L.h + 0.025, cz, { shadow: false, seg: 8 });
  },

  // Grifos de cerveza
  taps(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    const y = L.onTop || 1.0;
    K.box(0.5, 0.06, 0.1, metal(mat, L.color), cx, y + 0.32, cz);
    for (const s of [-1, 0, 1]) {
      K.box(0.04, 0.3, 0.04, metal(mat, L.color), cx + s * 0.18, y + 0.15, cz);
      K.box(0.025, 0.12, 0.025, ["#c9302c", L.top, "#1a1a1a"][s + 1], cx + s * 0.18, y + 0.42, cz + 0.02, { shadow: false });
    }
  },

  // Báscula de la fruta
  scale(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    const y = L.onTop || 1.0;
    K.box(0.3, 0.08, 0.3, L.color, cx, y + 0.04, cz);
    K.box(0.32, 0.015, 0.28, metal(mat, L.top), cx, y + 0.09, cz, { shadow: false });
    K.box(0.18, 0.12, 0.03, "#2a2a2a", cx, y + 0.15, cz - 0.13, { shadow: false, rx: -0.3 });
    K.box(0.14, 0.05, 0.01, glowMat(mat, L.front, 1), cx, y + 0.16, cz - 0.11, { shadow: false, rx: -0.3 });
  },

  // Arcón de helados con tapa de cristal
  freezer(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.box(it.w - 0.06, L.h, it.h - 0.1, L.color, cx, L.h / 2, cz);
    K.box(it.w - 0.06, 0.12, 0.02, L.front, cx, L.h - 0.2, cz + it.h / 2 - 0.04, { shadow: false });
    for (let k = 0; k < 10; k++) K.box(0.14, 0.05, 0.1, GOODS[k % GOODS.length], it.x + 0.15 + (k % 5) * 0.16, L.h - 0.03, it.y + 0.3 + Math.floor(k / 5) * 0.3, { shadow: false });
    K.box(it.w - 0.1, 0.02, it.h - 0.14, glass(mat, L.top, 0.35), cx, L.h + 0.01, cz, { shadow: false });
  },

  // Fuente de agua de oficina
  cooler(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.box(0.32, 1.0, 0.32, L.color, cx, 0.5, cz);
    K.cyl(0.14, 0.4, glass(mat, L.top, 0.55), cx, 1.2, cz, { seg: 12, shadow: false });
    K.box(0.06, 0.05, 0.04, "#2a4fa0", cx - 0.06, 0.85, cz + 0.17, { shadow: false });
    K.box(0.06, 0.05, 0.04, "#c9302c", cx + 0.06, 0.85, cz + 0.17, { shadow: false });
  },

  // Perchero con una chaqueta colgada
  coatrack(ctx, it, L, cx, cz) {
    const { K } = ctx;
    K.cyl(0.18, 0.03, L.color, cx, 0.015, cz, { shadow: false });
    K.cyl(0.025, L.h, L.color, cx, L.h / 2, cz);
    for (let k = 0; k < 4; k++) K.box(0.18, 0.02, 0.02, L.color, cx, L.h - 0.1, cz, { ry: k * Math.PI / 4, shadow: false });
    K.box(0.32, 0.6, 0.12, ["#2a3a5a", "#6a2a2a", "#3a4a2a"][Math.floor(hash(it.seed, 2) * 3)], cx, L.h - 0.45, cz + 0.08);
  },

  // Papelera
  bin(ctx, it, L, cx, cz) {
    const { K } = ctx;
    K.cyl(0.14, L.h, L.color, cx, L.h / 2, cz, { taper: 1.15, seg: 12 });
    K.cyl(0.15, 0.02, L.top, cx, L.h, cz, { seg: 12, shadow: false });
    if (hash(it.seed, 1) < 0.6) K.ball(0.06, "#f4f2ea", cx + 0.03, L.h + 0.02, cz, { shadow: false });
  },

  // ---------- Casas (data/properties.js) ----------
  bed(ctx, it, L, cx, cz) {
    const { K } = ctx;
    K.box(it.w, 0.3, it.h, shade(L.color, -0.2), cx, 0.15, cz);
    K.box(it.w - 0.06, 0.2, it.h - 0.06, "#f4f2ea", cx, 0.4, cz);
    K.box(it.w + 0.04, 0.9, 0.06, shade(L.color, -0.3), cx, 0.45, it.y + 0.03);   // cabecero
    K.box(it.w - 0.04, 0.1, it.h * 0.62, L.color, cx, 0.52, it.y + it.h * 0.62);    // manta
    const n = it.w > 1.5 ? 2 : 1;
    for (let k = 0; k < n; k++) K.box(it.w / n - 0.2, 0.12, 0.3, L.top, it.x + (k + 0.5) * it.w / n, 0.56, it.y + 0.3, { shadow: false });
  },
  mattress(ctx, it, L, cx, cz) {
    const { K } = ctx;
    K.box(it.w - 0.05, L.h, it.h - 0.05, L.top, cx, L.h / 2, cz);
    K.box(it.w * 0.6, 0.08, it.h * 0.5, "#6a5a7a", cx + 0.1, L.h + 0.04, cz + 0.1, { ry: 0.15 });
    K.box(0.4, 0.1, 0.25, "#d9d0c0", it.x + 0.35, L.h + 0.05, cz, { shadow: false });
  },
  wardrobe(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.box(it.w, L.h, it.h - 0.2, L.color, cx, L.h / 2, cz - 0.1);
    const n = Math.max(2, Math.round(it.w / 0.5)), fz = it.y + it.h - 0.3;
    for (let k = 0; k < n; k++) {
      K.box(it.w / n - 0.02, L.h - 0.1, 0.02, L.front, it.x + (k + 0.5) * it.w / n, L.h / 2, fz + 0.01, { shadow: false });
      K.box(0.02, 0.2, 0.03, metal(mat), it.x + (k + 0.5) * it.w / n + (k % 2 ? -1 : 1) * (it.w / n / 2 - 0.06), 1.0, fz + 0.03, { shadow: false });
    }
  },
  kitchen(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.box(it.w, 0.88, it.h - 0.3, L.color, cx, 0.44, cz - 0.15);
    K.box(it.w + 0.02, 0.05, it.h - 0.28, "#5a5a5a", cx, 0.9, cz - 0.15);
    K.box(0.4, 0.02, 0.3, metal(mat), it.x + 0.3, 0.93, cz - 0.15, { shadow: false });          // fregadero
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) K.cyl(0.07, 0.01, "#1a1a1a", it.x + it.w - 0.45 + a * 0.25, 0.93, cz - 0.28 + b * 0.22, { shadow: false });
    const n = Math.max(1, Math.round(it.w / 0.6));
    for (let k = 0; k < n; k++) K.box(0.15, 0.02, 0.02, metal(mat), it.x + (k + 0.5) * it.w / n, 0.75, it.y + it.h - 0.29, { shadow: false });
  },
  billiard(ctx, it, L, cx, cz) {
    const { K } = ctx;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(0.12, 0.7, 0.12, L.color, cx + sx * (it.w / 2 - 0.15), 0.35, cz + sz * (it.h / 2 - 0.15));
    K.box(it.w, 0.12, it.h, L.color, cx, 0.78, cz);
    K.box(it.w - 0.2, 0.02, it.h - 0.2, L.top, cx, 0.85, cz, { shadow: false });
    for (let k = 0; k < 6; k++) K.ball(0.03, ["#f4f4f4", "#c9302c", "#f2d14b", "#1a1a1a", "#2a4fa0", "#2f7d4f"][k], cx - 0.4 + hash(k, 1) * 0.8, 0.89, cz - 0.3 + hash(1, k) * 0.6, { shadow: false });
  },
  lamp(ctx, it, L, cx, cz) {
    const { K, mat } = ctx;
    K.cyl(0.14, 0.03, "#2a2a2a", cx, 0.015, cz, { shadow: false });
    K.cyl(0.02, L.h, "#2a2a2a", cx, L.h / 2, cz);
    K.cyl(0.18, 0.25, glowMat(mat, L.top, 1.0), cx, L.h, cz, { taper: 0.6 });
  },
};

// Estantería (o librería): de pared, de lado o góndola de doble cara
function shelfLike(ctx, it, L, books) {
  const { I } = ctx;
  const f = facing(it, I);
  const depth = it.y < 1 ? WALL_D.shelf : Math.min(books ? 0.4 : 0.5, f === "W" || f === "E" ? it.w : it.h);
  const F = frameOf(ctx, it, f, f === "D" ? 0.3 : depth);
  const H = L.h, c = L.color, board = shade(L.top, 0.1);
  const palette = books ? GOODS_BY_KIND.hogar : GOODS_BY_KIND[I.kind] || GOODS;
  const sides = f === "D" ? [-1, 1] : [1];
  const back = f === "D" ? 0 : 0.02;
  F.box(F.len / 2, back, H / 2, F.len, 0.03, H, shade(c, -0.15));                     // trasera
  for (const u of [0.02, F.len - 0.02]) for (const s of sides) F.box(u, s * F.depth / 2, H / 2, 0.04, F.depth, H, c);   // montantes
  const levels = books ? [0.06, 0.5, 0.95, 1.4] : [0.1, 0.5, 0.9, 1.3];
  levels.forEach((y, li) => {
    for (const s of sides) {
      F.box(F.len / 2, s * F.depth / 2, y, F.len - 0.04, F.depth, 0.03, board, { shadow: false });
      // género: se coloca desde la trasera hasta el borde del frente
      const Fs = s > 0 ? F : { ...F, box: (u, v, yy, lu, lv, ly, cc, o) => F.box(u, -v, yy, lu, lv, ly, cc, o), at: (u, v) => F.at(u, -v) };
      goodsRow(ctx, Fs, y + 0.015, 0.02, F.depth - 0.02, it.seed * 100 + li * 7 + (s > 0 ? 0 : 3), palette, { maxH: books ? 0.36 : 0.3, books });
    }
  });
  F.box(F.len / 2, 0, H + 0.01, F.len, f === "D" ? F.depth * 2 : 0.04, 0.02, board, { shadow: false });
  if (f === "S") F.box(F.len / 2, F.depth / 2, H, F.len, F.depth, 0.03, c);     // las de lado, sin tapa: se ve el género desde arriba
  else if (f === "D") F.box(F.len / 2, 0, H, F.len, F.depth * 2, 0.03, c);
  if (I.kind === "super" || I.kind === "bazar") {        // etiquetas de precio en el canto
    for (const y of levels) for (const s of sides) F.box(F.len / 2, s * (F.depth + 0.005), y, F.len - 0.1, 0.01, 0.035, "#f4f2ea", { shadow: false });
  }
}

// Banco o sofá: asiento, respaldo al sur y brazos
function bench(ctx, it, L, x, soft) {
  const { K } = ctx;
  const seatZ = it.y + it.h * 0.45, sd = it.h * 0.6;
  K.box(it.w, soft ? 0.25 : 0.06, sd, soft ? L.color : L.top, x, soft ? 0.28 : 0.42, seatZ);
  if (soft) {
    const n = Math.max(1, Math.round(it.w / 0.8));
    for (let k = 0; k < n; k++) K.box(it.w / n - 0.06, 0.1, sd - 0.08, L.top, it.x + (k + 0.5) * it.w / n, 0.45, seatZ - 0.02);
    K.box(it.w, 0.75, 0.2, L.color, x, 0.45, it.y + it.h * 0.82);
    for (const lx of [it.x + 0.08, it.x + it.w - 0.08]) K.box(0.16, 0.55, sd + 0.1, L.color, lx, 0.32, seatZ + 0.03);
    K.box(0.35, 0.3, 0.12, shade(L.top, 0.2), it.x + 0.35, 0.65, it.y + it.h * 0.72, { rx: 0.2, shadow: false });   // cojín
  } else {
    K.box(it.w, 0.75, 0.06, L.color, x, 0.65, it.y + it.h * 0.78);
    for (const lx of [it.x + 0.05, it.x + it.w - 0.05]) K.box(0.06, 0.95, sd + 0.1, L.color, lx, 0.47, seatZ + 0.05);
    K.box(it.w, 0.05, 0.12, shade(L.color, -0.2), x, 0.2, it.y + it.h * 0.85);    // reclinatorio
  }
}

// Tele o pantalla de pared con imagen (partido, cuotas, mapa...)
function screenLike(ctx, it, L, cx) {
  const { K, mat } = ctx;
  const base = L.wall || 1.5, H = L.h;
  K.box(it.w, H, 0.06, "#111111", cx, base + H / 2, 1.03);
  K.box(it.w - 0.06, H - 0.06, 0.01, glowMat(mat, shade(L.front, -0.3), 0.7), cx, base + H / 2, 1.065, { shadow: false });
  if (it.t === "tv") {   // partido de fútbol: césped y marcador
    K.box(it.w - 0.1, H * 0.55, 0.01, glowMat(mat, "#3a9a4a", 0.8), cx, base + H * 0.4, 1.07, { shadow: false });
    K.box(0.2, 0.06, 0.01, glowMat(mat, "#f4f4f4", 0.9), it.x + 0.2, base + H - 0.1, 1.072, { shadow: false });
  } else {               // cuotas: filas de números
    const rows = Math.max(3, Math.round(H / 0.12));
    for (let k = 0; k < rows; k++) K.box((it.w - 0.2) * (0.5 + hash(k, it.seed) * 0.45), 0.03, 0.01, glowMat(mat, k % 2 ? "#f2d14b" : "#e8f4f0", 1), cx, base + 0.08 + k * (H - 0.12) / rows, 1.072, { shadow: false });
  }
}
