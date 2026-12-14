/* =====================================================================
   LA CALLE: hurtos (tirones, mesas de terraza, escaparate)
   Las funciones talkX() abren diálogos; lo que pasa al elegir una opción
   está en STREET_OPTIONS (validado en el lado de la simulación).
   ===================================================================== */
import { INV_CAP } from "../config.js";
import { WALKER_LINES, NARRATOR } from "../data/characters.js";
import { ITEMS } from "../data/economy.js";
import { npcById, entityById, addFloat } from "./world.js";
import { invTotal, addHeat, checkGoal } from "./player.js";
import { crimeCheck, theftChance, riskLabel } from "./police.js";
import { alertPolice } from "./persecucion.js";
import { openDialog, say, speakerOf, opt } from "./dialog.js";
import { random, rand, randInt, pick } from "./random.js";
import { isInside } from "./areas.js";
import { offerOptions } from "./hustle.js";
import { TIMO } from "../data/gigs.js";

/* ---------- Utilidades de hurto ---------- */

// Añade botín respetando el espacio; devuelve texto con lo conseguido
export function addLoot(p, kind, qty) {
  const q = Math.max(0, Math.min(qty, Math.floor((INV_CAP - invTotal(p)) / ITEMS[kind].size)));
  p.inv[kind] += q;
  return q ? `+${q} ${ITEMS[kind].name.toLowerCase()}` : "No te cabe en la mochila";
}

// Hurto genérico: comprueba patrulla, tira el dado y aplica consecuencias
export function attemptTheft(world, p, { base, victim = null, mod = 0, loot, failText, onDone, crime = "hurto" }) {
  if (invTotal(p) >= INV_CAP) { addFloat(world, p, -24, "Mochila llena", "#ddd"); return; }
  if (!crimeCheck(world, p, crime)) return;
  const ch = theftChance(world, p, base, victim, mod);
  if (onDone) onDone();
  if (random(world) < ch) {
    const got = loot();
    addHeat(p, 1);
    addFloat(world, p, -26, got, "#7fe08a");
  } else {
    p.heat = Math.min(100, p.heat + 35);
    p.rep = Math.max(0, p.rep - 2);
    addFloat(world, p, -26, "¡Al ladrón!", "#ff6b6b");
    let dropped = "";
    if (invTotal(p) > 0 && random(world) < 0.35) {          // al salir corriendo se te cae algo
      const k = pick(world, Object.keys(ITEMS).filter(k => p.inv[k] > 0));
      p.inv[k]--; dropped = ` Al salir por patas se te cae 1 de ${ITEMS[k].name.toLowerCase()}.`;
    }
    openDialog(p, NARRATOR, failText + " Te has calentado y los vecinos hablan (−2 reputación)." + dropped);
    alertPolice(world, p, crime);    // alguien llama a la Local: viene una patrulla (sim/persecucion.js)
  }
}

/* ---------- Hurtos ---------- */
// (la compraventa está en trade.js)

// Lo que lleva encima un peatón: a veces una joya, a veces el móvil, a veces la cartera
function pickpocketLoot(world, p) {
  const r = random(world);
  if (r < 0.25) return addLoot(p, "joyas", 1);
  if (r < 0.7) return addLoot(p, "movil", 1);
  const cash = randInt(world, 5, 25);
  p.money += cash;
  checkGoal(p);
  return `Cartera: +${cash} €`;
}

// Timo de la estampita: más fácil con jubilados, señoras y turistas (data/gigs.js, TIMO)
const timoChance = (world, p, w) => theftChance(world, p, TIMO.base + (TIMO.easy.includes(w.name) ? TIMO.easyBonus : 0), w);

