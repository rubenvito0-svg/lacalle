/* =====================================================================
   ESTADO DEL MUNDO
   Todo el estado de la partida está en un único objeto "world" hecho solo
   de datos (sin funciones ni referencias al canvas), para poder:
     - guardarlo/cargarlo (JSON),
     - ejecutarlo en un servidor y mandarlo a varios clientes,
     - dibujarlo con cualquier render (2D hoy, 3D mañana).
   Las entidades se referencian por id, nunca por puntero entre objetos.
   Cada entidad lleva "area": la calle ("street") o un interior ("b<n>").
   ===================================================================== */
import { T, MARKET_PERIOD, START_MONEY } from "../config.js";
import { tc } from "../util.js";
import { SPOT_DEFS, SPAWN, LOCAL_DEFS, MAP_VERSION, oPx } from "../data/map.js";
import { NPC_DEFS, WALKER_DEFS, CAR_DEFS, NARRATOR } from "../data/characters.js";
import { ITEMS, BUYERS, START_KNOWN } from "../data/economy.js";
import { STASH_DEFS, STASH_CHECK_PERIOD } from "../data/stashes.js";
import { SCENE_LOCALS, MANTA_SPOTS } from "../data/scenes.js";
import { ensureGigSpots } from "./gigs.js";
import { ensureInaki } from "./inaki.js";
import { COLGADO_GOODS } from "../data/economy.js";
import { STREET, DOORS, getInterior, buildingIndexAt, areaOf } from "../data/interiorgen.js";
import { BUS_STOPS } from "../data/bus.js";
import { SAQUE } from "../data/plaza.js";
import { makeLocal, ensureInteriorPeople } from "./areas.js";
import { rand, pick } from "./random.js";
import { openDialog } from "./dialog.js";
import { ensureHomes } from "./properties.js";
import { startMissions } from "./missions.js";
import { ensureGangs } from "./gangs.js";
import { ensureNocturnas } from "./nocturnas.js";
import { ensureOcio } from "./ocio.js";
import { ensureTransporte } from "./transporte.js";
import { movilOf } from "./movil.js";
import { TPOINTS, tpointById } from "../data/transporte.js";

