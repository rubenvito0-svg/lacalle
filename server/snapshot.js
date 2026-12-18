/* =====================================================================
   INSTANTÁNEAS: qué parte del mundo se manda a cada jugador.
   El mapa y las rutas son iguales en todos (mapgen determinista), así que
   solo viaja lo que cambia y solo lo que el jugador tiene cerca.
   Cada cliente guarda lo último que se le mandó (cache) y solo recibe las
   entidades cuyo estado ha cambiado desde entonces (delta).
   ===================================================================== */

// Colecciones del mundo que dibuja el cliente, sincronizadas por id
export const COLLECTIONS = ["npcs", "walkers", "cars", "locals", "spots", "stashPoints", "homePoints"];

// Campos que el cliente no necesita: rutas fijas (ya las tiene por el mapa) y
// temporizadores internos de la simulación que ningún render lee.
// Si un render empieza a usar alguno de estos, quítalo de aquí.
const SERVER_ONLY = new Set(["listKey", "path", "street", "idx", "step", "speed", "wait", "blockedT", "saidSorry",
  "robbedCd", "saleCd", "honkCd", "stopT", "v", "hold", "timer", "restock",
  "meetCd", "fleeAt", "fought", "seat", "pathT", "offLane", "shoutT", "crew", "dead",
  "dwell", "target", "lastStop", "ride", "temp", "busBack"]);   // autobuses (sim/bus.js)
const round = v => typeof v === "number" ? Math.round(v * 10) / 10 : v;

// Radio de interés (px del mundo). La vista son 960×720, con margen.
const VIEW_R = 900;

const nearPlayer = (e, p) => {
  const area = e.area || "street";
  if (area !== (p.area || "street")) return false;
  return Math.abs(e.x - p.x) < VIEW_R && Math.abs(e.y - p.y) < VIEW_R;
};

// Solo los campos que han cambiado desde lo último que recibió este cliente.
// cache: id → { campo: valor ya enviado (JSON) }
function diff(e, prev) {
  let out = null;
  for (const k in e) {
    if (SERVER_ONLY.has(k)) continue;
    const v = round(e[k]);
    const s = typeof v === "object" ? JSON.stringify(v) : v;
    if (prev[k] === s) continue;
    prev[k] = s;
    (out || (out = { id: e.id }))[k] = v;
  }
  return out;
}

// Lo que los demás ven de otro jugador (no su dinero ni su mochila)
const publicPlayer = q => ({
  id: q.id, name: q.name, look: q.look, area: q.area, x: q.x, y: q.y, fx: q.fx, fy: q.fy,
  move: q.move, status: q.status, dialog: q.dialog ? { speaker: q.dialog.speaker } : null,
  act: q.act || null, say: q.say || null, hp: q.hp == null ? null : Math.round(q.hp),   // peleas y bocadillos (sim/brawl.js)
  wanted: q.wanted ? q.wanted.kind : null,                                              // le persigue la Local (sim/persecucion.js)
  gang: q.gang && !q.gangHide ? q.gang : null,                                          // colores de su banda (sim/gangs.js)
  bling: q.bling || 0,                                                                  // joyas puestas (sim/consumo.js)
  off: !!q.off,                                                                         // va dentro del autobús (sim/bus.js)
  montado: q.montado || null,                                                           // en bici, patinete o ciclomotor (sim/transporte.js)
});

export function buildSnapshot(world, pid, cache) {
  const p = world.players[pid];
  if (!p) return null;
  const ents = {};
  // Autobuses de paso (sim/bus.js): aparecen y desaparecen; al cliente se le dice cuáles ya no están
  const sentTemp = cache.get("tempCars") || new Set(); cache.set("tempCars", sentTemp);
  const liveTemp = new Set(world.cars.filter(c => c.temp).map(c => c.id));
  const carsGone = [];
  for (const id of sentTemp) if (!liveTemp.has(id)) { sentTemp.delete(id); cache.delete("cars:" + id); carsGone.push(id); }
  for (const col of COLLECTIONS) {
    const out = [];
    for (const e of world[col]) {
      // Las patrullas y coches lejanos dan igual; los de cerca sí
      if (e.x == null || !nearPlayer(e, p)) continue;
      const key = col + ":" + e.id;
      let prev = cache.get(key);
      if (!prev) cache.set(key, prev = {});
      const o = diff(e, prev);
      if (!o) continue;
      if (col === "cars" && e.temp) sentTemp.add(e.id);
      out.push(o);
    }
    if (out.length) ents[col] = out;
  }
  const others = [];
  const seen = cache.get("players") || new Set();
  const now = new Set();
  for (const q of Object.values(world.players)) {
    if (q.id === pid || q.status === "offline" || q.invisible || !nearPlayer(q, p)) continue;
    now.add(q.id);
    const key = "pl:" + q.id;
    if (!seen.has(q.id)) cache.set(key, {});      // recién llegado a tu vista: se manda entero
    others.push(diff(publicPlayer(q), cache.get(key)) || { id: q.id });
  }
  cache.set("players", now);
  // Textos flotantes: solo los de tu zona y cerca de ti
  // (y lo que se dice en voz alta, sim/social.js: solo lo oye quien está cerca)
  const ev = world.events.filter(e => (e.type !== "float" && e.type !== "chat") || nearPlayer(e, p));
  // Tus escondites
  const stashes = {};
  for (const k in world.stashes) if (k.endsWith(":" + pid)) stashes[k] = world.stashes[k];

  if (!cache.has("me")) cache.set("me", {});
  const me = diff(p, cache.get("me")) || { id: pid };
  // Agentes de la Local a pie (sim/persecucion.js): aparecen y desaparecen, así que viaja la
  // lista entera de los que tienes cerca mientras haya alguno (son pocos)
  const copsNear = (world.cops || []).filter(k => nearPlayer(k, p)).map(k => {
    const o = {};
    for (const key in k) if (!SERVER_ONLY.has(key)) o[key] = round(k[key]);
    return o;
  });
  const hadCops = cache.get("cops");
  cache.set("cops", copsNear.length > 0);
  const g = cache.get("g") || {}; cache.set("g", g);
  const glob = diff({ id: "g", market: world.market, shopCd: world.shopCd, stashes, homes: world.homes || {}, hustleSpots: world.hustleSpots || [], graffiti: world.graffiti || {}, ocio: world.ocio || null,
    vehs: (world.vehs || []).filter(v => nearPlayer(v, p)).map(v => ({ id: v.id, kind: "veh", vtype: v.vtype, name: v.name, owner: v.owner, area: "street", x: round(v.x), y: round(v.y), fx: v.fx, fy: v.fy, color: v.color, locked: !!v.locked, dmg: Math.round(v.dmg || 0) })),   /* aparcados (sim/transporte.js) */
    pilota: world.pilota ? { x: round(world.pilota.x), y: round(world.pilota.y), vx: round(world.pilota.vx), vy: round(world.pilota.vy) } : null }, g) || {};   // ocio: canción de cada gramola (sim/ocio.js)

  const copsOut = copsNear.length || hadCops ? { cops: copsNear } : {};
  return { t: "snap", time: round(world.time), me, others, ents, ev, ...glob, ...copsOut, ...(carsGone.length ? { carsGone } : {}) };
}
