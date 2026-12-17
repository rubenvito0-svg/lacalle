/* =====================================================================
   PARTIDA GUARDADA (solo en modo local)
   El mundo entero es JSON (ver sim/world.js), así que guardar es
   serializarlo en localStorage. Se guarda solo cada rato, al cerrar la
   pestaña y al cambiar a otra.
   ===================================================================== */
import { dayOf } from "../sim/clock.js";
import { migrateWorld } from "../sim/world.js";
import { ensureInaki } from "../sim/inaki.js";
import { fixBusOnLoad } from "../sim/bus.js";
import { ensureTransporte } from "../sim/transporte.js";

const KEY = "lacalle.partida";
const FORMAT = 1;

export function saveGame(world, playerId) {
  if (!world || world.online || !world.players[playerId]) return false;
  try {
    const events = world.events;
    world.events = [];                       // lo pendiente de mostrar no hace falta guardarlo
    const data = JSON.stringify({ format: FORMAT, savedAt: Date.now(), playerId, world });
    world.events = events;
    localStorage.setItem(KEY, data);
    return true;
  } catch (err) {
    console.warn("No se pudo guardar la partida:", err);
    return false;
  }
}

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!s || s.format !== FORMAT || !s.world || !s.world.players || !s.world.players[s.playerId]) return null;
    return s;
  } catch { return null; }
}

// Resumen para el botón "Continuar partida" (o null si no hay)
export function savedSummary() {
  const s = read();
  if (!s) return null;
  const p = s.world.players[s.playerId];
  return { name: p.name || "Sin nombre", day: dayOf(s.world), money: Math.floor(p.money), rep: p.rep, savedAt: s.savedAt, look: p.look };
}

export function loadGame() {
  const s = read();
  if (!s) return null;
  s.world.events = [];
  const world = migrateWorld(s.world);
  fixBusOnLoad(world);
  ensureTransporte(world);   // controles de alcoholemia (sim/transporte.js)
  ensureInaki(world);    // partidas de antes de que Iñaki saliera con la moto   // guardada a medio viaje en autobús
  return { world, playerId: s.playerId };   // partidas de antes de ensanchar las calles

}

export const deleteSave = () => localStorage.removeItem(KEY);

// "hace 5 min", "hace 2 h", "hace 3 días"
export function ago(ms) {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return "ahora mismo";
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ayer" : `hace ${d} días`;
}