export function createWorld(seed = Date.now()) {
  const world = {
    version: 3,
    mapV: MAP_VERSION, // versión del trazado (ver data/ensanche.js): las partidas viejas se recolocan al cargar
    time: 0,
    rng: seed | 0,
    players: {},      // id → estado del jugador
    events: [],       // cosas que el render debe mostrar (textos flotantes...)
    market: Object.fromEntries(Object.keys(ITEMS).map(k => [k, 1])),   // multiplicador de precio por mercancía
    marketT: MARKET_PERIOD,
    npcs: [], walkers: [], cars: [], spots: [], locals: [],
    loadedAreas: {},  // interiores en los que ya se ha creado su gente
    stashPoints: [],
    stashes: {},      // "<escondite>:<jugador>" → alijo (ver sim/stashes.js)
    stashCheckT: STASH_CHECK_PERIOD,
    hustleSpots: [],  // sitios para la manta y puertas de pisos (ver sim/hustle.js)
    fights: [],       // peleas en marcha (ver sim/brawl.js)
    cops: [],         // agentes de la Local a pie: registros y persecuciones (ver sim/persecucion.js)
    shopCd: {},       // "b<edificio>" → segundos hasta que la tienda te "olvide" (ver sim/hustle.js)
  };

  // Personajes con nombre. Los que tienen local ("home") pueden estar dentro, tras el mostrador.
  world.npcs = NPC_DEFS.map(d => {
    const n = { ...d, kind: "npc", x: tc(d.tx), y: tc(d.ty), area: STREET, lineIdx: 0, present: true };
    n.street = { x: n.x, y: n.y };
    if (d.home && d.home.bid >= 0) {
      const I = getInterior(d.home.bid);
      const [kx, ky] = I.anchors.keeper || I.anchors.back;
      n.home = { area: I.id, x: kx, y: ky, always: !!d.home.always };
      if (n.home.always) Object.assign(n, { area: I.id, x: kx, y: ky });
      else n.timer = rand(world, 4, 8);
    } else delete n.home;
    return n;
  });
  // Clientes de calle: cuántas compras les quedan antes de "ir servidos"
  for (const id in BUYERS) {
    if (BUYERS[id].fence) continue;
    const c = npcById(world, id);
    c.stock = BUYERS[id].stock; c.restock = 0;
  }

  world.walkers = WALKER_DEFS.map((d, i) => ({
    ...d, id: `walker-${i}`, kind: "walker", idx: 1, step: 1,
    x: tc(d.path[0][0]), y: tc(d.path[0][1]),
    speed: d.slow ? rand(world, 18, 24) : rand(world, 34, 52), wait: rand(world, 0, 1.5), blockedT: 0, saidSorry: false, robbedCd: 0, saleCd: 0,
  }));

  // Gente parada en la calle (bancos, terrazas, puertas, paradas...)
  world.locals = LOCAL_DEFS.map((d, i) => {
    const l = makeLocal(`local-${i}`, d.role, d.exact ? d.x * T : tc(d.x), d.exact ? d.y * T : tc(d.y), STREET, d.face || [0, 1], !!d.sit, i);
    if (d.futbol) l.futbol = true;   // los críos de la pelota (sim/plaza.js)
    return l;
  });
  // Gente de los sitios de trapicheo (aguadores, colgados...): ver data/scenes.js
  SCENE_LOCALS.forEach((d, i) => world.locals.push(makeLocal(`scene-${i}`, d.role, tc(d.x), tc(d.y), STREET, d.face, false, 5000 + i)));
  // Los colgados llevan algo "encontrado" que te venden barato
  for (const l of world.locals) if (l.role === "colgado") { l.goods = pick(world, Object.keys(COLGADO_GOODS)); l.goodsCd = 0; }

  world.pilota = { x: SAQUE.x, y: SAQUE.y, vx: 0, vy: 0, goals: 0, last: null, cd: 0, t: 0 };   // sim/plaza.js
  world.cars = CAR_DEFS.map((d, i) => ({ ...d, id: `car-${i}`, v: d.speed, stopT: 0, honkCd: 0, hidden: 0, hold: 0 }));
  ensureInaki(world);   // Iñaki y su moto azul (sim/inaki.js)

  world.hustleSpots = MANTA_SPOTS.map(d => ({ id: d.id, kind: "hspot", type: "manta", name: d.name, area: STREET, x: tc(d.tx), y: tc(d.ty) }));
  ensureGigSpots(world);   // curros de la calle (sim/gigs.js)
  world.spots = SPOT_DEFS.map(d => ({ ...d, kind: "spot", area: STREET, x: tc(d.tx), y: tc(d.ty) }));

  // Escondites: en la calle o al fondo de un interior
  world.stashPoints = STASH_DEFS.map(d => {
    const pt = { id: d.id, kind: "stash", name: d.name, area: STREET, x: d.x, y: d.y };
    if (d.inside) {
      const bid = buildingIndexAt(d.inside[0], d.inside[1]);
      if (bid >= 0) {
        const I = getInterior(bid);
        Object.assign(pt, { area: I.id, x: I.anchors.back[0], y: I.anchors.back[1] });
      }
    }
    return pt;
  });
  // La gente de los locales con escondite o con personaje dentro se crea ya
  for (const a of new Set([...world.npcs.filter(n => n.home).map(n => n.home.area), ...world.stashPoints.map(s => s.area)])) {
    if (a !== STREET) ensureInteriorPeople(world, getInterior(Number(a.slice(1))));
  }
  ensureHomes(world);   // casas en venta, sus camas y sus escondites (ver sim/properties.js)
  ensureGangs(world);   // bandas de barrio: líderes, miembros, paredes y esquinas (ver sim/gangs.js)
  ensureNocturnas(world);   // trabajadoras de la noche y el chulo (ver sim/nocturnas.js)
  ensureOcio(world);        // pubs, coctelerías y discotecas: porteros y sitios (ver sim/ocio.js)
  ensureTransporte(world);  // agentes de los controles de alcoholemia (ver sim/transporte.js)

  return world;
}

