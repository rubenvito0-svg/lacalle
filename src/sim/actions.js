/* =====================================================================
   ACCIONES: la ÚNICA puerta de entrada para cambiar el mundo desde fuera.
   El cliente (teclado, ratón, y en el futuro la red) manda objetos simples:
     { type: "move", dx, dy }          dirección deseada (-1, 0, 1)
     { type: "interact" }              usar lo más cercano
     { type: "interact", targetId }    usar una entidad concreta (clic)
     { type: "choose", index }         elegir opción del diálogo abierto
     { type: "closeDialog" }           cerrar un diálogo sin opciones
     { type: "look", name?, look }     nombre y aspecto del personaje (menú "Crear personaje")
   La simulación valida todo (distancias, que exista el diálogo...), así que
   un servidor puede ejecutar este mismo código y fiarse de sus resultados.
   ===================================================================== */
import { INTERACT_R } from "../config.js";
import { dist } from "../util.js";
import { entityById, isInteractable, addFloat } from "./world.js";
import { afterDialog, closeDialog } from "./dialog.js";
import { interact } from "./interact.js";
import { sameArea, reachDist } from "./areas.js";
import { JOB_OPTIONS } from "./jobs.js";
import { STREET_OPTIONS } from "./street.js";
import { STASH_OPTIONS } from "./stashes.js";
import { TRADE_OPTIONS } from "./trade.js";
import { HUSTLE_OPTIONS } from "./hustle.js";

const OPTIONS = {
  none: () => {},
  ...JOB_OPTIONS,
  ...STREET_OPTIONS,
  ...STASH_OPTIONS,
  ...TRADE_OPTIONS,
  ...HUSTLE_OPTIONS,
};

export function dispatch(world, playerId, action) {
  const p = world.players[playerId];
  if (!p || !action || p.status !== "playing") return;

  switch (action.type) {
    case "move":
      p.move.dx = Math.sign(Number(action.dx) || 0);
      p.move.dy = Math.sign(Number(action.dy) || 0);
      return;

    case "interact": {
      if (p.dialog) return;
      if (action.targetId == null) {
        const t = p.nearId && entityById(world, p.nearId);
        if (t && isInteractable(t) && sameArea(t, p) && reachDist(p, t) <= INTERACT_R) interact(world, p, t);
        return;
      }
      const t = entityById(world, action.targetId);
      if (!t || !isInteractable(t) || !sameArea(t, p)) return;   // solo lo que está en tu misma zona
      if (reachDist(p, t) <= INTERACT_R + 12) interact(world, p, t);
      else addFloat(world, p, -24, "Acércate más", "#ddd");
      return;
    }

    case "choose": {
      const d = p.dialog;
      if (!d || !d.options) return;
      const o = d.options[action.index];
      if (!o) return;
      p.dialog = null;
      (OPTIONS[o.act] || OPTIONS.none)(world, p, { ...(d.ctx || {}), ...(o.args || {}) });   // puede abrir otro diálogo
      afterDialog(p);
      return;
    }

    case "closeDialog":
      if (p.dialog && !p.dialog.options) closeDialog(p);
      return;

    case "look": {
      // Solo colores "#rrggbb" y un nombre corto: el servidor no se fía de lo que llegue
      const look = {};
      for (const k of ["shirt", "skin", "hair", "pants"]) {
        const c = action.look && action.look[k];
        if (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)) look[k] = c.toLowerCase();
      }
      p.look = look;
      if (typeof action.name === "string" && !world.online) {
        const name = action.name.replace(/[^\p{L}\p{N} ._'-]/gu, "").trim().slice(0, 16);
        if (name) p.name = name;
      }
      return;
    }
  }
}
