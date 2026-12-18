/* =====================================================================
   ACCIONES: la ÚNICA puerta de entrada para cambiar el mundo desde fuera.
   El cliente (teclado, ratón, y en el futuro la red) manda objetos simples:
     { type: "move", dx, dy }          dirección deseada (-1, 0, 1)
     { type: "interact" }              usar lo más cercano
     { type: "interact", targetId }    usar una entidad concreta (clic)
     { type: "choose", index }         elegir opción del diálogo abierto
     { type: "closeDialog" }           cerrar un diálogo sin opciones
     { type: "look", name?, look }     nombre y aspecto del personaje (menú "Crear personaje")
     { type: "punch" }                 pegar a quien tengas delante (tecla Espacio, ver sim/brawl.js)
     { type: "seen", what: "map" }     el jugador ha abierto el mapa (misiones, ver sim/missions.js)
     { type: "ditch" }                 tirar el género en plena persecución (tecla G, ver sim/persecucion.js)
     { type: "social" }                tratar con el jugador más cercano (tecla T, ver sim/social.js)
     { type: "chat", text }            decir algo en voz alta (Enter, ver sim/social.js)
     { type: "consume" }               tomarse algo de la bolsa o de la mochila (tecla C, ver sim/consumo.js)
     { type: "veh" }                   montarte o bajarte de la bici, el patinete o el ciclomotor (tecla B, ver sim/transporte.js)
     { type: "movil" }                 sacar el móvil (tecla Q, ver sim/movil.js)
     { type: "sms", to, text }         mandar un mensaje a otro jugador o a un grupo (online, ver sim/movil.js)
   La simulación valida todo (distancias, que exista el diálogo...), así que
   un servidor puede ejecutar este mismo código y fiarse de sus resultados.
   ===================================================================== */
import { INTERACT_R } from "../config.js";
import { dist } from "../util.js";
import { entityById, isInteractable, addFloat } from "./world.js";
import { afterDialog, closeDialog } from "./dialog.js";
import { interact } from "./interact.js";
import { sameArea, reachDist } from "./areas.js";
import { RIDER_REACH } from "./inaki.js";
const riderBonus = t => (t.kind === "rider" ? RIDER_REACH : 0);   // Iñaki va montado en la calzada (sim/inaki.js)
import { JOB_OPTIONS } from "./jobs.js";
import { STREET_OPTIONS } from "./street.js";
import { STASH_OPTIONS } from "./stashes.js";
import { TRADE_OPTIONS } from "./trade.js";
import { HUSTLE_OPTIONS } from "./hustle.js";
import { GIG_OPTIONS } from "./gigs.js";
import { HOME_OPTIONS } from "./properties.js";
import { playerPunch } from "./brawl.js";
import { ditchGoods } from "./persecucion.js";
import { JAIL_OPTIONS, jailPunch } from "./jail.js";
import { GANG_OPTIONS } from "./gangs.js";
import { MISSION_OPTIONS, missionBefore, missionAfterChoose, missionEvent } from "./missions.js";
import { SOCIAL_OPTIONS, openSocial, socialWith, nearestPlayer, chat } from "./social.js";
import { CHARLA_OPTIONS } from "./charla.js";
import { NOCHE_OPTIONS } from "./nocturnas.js";
import { OCIO_OPTIONS } from "./ocio.js";
import { CONSUMO_OPTIONS, openConsumir } from "./consumo.js";
import { SECRET_OPTIONS } from "./secretas.js";
import { BUS_OPTIONS } from "./bus.js";
import { TRANS_OPTIONS, toggleVeh } from "./transporte.js";
import { PLAZA_OPTIONS } from "./plaza.js";
import { MOVIL_OPTIONS, openMovil, sendSms } from "./movil.js";
import { MOCHILA_OPTIONS } from "./mochilas.js";

// Formas permitidas en el aspecto del personaje (las lee el render 3D)
export const LOOK_CHOICES = {
  build: ["delgado", "normal", "fuerte", "barriga"],
  hairStyle: ["short", "buzz", "long", "bun", "ponytail", "curly", "bald", "cap"],
  beard: ["none", "mustache", "full"],
};

const OPTIONS = {
  none: () => {},
  ...JOB_OPTIONS,
  ...STREET_OPTIONS,
  ...STASH_OPTIONS,
  ...TRADE_OPTIONS,
  ...HUSTLE_OPTIONS,
  ...GIG_OPTIONS,
  ...HOME_OPTIONS,
  ...MISSION_OPTIONS,
  ...JAIL_OPTIONS,
  ...GANG_OPTIONS,
  ...SOCIAL_OPTIONS,   // entre jugadores (sim/social.js)
  ...CHARLA_OPTIONS,   // charlar con la gente y sobornos (sim/charla.js)
  ...NOCHE_OPTIONS,    // trabajadoras de la noche y el chulo (sim/nocturnas.js)
  ...OCIO_OPTIONS,     // bares, pubs, coctelerías y discotecas (sim/ocio.js)
  ...CONSUMO_OPTIONS,  // comer, beber y tomarse cosas (sim/consumo.js)
  ...SECRET_OPTIONS,   // misiones secretas (sim/secretas.js)
  ...BUS_OPTIONS,      // autobuses (sim/bus.js)
  ...TRANS_OPTIONS,    // dos ruedas, taxi, taller, gasolinera, grúa y carreras (sim/transporte.js)
  ...PLAZA_OPTIONS,    // la orxatera de la plaza (sim/plaza.js)
  ...MOVIL_OPTIONS,    // el móvil y el locutorio (sim/movil.js)
  ...MOCHILA_OPTIONS,  // mochilas más grandes en el bazar (sim/mochilas.js)
};