export function talkWalker(world, p, w) {
  if (w.robbedCd > 0) { say(p, w, "¡Tú otra vez! Ni te acerques."); return; }
  const ch = theftChance(world, p, 0.62, w);
  openDialog(p, speakerOf(w), pick(world, WALKER_LINES),
    [opt("Charlar…", "charla", { targetId: w.id }), ...offerOptions(world, p, w, 2), opt(`Quitarle algo (${riskLabel(ch)})`, "robWalker"),
     opt(`Timo de la estampita (${riskLabel(timoChance(world, p, w))})`, "timoWalker"), opt("Dejarlo")],
    { walkerId: w.id });
}

export function interactSpot(world, p, s) {
  const speaker = { name: s.name, color: "#bbb" };
  if (s.type === "table") {
    if (s.cd > 0) { openDialog(p, speaker, "Solo quedan un par de tazas y un servilletero."); return; }
    const ch = theftChance(world, p, 0.8, null);
    openDialog(p, speaker,
      "Alguien se ha dejado el móvil encima de la mesa mientras fuma en la puerta. Pepe anda por ahí.",
      [opt(`Llevártelo (${riskLabel(ch)})`, "robTable"), opt("Dejarlo")],
      { spotId: s.id });
  } else {
    if (s.cd > 0) { openDialog(p, speaker, "Han vaciado medio escaparate desde el último susto."); return; }
    const amparo = npcById(world, "amparo");
    const atDoor = !isInside(amparo);
    const mod = atDoor ? -0.35 : 0;
    const ch = theftChance(world, p, 0.65, amparo, mod);
    openDialog(p, speaker,
      `Pulseras y cadenas de oro fino detrás de un cristal con la cerradura floja. ` +
      (atDoor ? "Amparo está en la puerta, mirando la calle." : "Amparo está dentro atendiendo."),
      [opt(`Intentar coger algo (${riskLabel(ch)})`, "robWindow"), opt("Dejarlo")],
      { spotId: s.id, mod });
  }
}

/* ---------- Lo que pasa al elegir cada opción ---------- */
export const STREET_OPTIONS = {
  robWalker(world, p, { walkerId }) {
    const w = entityById(world, walkerId);
    if (!w) return;
    attemptTheft(world, p, {
      base: 0.62, victim: w,
      loot: () => pickpocketLoot(world, p),
      failText: `${w.name} se da cuenta y grita "¡Al ladrón!". Media calle se gira a mirarte.`,
      onDone: () => { w.robbedCd = 60; },
    });
  },

  timoWalker(world, p, { walkerId }) {
    const w = entityById(world, walkerId);
    if (!w || w.robbedCd > 0) return;
    const base = TIMO.base + (TIMO.easy.includes(w.name) ? TIMO.easyBonus : 0);
    attemptTheft(world, p, {
      base, victim: w,
      loot: () => { const c = randInt(world, TIMO.pay[0], TIMO.pay[1]); p.money += c; checkGoal(p); return `"Billetes" por estampitas: +${c} €`; },
      failText: `${w.name} se ríe en tu cara: "¿Me has visto cara de tonto? ¡Timador!". La gente de alrededor se gira.`,
      onDone: () => { w.robbedCd = TIMO.cd; },
    });
  },

  robTable(world, p, { spotId }) {
    const s = entityById(world, spotId);
    if (!s || s.cd > 0) return;
    attemptTheft(world, p, {
      base: 0.8, loot: () => addLoot(p, "movil", 1),
      failText: "Pepe te ve desde la barra: \"¡Eh! ¡Deja eso!\". La terraza entera se queda mirando.",
      onDone: () => { s.cd = rand(world, 35, 50); },
    });
  },

  robWindow(world, p, { spotId, mod }) {
    const s = entityById(world, spotId);
    if (!s || s.cd > 0) return;
    attemptTheft(world, p, {
      base: 0.65, victim: npcById(world, "amparo"), mod,
      loot: () => addLoot(p, "joyas", randInt(world, 1, 2)),
      failText: "Salta la alarma de la joyería y Amparo sale gritando. Todo el mundo se asoma a los balcones.",
      onDone: () => { s.cd = rand(world, 50, 70); },
    });
  },
};
