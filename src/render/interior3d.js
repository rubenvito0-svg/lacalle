/* =====================================================================
   INTERIORES EN 3D
   Monta la estancia de un local como un grupo de Three.js: suelo (con la
   misma textura que el 2D), paredes en "corte" (la del sur baja, para ver
   dentro desde la cámara cenital), muebles, y una luz con el tono del local.
   1 casilla = 1 metro; x del interior = X, y del interior = Z.
   ===================================================================== */
import { T } from "../config.js";
import { hash } from "../util.js";
import { ITEM_LOOK } from "../data/interiors.js";
import { drawInteriorFloor } from "./interior2d.js";
import { shade } from "./util.js";
import { decorVenue } from "./ocio3d.js";

const WALL_H = 2.6, FRONT_H = 0.3, WALL_T = 0.3;
const GOODS = ["#d45a3a", "#e0c04a", "#5a9a4a", "#4a7ac9", "#e8e8e8", "#a05ac9", "#d48a3a"];

// THREE: el módulo; tools: { mat, canvasTexture }
export function buildInterior3D(THREE, I, tools) {
  const { mat, canvasTexture } = tools;
  const group = new THREE.Group();
  const disposables = [];
  const own = (o) => { disposables.push(o); return o; };
  const box = (w, h, d, material, x, y, z, shadows = true) => {
    const m = new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), material);
    m.position.set(x, y, z);
    if (shadows) { m.castShadow = true; m.receiveShadow = true; }
    group.add(m);
    return m;
  };

  // Suelo
  const c = document.createElement("canvas");
  c.width = I.w * T * 2; c.height = I.h * T * 2;
  drawInteriorFloor(c.getContext("2d"), I, 2);
  // solo la parte de dentro de las paredes (el borde de casillas es muro)
  const tex = own(canvasTexture(c));
  tex.repeat.set((I.w - 2) / I.w, (I.h - 2) / I.h);
  tex.offset.set(1 / I.w, 1 / I.h);
  const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(I.w - 2, I.h - 2)), own(new THREE.MeshStandardMaterial({ map: tex })));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(I.w / 2, 0, I.h / 2);
  floor.receiveShadow = true;
  group.add(floor);

  // Paredes: finas, por la cara interior de la fila/columna de borde
  const wallMat = mat(I.wall), wallDark = mat(shade(I.wall, -0.18)), plinth = mat(shade(I.wall, -0.45));
  const inW = I.w - 2, inH = I.h - 2;
  box(inW + 2 * WALL_T, WALL_H, WALL_T, wallMat, I.w / 2, WALL_H / 2, 1 - WALL_T / 2);                 // norte
  box(WALL_T, WALL_H, inH, wallDark, 1 - WALL_T / 2, WALL_H / 2, I.h / 2);                              // oeste
  box(WALL_T, WALL_H, inH, wallDark, I.w - 1 + WALL_T / 2, WALL_H / 2, I.h / 2);                        // este
  box(inW + 2 * WALL_T, 0.12, 0.05, plinth, I.w / 2, 0.06, 1 + 0.02, false);                             // zócalo
  // sur: muro bajo con el hueco de la puerta
  const [dx] = I.door, zS = I.h - 1 + WALL_T / 2;
  const leftW = dx - 1 + WALL_T, rightW = I.w - 1 - (dx + 1) + WALL_T;
  if (leftW > 0) box(leftW, FRONT_H, WALL_T, wallDark, 1 - WALL_T + leftW / 2, FRONT_H / 2, zS);
  if (rightW > 0) box(rightW, FRONT_H, WALL_T, wallDark, dx + 1 + rightW / 2, FRONT_H / 2, zS);
  // felpudo de luz en la salida
  const exit = new THREE.Mesh(own(new THREE.PlaneGeometry(0.9, 0.5)), new THREE.MeshBasicMaterial({ color: "#f0dcae" }));
  own(exit.material);
  exit.rotation.x = -Math.PI / 2; exit.position.set(dx + 0.5, 0.01, I.h - 1 + 0.25);
  group.add(exit);

  // Muebles
  for (const it of I.items) buildItem(THREE, group, it, box, mat, own, I.items);

  // La luz del local la pone el render (una sola luz fija en la escena, para no
  // recompilar materiales al entrar y salir): aquí solo se dice dónde y de qué tono.
  const light = { color: I.light, x: I.w / 2, y: WALL_H + 0.4, z: I.h / 2 + 0.5, range: Math.max(I.w, I.h) * 1.6 };
  // Pubs, coctelerías y discotecas: neón, pista, bola de espejos... (render/ocio3d.js)
  const venue = I.venue ? decorVenue(THREE, I, { group, own, mat, canvasTexture }) : null;
  return { group, disposables, light, tick: venue ? venue.tick : null };
}