export function dispatch(world, playerId, action) {
  const p = world.players[playerId];
  if (!p || !action || p.status !== "playing") return;
  if (p.arrest && action.type !== "move") return;      // durante la escena de la detención, nada (sim/jail.js)

  switch (action.type) {
    case "move":
      p.move.dx = Math.sign(Number(action.dx) || 0);
      p.move.dy = Math.sign(Number(action.dy) || 0);
      return;

    case "interact": {
      if (p.dialog || p.off) return;   // off: montado en el autobús (sim/bus.js)
      if (action.targetId == null) {
        const t = p.nearId && entityById(world, p.nearId);
        const ok = t && isInteractable(t) && sameArea(t, p) && reachDist(p, t) - riderBonus(t) <= INTERACT_R;
        // Otro jugador más cerca que lo demás: E abre el menú entre jugadores (sim/social.js)
        const q = world.online && nearestPlayer(world, p);
        if (q && (!ok || dist(q, p) < reachDist(p, t))) { socialWith(world, p, q.id); return; }
        if (ok) interact(world, p, t);
        return;
      }
      if (action.targetId !== p.id && world.players[action.targetId]) { socialWith(world, p, action.targetId); return; }   // clic sobre otro jugador
      const t = entityById(world, action.targetId);
      if (!t || !isInteractable(t) || !sameArea(t, p)) return;   // solo lo que está en tu misma zona
      if (reachDist(p, t) - riderBonus(t) <= INTERACT_R + 12) interact(world, p, t);
      else addFloat(world, p, -24, "Acércate más", "#ddd");
      return;
    }

    case "choose": {
      const d = p.dialog;
      if (!d || !d.options) return;
      const o = d.options[action.index];
      if (!o) return;
      p.dialog = null;
      const before = missionBefore(p);
      (OPTIONS[o.act] || OPTIONS.none)(world, p, { ...(d.ctx || {}), ...(o.args || {}) });   // puede abrir otro diálogo
      missionAfterChoose(world, p, o.act, before);
      afterDialog(p);
      return;
    }

    case "punch":
      playerPunch(world, p);
      if (p.jail) jailPunch(world, p);      // pegarse en el calabozo: más tiempo dentro
      if (p.act && p.act.type === "punch") missionEvent(world, p, { type: "punch" });
      return;

    case "social":
      openSocial(world, p);
      return;

    case "veh":          // tecla B: montarte o bajarte (sim/transporte.js)
      toggleVeh(world, p);
      return;

    case "movil":        // tecla Q: sacar el móvil (sim/movil.js)
      if (!p.dialog && !p.off) openMovil(world, p);
      return;

    case "sms":
      sendSms(world, p, action.to, action.text);
      return;

    case "consume":
      if (!p.dialog) openConsumir(world, p);
      return;

    case "chat":
      chat(world, p, action.text);
      return;

    case "ditch":
      if (!p.dialog) ditchGoods(world, p);
      return;

    // Avisos de la interfaz que solo importan a las misiones (p. ej. "he abierto el mapa")
    case "seen":
      if (action.what === "map") missionEvent(world, p, { type: "ui", what: "map" });
      return;

    case "closeDialog":
      if (p.dialog && !p.dialog.options) closeDialog(p);
      return;

    case "look": {
      // Solo colores "#rrggbb" y un nombre corto: el servidor no se fía de lo que llegue
      const look = {}, a = action.look || {};
      for (const k of ["shirt", "skin", "hair", "pants", "eye"]) {
        if (typeof a[k] === "string" && /^#[0-9a-f]{6}$/i.test(a[k])) look[k] = a[k].toLowerCase();
      }
      const h = Number(a.height);
      if (Number.isFinite(h)) look.height = Math.round(Math.min(1.15, Math.max(0.85, h)) * 100) / 100;
      for (const k in LOOK_CHOICES) if (LOOK_CHOICES[k].includes(a[k])) look[k] = a[k];
      p.look = look;
      if (typeof action.name === "string" && !world.online) {
        const name = action.name.replace(/[^\p{L}\p{N} ._'-]/gu, "").trim().slice(0, 16);
        if (name) p.name = name;
      }
      return;
    }
  }
}
