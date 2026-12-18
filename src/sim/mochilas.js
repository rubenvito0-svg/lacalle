/* =====================================================================
   MOCHILAS: comprar una más grande en el bazar (la Mari)
   El tamaño de la mochila de cada jugador lo da invCap (sim/player.js)
   a partir de p.mochila (data/mochilas.js). Las partidas viejas no lo
   tienen y llevan la del cole.
   ===================================================================== */
import { MOCHILAS, MOCHILA_ORDER, MOCHILA_DEFAULT, MOCHILA_VENDE, MOCHILA_SHOP } from "../data/mochilas.js";
import { npcById, addFloat } from "./world.js";
import { openDialog, speakerOf, opt } from "./dialog.js";
import { talkTrader } from "./trade.js";

export const mochilaOf = p => MOCHILAS[p.mochila] ? p.mochila : MOCHILA_DEFAULT;
export const sellsMochilas = n => !!n && MOCHILA_SHOP.has(n.id);
// Lo que te descuenta por la que llevas
const partOf = p => Math.round(MOCHILAS[mochilaOf(p)].price * MOCHILA_VENDE);
const priceFor = (p, k) => Math.max(0, MOCHILAS[k].price - partOf(p));
const better = p => MOCHILA_ORDER.filter(k => MOCHILAS[k].cap > MOCHILAS[mochilaOf(p)].cap);

function tienda(world, p, { npc }) {
  const n = npcById(world, npc);
  if (!sellsMochilas(n)) return;
  const cur = MOCHILAS[mochilaOf(p)], part = partOf(p), list = better(p);
  if (!list.length) return openDialog(p, speakerOf(n), `"¿Más grande que esa? Eso ya es una maleta, cariño. Con esa ${cur.name} (${cur.cap} huecos) vas sobrado."`, [opt("Atrás", "mochilaVolver", { npc })], { npc });
  const o = list.map(k => {
    const M = MOCHILAS[k];
    return opt(p.rep < M.rep ? `${M.name}: ${M.cap} huecos (reputación ${p.rep}/${M.rep})` : `${M.name}: ${M.cap} huecos, ${priceFor(p, k)} €${part ? " (con la tuya)" : ""}`, "mochilaComprar", { npc, k });
  });
  o.push(opt("Atrás", "mochilaVolver", { npc }));
  const text = `Tiene mochilas colgadas del techo como si fueran jamones. "Llevas una ${cur.name}, ${cur.cap} huecos.${part ? ` Por ella te descuento ${part} €.` : ""}" ` +
    list.map(k => `${MOCHILAS[k].name}: ${MOCHILAS[k].desc}`).join(" ");
  openDialog(p, speakerOf(n), text, o, { npc });
}

function comprar(world, p, { npc, k }) {
  const n = npcById(world, npc), M = MOCHILAS[k];
  if (!sellsMochilas(n) || !M || M.cap <= MOCHILAS[mochilaOf(p)].cap) return;
  const back = [opt("Atrás", "mochilaTienda", { npc })];
  if (p.rep < M.rep) return openDialog(p, speakerOf(n), `"Esa no te la vendo, que no te conozco. Con una mochila así o eres repartidor o eres otra cosa." (Te falta reputación: ${p.rep}/${M.rep}.)`, back, { npc });
  const price = priceFor(p, k);
  if (p.money < price) return openDialog(p, speakerOf(n), `"Son ${price} €, cariño. Aquí no se fía, que esto es un bazar, no un banco."`, back, { npc });
  p.money -= price;
  p.mochila = k;
  addFloat(world, p, -28, `🎒 ${M.name} (${M.cap} huecos)`, "#7fe08a");
  openDialog(p, speakerOf(n), `"Hecho. Te paso tus cosas a la nueva, que yo no miro lo que llevas, ¿eh? Ahora te caben ${M.cap}."`, [opt("Atrás", "mochilaVolver", { npc })], { npc });
}

export const MOCHILA_OPTIONS = {
  mochilaTienda: (w, p, a) => tienda(w, p, a),
  mochilaComprar: (w, p, a) => comprar(w, p, a),
  mochilaVolver: (w, p, { npc }) => { const n = npcById(w, npc); if (sellsMochilas(n)) talkTrader(w, p, n); },
};
