/* =====================================================================
   MODO ADMINISTRADOR (solo online)
   Las cuentas admin vienen de la variable de entorno ADMIN_USERS (usuarios
   separados por comas), nunca del código. El servidor comprueba en cada
   orden que quien la manda es admin: el navegador solo muestra el panel.
   Órdenes: { t: "admin", cmd, ... }  →  respuesta { t: "admin", ok, msg, players? }
   ===================================================================== */
import { hitsArea } from "../src/sim/areas.js";
import { PH } from "../src/config.js";
import { DAY_LENGTH } from "../src/data/economy.js";
import { hourOf } from "../src/sim/player.js";

const ADMINS = new Set((process.env.ADMIN_USERS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean));
export const isAdmin = key => ADMINS.has(String(key).toLowerCase());

const bans = new Map();   // cuenta → instante hasta el que no puede entrar
export function bannedFor(key) {
  const until = bans.get(key) || 0;
  return until > Date.now() ? Math.ceil((until - Date.now()) / 60000) : 0;
}

const int = (v, a, b) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : null; };
const text = (v, n) => String(v || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);

// ctx: { world, sessions, broadcast(obj), kick(sess, reason) }
export function adminCommand(ctx, sess, m) {
  const { world, sessions } = ctx;
  if (!sess || !isAdmin(sess.key)) return { ok: false, msg: "No eres administrador" };
  const me = world.players[sess.id];
  if (!me) return { ok: false, msg: "No estás en el barrio" };
  // Objetivo: tú o el jugador indicado por su cuenta
  const target = m.user ? world.players["u:" + String(m.user).toLowerCase()] : me;
  if (!target) return { ok: false, msg: "Ese jugador no está en el barrio" };

  switch (m.cmd) {
    case "players":
      return { ok: true, players: [...sessions.values()].filter(s => s.ws && world.players[s.id])
        .map(s => ({ user: s.user, key: s.key, money: world.players[s.id].money, admin: isAdmin(s.key) })) };

    case "money": {
      const n = int(m.amount, -1e6, 1e6);
      if (n === null) return { ok: false, msg: "Cantidad no válida" };
      target.money = Math.max(0, (target.money || 0) + n);
      return { ok: true, msg: `${target.name}: ${target.money} €` };
    }

    case "heat":
      target.heat = 0; target.wanted = null; target.cacheoCd = 30;
      return { ok: true, msg: `${target.name} ya no tiene calor ni persecución` };

    case "rep": {
      const n = int(m.amount, -100, 100);
      if (n === null) return { ok: false, msg: "Cantidad no válida" };
      target.rep = Math.max(0, (target.rep || 0) + n);
      return { ok: true, msg: `${target.name}: reputación ${target.rep}` };
    }

    case "tp": {
      // A otro jugador o a un personaje del barrio (por id); siempre te llevas a ti
      let to = null;
      if (m.toUser) to = world.players["u:" + String(m.toUser).toLowerCase()];
      else if (m.toNpc) to = world.npcs.find(n => n.id === m.toNpc);
      if (!to || to.x == null) return { ok: false, msg: "Destino no encontrado" };
      const area = to.area || "street";
      // Un hueco libre al lado
      for (const [ox, oy] of [[0, 28], [28, 0], [-28, 0], [0, -28], [0, 0]]) {
        if (!hitsArea(area, to.x + ox, to.y + oy, PH)) {
          Object.assign(me, { area, x: to.x + ox, y: to.y + oy, dialog: null });
          return { ok: true, msg: `Teletransportado junto a ${to.name || "el destino"}` };
        }
      }
      return { ok: false, msg: "No hay hueco libre allí" };
    }

    case "hour": {
      const h = int(m.hour, 0, 23);
      if (h === null) return { ok: false, msg: "Hora no válida" };
      // El tiempo solo avanza (hay temporizadores que dependen de él)
      const diff = ((h - hourOf(world)) % 24 + 24) % 24;
      world.time += diff / 24 * DAY_LENGTH;
      return { ok: true, msg: `Ahora son las ${h}:00` };
    }

    case "invisible":
      me.invisible = !!m.on;
      return { ok: true, msg: me.invisible ? "Ahora eres invisible para los demás" : "Vuelves a ser visible" };

    case "announce": {
      const t = text(m.text, 160);
      if (!t) return { ok: false, msg: "Escribe algo" };
      ctx.broadcast({ t: "announce", text: t, from: sess.user });
      return { ok: true, msg: "Anuncio enviado" };
    }

    case "kick": {
      const key = String(m.user || "").toLowerCase();
      const s = sessions.get(key);
      if (!s || !s.ws) return { ok: false, msg: "Ese jugador no está conectado" };
      if (isAdmin(key)) return { ok: false, msg: "No puedes echar a un administrador" };
      const mins = int(m.minutes, 0, 24 * 60) || 0;
      if (mins) bans.set(key, Date.now() + mins * 60000);
      ctx.kick(s, mins ? `Un administrador te ha echado durante ${mins} minutos` : "Un administrador te ha echado del barrio");
      return { ok: true, msg: `${s.user} echado${mins ? ` (${mins} min)` : ""}` };
    }
  }
  return { ok: false, msg: "Orden desconocida" };
}
