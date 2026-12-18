/* =====================================================================
   AYUDAS SOBRE EL ESTADO DE UN JUGADOR (solo lectura o cambios simples)
   ===================================================================== */
import { RAMON_REP, INV_CAP } from "../config.js";
import { MOCHILAS } from "../data/mochilas.js";
import { VIS } from "../data/map.js";
import { ITEMS, DAY_LENGTH, START_HOUR, isNight, TIME_DEMAND } from "../data/economy.js";
import { areaZone } from "./areas.js";

export const repTitle = p => p.rep >= 12 ? "Del barrio" : p.rep >= RAMON_REP ? "Conocido" : "Nuevo";
// Zona en la que está (una calle, una plaza... o el interior de un local)
export const playerZone = p => areaZone(p.area, p.x, p.y);

// Espacio que ocupa un inventario (mochila o escondite): cada mercancía tiene su tamaño
export const invSpace = inv => Object.keys(ITEMS).reduce((s, k) => s + (inv[k] || 0) * ITEMS[k].size, 0);
export const invTotal = p => invSpace(p.inv);
// Huecos de la mochila que lleva (data/mochilas.js); sin mochila comprada, la del cole
export const invCap = p => (MOCHILAS[p && p.mochila] || {}).cap || INV_CAP;
export const invCount = inv => Object.keys(ITEMS).reduce((s, k) => s + (inv[k] || 0), 0);

// Gravedad de lo que llevas encima (para multas)
export const invSeverity = inv => Object.keys(ITEMS).reduce((s, k) => s + (inv[k] || 0) * ITEMS[k].sev, 0);

export function listInv(inv) {
  const parts = Object.keys(ITEMS).filter(k => inv[k] > 0).map(k => `${inv[k]} de ${ITEMS[k].name.toLowerCase()}`);
  return parts.length ? parts.join(", ") : "nada";
}
export const invList = p => listInv(p.inv);

export function addHeat(p, mult = 1) {
  p.heat = Math.min(100, p.heat + VIS[playerZone(p).vis].heat * mult);
}

// El juego es abierto: ya no hay un objetivo que termine la partida.
// Se mantiene para no tocar las llamadas (trade, hustle, deals...); sirve de enganche para hitos futuros.
export function checkGoal(p) {}

// Precios: base de la mercancía × trato de esa persona × cómo está el mercado
export const buyPrice = (world, item, mult = 1) => Math.max(1, Math.round(ITEMS[item].buy * mult * world.market[item]));
export const sellPrice = (world, item, mult = 1) => Math.max(1, Math.round(ITEMS[item].sell * mult * world.market[item] * timeMult(world, item)));

// Hora del día (0-24, con decimales) a partir del reloj del mundo
export const hourOf = world => (START_HOUR + (world.time / DAY_LENGTH) * 24) % 24;
export const nightNow = world => isNight(hourOf(world));
export const timeMult = (world, item) => TIME_DEMAND[nightNow(world) ? "night" : "day"][ITEMS[item].kind] || 1;