// Cada jugador tiene su propio dinero, reputación, calor, mochila y encargo.
export function addPlayer(world, id) {
  const p = {
    id, area: STREET, x: SPAWN.x, y: SPAWN.y, fx: 0, fy: 1, mapV: MAP_VERSION,
    move: { dx: 0, dy: 0 },
    money: START_MONEY, rep: 0, jobsDone: 0, heat: 0, cacheoCd: 0,
    inv: emptyInv(),
    job: null, dialog: null, status: "playing",
    nearId: null, lastTarget: null, playTime: 0,
    notices: [],      // avisos pendientes (se muestran como diálogo cuando estés libre)
    known: Object.fromEntries(START_KNOWN.map(id => [id, true])),   // contactos que conoces (salen en el mapa)
    rel: {},          // trato con cada contacto: confianza, regateo, mosqueo (ver sim/deals.js)
    debts: {},        // lo que debes a cada proveedor (fiado)
    orders: [],       // pedidos de clientes por mensaje
    orderT: 60, orderSeq: 0,
    cut: 0,           // cuántos gramos de coca de la mochila están cortados
    manta: null,      // puesto de manta montado: { spotId, t, sold }
    gig: null, delivery: null, gigStats: { fightWins: 0, raceWins: 0 }, gigBan: {},   // curros (sim/gigs.js)
    gang: null, gangRep: {},   // bandas de barrio (ver sim/gangs.js)
    bolsa: {}, efx: { alc: 0, t: {} },   // lo que llevas para tomar y lo que te has tomado (ver sim/consumo.js)
  };
  world.players[id] = p;
  openDialog(p, NARRATOR,
    `Barrio de toda la vida en València: persianas bajadas, olor a café y a contenedor. ` +
    `Llevas ${START_MONEY} € en el bolsillo. Haz recados para los vecinos o búscate la vida en la calle, ` +
    `pero ojo con la Policía Local y con quién te mira. De noche el barrio cambia: menos ojos, más fiesta.`);
  startMissions(world, p);   // la Iaia Reme te enseña el barrio (sim/missions.js)
  movilOf(p);                // un ladrillo en el bolsillo para empezar (sim/movil.js)
  return p;
}

export const emptyInv = () => Object.fromEntries(Object.keys(ITEMS).map(k => [k, 0]));

/* ---------- Búsquedas ---------- */
export const npcById = (world, id) => world.npcs.find(n => n.id === id);

export function entityById(world, id) {
  if (typeof id !== "string") return null;
  if (id.startsWith("door-")) return DOORS[Number(id.slice(5))] || null;
  if (id.startsWith("parada-")) return BUS_STOPS[Number(id.slice(7))] || null;
  if (id.startsWith("exit-")) { const I = getInterior(Number(id.slice(5))); return I ? I.exit : null; }
  if (id.startsWith("veh-")) return (world.vehs || []).find(v => v.id === id) || null;   // aparcados (sim/transporte.js)
  const tp = tpointById(id); if (tp) return tp;                                            // Valenbisi, taller, taxis...
  return world.npcs.find(n => n.id === id)
      || world.walkers.find(w => w.id === id)
      || world.locals.find(l => l.id === id)
      || world.spots.find(s => s.id === id)
      || world.stashPoints.find(s => s.id === id)
      || world.hustleSpots.find(s => s.id === id)
      || (world.homePoints || []).find(s => s.id === id)
      || (world.gangSpots || []).find(s => s.id === id)
      || world.cars.find(c => c.kind === "rider" && c.id === id)   // Iñaki en su moto (sim/inaki.js)
      || world.cars.find(c => c.model === "taxi" && !c.police && c.id === id)   // taxis (sim/transporte.js)
      || null;
}