function buildItem(THREE, group, it, box, mat, own, items = []) {
  const L = ITEM_LOOK[it.t];
  if (!L || L.shape === "flat") return;               // las alfombras ya van en el suelo
  const inWall = it.y < 1;                            // pegado a la pared norte
  const x = it.x + it.w / 2;
  let z = it.y + it.h / 2, d = it.h;
  if (inWall) { d = 0.16; z = 1 + d / 2; }
  const base = L.onTop != null ? L.onTop : (L.wall != null && L.wall > 0 ? L.wall : 0);
  const h = L.h;

  if (L.shape === "cyl") {
    const r = Math.min(it.w, it.h) / 2 * (L.size || 0.8);
    const m = new THREE.Mesh(own(new THREE.CylinderGeometry(r, r * 0.9, h, 16)), [mat(L.color), mat(L.top), mat(L.color)]);
    m.position.set(x, base + h / 2, z); m.castShadow = true; m.receiveShadow = true;
    group.add(m);
    if (it.t === "plant") {
      const leaves = new THREE.Mesh(own(new THREE.IcosahedronGeometry(r * 1.3, 0)), mat("#3e7a35", { flatShading: true }));
      leaves.position.set(x, base + h + r * 0.8, z); leaves.castShadow = true;
      group.add(leaves);
    }
    if (it.t === "table") {   // mesa de bar: pie fino y tablero
      m.scale.set(1, 0.06, 1); m.position.y = h;
      box(0.06, h, 0.06, mat("#4a4a4a"), x, h / 2, z);
    }
    return;
  }

  // Rejas del calabozo (data/jail.js): barrotes finos con un larguero arriba y otro abajo
  if (L.bars) {
    const iron = mat(L.color, { metalness: 0.6, roughness: 0.4 });
    const horiz = it.w >= it.h, len = horiz ? it.w : it.h;
    for (const yy of [0.08, h - 0.05]) box(horiz ? len : 0.06, 0.07, horiz ? 0.06 : len, iron, x, yy, z);
    for (let k = 0.1; k < len; k += 0.2) {
      const bx = horiz ? it.x + k : x, bz = horiz ? z : it.y + k;
      box(0.035, h, 0.035, iron, bx, h / 2, bz, false);
    }
    return;
  }

  // Silla: asiento a 0.45, cuatro patas y respaldo en el lado contrario a la mesa más cercana
  if (it.t === "chair") {
    const cz = it.y + it.h / 2;
    let best = null, bd = 9;
    for (const o of items) if (o.t === "table") {
      const d2 = Math.hypot(o.x + o.w / 2 - x, o.y + o.h / 2 - cz);
      if (d2 < bd) { bd = d2; best = o; }
    }
    const wood = mat(L.color), seatM = mat(L.top);
    box(0.38, 0.04, 0.38, seatM, x, 0.45, cz);
    for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) box(0.04, 0.44, 0.04, wood, x + lx, 0.22, cz + lz, false);
    let ax = 0, az = 1;   // sin mesa: respaldo al sur
    if (best) {
      const tx = best.x + best.w / 2 - x, tz = best.y + best.h / 2 - cz;
      if (Math.abs(tx) > Math.abs(tz)) { ax = -Math.sign(tx); az = 0; } else { ax = 0; az = -Math.sign(tz); }
    }
    box(ax ? 0.04 : 0.38, 0.42, az ? 0.04 : 0.38, wood, x + ax * 0.17, 0.68, cz + az * 0.17);
    return;
  }

  // Bancos (de iglesia, de espera) y sofás: asiento bajo y respaldo al sur (la gente mira al norte)
  if (it.t === "pew" || it.t === "sofa") {
    const seat = mat(L.top), back = mat(L.color);
    box(it.w, 0.1, it.h * 0.55, seat, x, 0.4, it.y + it.h * 0.45);
    box(it.w, 0.8, 0.08, back, x, 0.4, it.y + it.h * 0.78);
    for (const lx of [it.x + 0.1, it.x + it.w - 0.1]) box(0.08, 0.4, it.h * 0.55, back, lx, 0.2, it.y + it.h * 0.45);
    return;
  }

  // Caja con tapa de otro color y, si tiene, frente (pantalla, cristal, puerta del horno...)
  const side = mat(L.color), top = mat(L.top), front = L.front ? mat(L.front, L.glow ? { emissive: L.front, emissiveIntensity: 0.5 } : {}) : side;
  const sw = L.size ? Math.min(it.w, L.size) : it.w, sd = L.size ? Math.min(d, L.size) : d;
  const m = new THREE.Mesh(own(new THREE.BoxGeometry(sw, h, sd)), [side, side, top, side, front, side]);
  m.position.set(x, base + h / 2, z);
  m.castShadow = true; m.receiveShadow = true;
  group.add(m);

  if (L.steps) {             // escalera: peldaños que suben hacia el norte
    m.visible = false;
    const n = 6;
    for (let k = 0; k < n; k++) box(it.w, (k + 1) * (h / n), it.h / n, k % 2 ? side : top, x, (k + 1) * (h / n) / 2, it.y + it.h - (k + 0.5) * it.h / n);
  }
  if (L.goods) {             // género: cajitas de colores encima o en las baldas
    const n = Math.max(3, Math.round(it.w * 3));
    for (let k = 0; k < n; k++) {
      const gx = it.x + 0.15 + hash(k, it.seed * 1000) * (it.w - 0.3);
      const level = h > 1.2 ? 0.45 + Math.floor(hash(it.seed * 77, k) * 3) * 0.5 : h + 0.07;
      const gz = h > 1.2 ? z + sd / 2 + 0.05 : z + (hash(k * 3, it.seed * 50) - 0.5) * sd * 0.7;
      box(0.16, 0.14, 0.12, mat(GOODS[Math.floor(hash(k, it.seed * 999) * GOODS.length)]), gx, base + level, gz, false);
    }
  }
  if (L.awning) {            // puesto de mercado: toldo a rayas sobre postes
    for (const px of [it.x + 0.05, it.x + it.w - 0.05]) box(0.05, 1.9, 0.05, mat("#5a4a3a"), px, 0.95, it.y + 0.05);
    const aw = box(it.w + 0.2, 0.05, 0.8, mat(hash(it.seed, 3) < 0.5 ? "#b5452f" : "#2f7d4f"), x, 1.95, it.y + 0.3);
    aw.rotation.x = 0.2;
  }
  if (it.t === "moto") {     // ruedas
    for (const wx of [it.x + 0.25, it.x + it.w - 0.25]) {
      const w = new THREE.Mesh(own(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 14)), mat("#1d1d1d"));
      w.rotation.x = Math.PI / 2; w.position.set(wx, 0.28, z); group.add(w);
    }
    m.scale.y = 0.6; m.position.y = 0.55;
  }
  if (it.t === "forklift") box(0.1, 2.2, 0.1, mat("#3a3a3a"), x, 1.1, it.y + 0.05);
}