export const isInteractable = e => e.kind !== "npc" || e.present;
const inArea = (e, area) => (e.area || STREET) === area;

// Todo lo que se puede usar con E/clic en una zona (la calle o un interior)
export function interactables(world, area = STREET) {
  const list = [
    ...world.npcs.filter(n => n.present && inArea(n, area)),
    ...world.locals.filter(l => !l.off && inArea(l, area)),   // off: fuera de su horario (sim/nocturnas.js)
    ...world.stashPoints.filter(s => inArea(s, area)),
    ...world.hustleSpots.filter(s => inArea(s, area)),
    ...(world.homePoints || []).filter(s => inArea(s, area)),
    ...(world.gangSpots || []).filter(s => inArea(s, area)),
  ];
  if (area === STREET) list.push(...world.walkers, ...world.spots, ...DOORS, ...BUS_STOPS, ...world.cars.filter(c => c.kind === "rider" && !(c.hidden > 0)),
    ...TPOINTS, ...(world.vehs || []), ...world.cars.filter(c => c.model === "taxi" && !c.police && !(c.hidden > 0) && !(c.v > 25)));   // sim/transporte.js
  else { const I = getInterior(Number(area.slice(1))); if (I) list.push(I.exit); }
  return list;
}

export const activeCars = world => world.cars.filter(c => !(c.hidden > 0));

/* ---------- Eventos para el render ---------- */
// Texto flotante sobre una entidad (jugador, NPC, coche...), dy píxeles por encima.
// Lleva su "area" para que solo lo vea quien está en la calle o en ese mismo interior.
export function addFloat(world, at, dy, text, color = "#fff") {
  world.events.push({ type: "float", x: at.x, y: at.y + dy, area: at.area || STREET, text, color });
}

export { areaOf };

/* ---------- Partidas de antes de ensanchar las calles ----------
   Con el mapa nuevo todo lo de la calle cambia de casilla (ver data/ensanche.js).
   El jugador se recoloca en su sitio equivalente; si estaba dentro de un local,
   el interior es el mismo y no se toca. */
export function migratePlayer(p, fromV = p.mapV || 1) {
  if (fromV >= MAP_VERSION) { p.mapV = MAP_VERSION; return p; }
  const move = o => { if (o && typeof o.x === "number" && typeof o.y === "number") [o.x, o.y] = oPx(o.x, o.y, T); };
  if ((p.area || STREET) === STREET) move(p);
  if (p.waypoint) move(p.waypoint);
  if (p.mission && typeof p.mission.sx === "number") [p.mission.sx, p.mission.sy] = oPx(p.mission.sx, p.mission.sy, T);
  p.wanted = null;
  p.mapV = MAP_VERSION;
  return p;
}

// Partida local guardada con un mapa viejo: el barrio se hace de nuevo (coches, gente,
// sitios...) y se le pasa lo que es tuyo: jugadores, dinero del mercado, alijos, casas...
export function migrateWorld(saved) {
  if ((saved.mapV || 1) >= MAP_VERSION) return saved;
  const fresh = createWorld(saved.rng);
  for (const k in saved) {
    if (k === "players" || k === "mapV") continue;
    const v = saved[k];
    if (Array.isArray(v) || k === "loadedAreas" || k === "noche") continue;   // posiciones: las del mapa nuevo
    fresh[k] = v;                                                              // tiempo, mercado, alijos, casas...
  }
  // los personajes conservan su estado (existencias, ánimo...) pero en su sitio nuevo
  const old = new Map((saved.npcs || []).map(n => [n.id, n]));
  fresh.npcs = fresh.npcs.map(n => {
    const o = old.get(n.id);
    if (!o) return n;
    return { ...o, x: n.x, y: n.y, tx: n.tx, ty: n.ty, street: n.street, area: n.area, home: n.home, present: n.present, path: undefined, dest: undefined };
  });
  fresh.players = {};
  for (const id in saved.players) fresh.players[id] = migratePlayer(saved.players[id], saved.mapV || 1);
  fresh.mapV = MAP_VERSION;
  return fresh;
}
