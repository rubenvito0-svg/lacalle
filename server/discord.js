/* =====================================================================
   EL PREGONERO — el bot de La Calle en Discord
   Vive dentro del servidor online (lo arranca server/index.js) y se
   conecta a Discord por su "gateway" (WebSocket), así que no hace falta
   ningún servicio más. Solo se enciende si existe DISCORD_BOT_TOKEN.

   Qué hace:
     · Sale como "Jugando a La Calle · N en el barrio" (se actualiza solo).
     · Comandos de barra en el servidor de Discord:
         /online     quién está ahora mismo en el barrio y por dónde anda
         /jugar      el enlace para entrar a jugar
         /novedades  lo último que ha llegado al juego (src/data/novedades.js)
         /idea       manda una idea al buzón (igual que desde el juego)
         /rangos     qué significa cada rango del Discord
         /roadmap    la hoja de ruta: qué está hecho, qué viene y el enlace
     · Mantiene en #roadmap (solo lectura) un mensaje fijado con la hoja de
       ruta, sacada de server/public/roadmap-datos.js; si cambia, lo actualiza.
     · Al publicar una versión con una novedad nueva, la anuncia en #anuncios
       con @everyone (mira los últimos mensajes del canal para no repetirla).
     · A quien entra al Discord le da el rango "Vecino" y le da la bienvenida
       en #bienvenidas (o en #general si no existe).
     · Al conectarse prepara el servidor si le falta algo (no toca lo que ya
       esté): crea la sección BIENVENIDA con #bienvenidas (solo lectura, con
       un mensaje fijado de normas y enlaces), crea los rangos, da "Jefe del Barrio" al dueño del servidor y
       "Vecino" a todos, y pone el logo de La Calle como foto del servidor y
       del propio bot si aún no tienen.

   Variables (en Render, a mano):
     DISCORD_BOT_TOKEN   token del bot (Developer Portal → El Pregonero → Bot)
     DISCORD_GUILD_ID    id del servidor de Discord "La Calle"
   Los canales (#anuncios, #general) y el rango "Vecino" se buscan por nombre.
   Si alguien los renombra, el bot sigue funcionando y solo se salta esa parte.
   ===================================================================== */
import WebSocket from "ws";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { NOVEDADES } from "../src/data/novedades.js";
import { CATS, sendIdea } from "./ideas.js";

const API = "https://discord.com/api/v10";
const GATEWAY = "wss://gateway.discord.gg/?v=10&encoding=json";
const INTENTS = (1 << 0) | (1 << 1);          // GUILDS + GUILD_MEMBERS (este último hay que activarlo en el portal)
const COLOR = 0xff8a3d;                       // el naranja de La Calle (el mismo del buzón)
const NO_PINGS = { parse: [] };               // que nada de lo que escriba el bot haga @everyone

// [nombre, explicación, color, permisos] — de más a menos importante
const P = { ADMIN: 1n << 3n, KICK: 1n << 1n, BAN: 1n << 2n, MSGS: 1n << 13n, NICKS: 1n << 27n, TIMEOUT: 1n << 40n };
const RANGOS = [
  ["👑 Jefe del Barrio", "El que manda. Ha hecho el juego y tiene la última palabra.", 0xf1c40f, P.ADMIN],
  ["🛡️ Segurata", "Moderadores: cuidan que el Discord no se líe más que la calle.", 0x3498db, P.KICK | P.BAN | P.MSGS | P.NICKS | P.TIMEOUT],
  ["😎 Colega del Barrio", "Gente de confianza que ayuda, prueba cosas nuevas y da buenas ideas.", 0x2ecc71, 0n],
  ["🏠 Vecino", "Todo el que entra al Discord. Bienvenido al barrio.", COLOR, 0n],
];
const ROADMAP_DATA = resolve(dirname(fileURLToPath(import.meta.url)), "public", "roadmap-datos.js");
const LOGO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "logo", "la-calle-1024.png");

const COMMANDS = [
  { name: "online", description: "Quién está ahora mismo en el barrio" },
  { name: "jugar", description: "El enlace para entrar a jugar a La Calle" },
  { name: "novedades", description: "Lo último que ha llegado al juego" },
  { name: "rangos", description: "Qué significa cada rango del Discord" },
  { name: "roadmap", description: "La hoja de ruta de La Calle: qué está hecho y qué viene" },
  { name: "idea", description: "Manda una idea al buzón del juego", options: [
    { type: 3, name: "texto", description: "Tu idea (máximo 500 letras)", required: true, min_length: 5, max_length: 500 },
    { type: 3, name: "tema", description: "De qué va", required: false,
      choices: Object.entries(CATS).map(([value, name]) => ({ name, value })) },
  ] },
];

/**
 * Arranca el bot.
 * ctx = { site, who: () => [{ name, where, gang, admin }], count: () => número de conectados }
 */
export function startDiscordBot(ctx) {
  const token = process.env.DISCORD_BOT_TOKEN;
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!token || !guildId) { console.log("Discord: sin DISCORD_BOT_TOKEN / DISCORD_GUILD_ID, el Pregonero se queda en casa"); return; }

  const rest = async (method, path, body) => {
    for (let tries = 0; tries < 3; tries++) {
      const r = await fetch(API + path, {
        method, headers: { authorization: "Bot " + token, "content-type": "application/json", "user-agent": "DiscordBot (lacalle, 1.0)" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (r.status === 429) { const j = await r.json().catch(() => ({})); await sleep(((j.retry_after || 1) * 1000) + 100); continue; }
      if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
      return r.status === 204 ? null : r.json();
    }
    throw new Error(`${method} ${path}: demasiados reintentos`);
  };
  const safe = p => p.catch(e => console.error("Discord", e.message));

  let appId = null, meId = null, channels = [], roles = [];
  const channel = name => channels.find(c => c.type === 0 && c.name === name);
  const role = name => roles.find(r => r.name.replace(/^[^\p{L}]+/u, "").toLowerCase() === name);

  async function loadGuild() {
    [channels, roles] = await Promise.all([rest("GET", `/guilds/${guildId}/channels`), rest("GET", `/guilds/${guildId}/roles`)]);
  }

  // Deja el servidor preparado sin pisar nada que ya exista (se puede ejecutar mil veces)
  async function setup(me) {
    const guild = await rest("GET", `/guilds/${guildId}`);
    if (!channel("bienvenidas")) await welcomeSection(guild);
    for (const [name, , color, perms] of RANGOS) {
      if (roles.some(r => r.name === name)) continue;
      roles.push(await rest("POST", `/guilds/${guildId}/roles`, { name, color, permissions: String(perms), hoist: perms > 0n || name.includes("Colega"), mentionable: false }));
      console.log("Discord: creado el rango", name);
    }
    const jefe = roles.find(r => r.name === RANGOS[0][0]), vecino = roles.find(r => r.name === RANGOS[3][0]);
    const members = await rest("GET", `/guilds/${guildId}/members?limit=1000`);
    for (const m of members) {
      if (m.user.bot) continue;
      if (m.user.id === guild.owner_id && !m.roles.includes(jefe.id)) await rest("PUT", `/guilds/${guildId}/members/${m.user.id}/roles/${jefe.id}`);
      if (!m.roles.includes(vecino.id)) await rest("PUT", `/guilds/${guildId}/members/${m.user.id}/roles/${vecino.id}`);
    }
    if (!guild.icon || !me.avatar) {
      const img = "data:image/png;base64," + (await readFile(LOGO)).toString("base64");
      if (!guild.icon) { await rest("PATCH", `/guilds/${guildId}`, { icon: img }); console.log("Discord: puesta la foto del servidor"); }
      if (!me.avatar) await rest("PATCH", "/users/@me", { avatar: img });
    }
  }

  // Sección BIENVENIDA arriba del todo: #bienvenidas, donde solo escribe el bot,
  // con un mensaje fijado que explica el servidor. Discord deja de mandar sus
  // avisos de "X se ha unido" porque ya saluda el Pregonero.
  async function welcomeSection(guild) {
    const SEND = 1n << 11n, THREADS = (1n << 35n) | (1n << 36n);
    const cat = await rest("POST", `/guilds/${guildId}/channels`, { name: "👋 Bienvenida", type: 4, position: 0 });
    const ch = await rest("POST", `/guilds/${guildId}/channels`, {
      name: "bienvenidas", type: 0, parent_id: cat.id, position: 0,
      topic: "Aquí saluda el Pregonero a cada vecino nuevo. Lee el mensaje fijado y pásate por #general.",
      permission_overwrites: [{ id: guildId, type: 0, allow: "0", deny: String(SEND | THREADS) }],
    });
    channels.push(cat, ch);
    // Que los demás canales queden debajo de la sección nueva
    await safe(rest("PATCH", `/guilds/${guildId}/channels`, [{ id: cat.id, position: 0 }]));
    const ref = n => { const c = channel(n); return c ? `<#${c.id}>` : "#" + n; };
    const intro = await rest("POST", `/channels/${ch.id}/messages`, {
      allowed_mentions: NO_PINGS,
      embeds: [{
        title: "🏙️ Bienvenido a La Calle",
        color: COLOR, url: ctx.site,
        description: "El Discord del juego online de un barrio de València: búscate la vida, haz recados, compra y vende y esquiva a la Policía Local con tus colegas. Gratis y en el navegador.",
        thumbnail: { url: ctx.site + "/lanzador/la-calle.png" },
        fields: [
          { name: "📜 Normas del barrio", value: [
            "1. Respeto, que aquí somos todos vecinos. Nada de insultos, racismo ni acoso.",
            "2. Nada de spam ni de anunciar otros servidores.",
            "3. Lo que pasa en el juego se queda en el juego: sin datos personales de nadie.",
            "4. Si un Segurata te avisa, hazle caso. El Jefe del Barrio tiene la última palabra.",
          ].join("\n") },
          { name: "🧭 Dónde va cada cosa", value: [
            `${ref("general")} para charlar y buscar gente para jugar`,
            `${ref("anuncios")} con las novedades del juego`,
            `${ref("fallos")} si algo se rompe`,
            `${ref("buzón-de-ideas")} o \`/idea\` para proponer cosas`,
          ].join("\n") },
          { name: "🎖️ Rangos", value: RANGOS.map(([n, d]) => `**${n}** — ${d}`).join("\n") },
          { name: "🤖 El Pregonero", value: "`/online` quién juega ahora · `/jugar` el enlace · `/novedades` lo último · `/idea` manda una idea" },
        ],
        footer: { text: "La Calle · el barri no dorm" },
      }],
      components: [playButton()],
    });
    await safe(rest("PUT", `/channels/${ch.id}/messages/pins/${intro.id}`));
    await safe(rest("PATCH", `/guilds/${guildId}`, { system_channel_flags: (guild.system_channel_flags || 0) | 1 }));
    console.log("Discord: creada la sección de bienvenidas");
  }

  // Hoja de ruta: la misma que /roadmap en la web (server/public/roadmap-datos.js)
  async function roadmapEmbeds() {
    const w = {};
    vm.runInNewContext(await readFile(ROADMAP_DATA, "utf8"), { window: w });
    const ICON = { h: "✅", a: "🚧", u: "⬜" };
    const fases = w.FASES.map((f, i) => ({ ...f, n: i + 1 }));
    const cur = fases.find(f => f.s === "a");
    const embeds = w.TEMPORADAS.map(t => {
      const fs = fases.filter(f => f.tp === t.id);
      return { title: t.t, color: fs.every(f => f.s === "h") ? 0x2ecc71 : COLOR, description: cut(t.d, 200) + "\n\n" +
        fs.map(f => `${ICON[f.s] || "⬜"} **${f.n}. ${f.t}**${f.s === "a" ? " ← ahora" : ""}`).join("\n") };
    });
    if (cur) embeds.push({
      title: `🚧 Siguiente parada: fase ${cur.n}, ${cur.t}`, color: COLOR, description: cur.d + (cur.pq ? "\n" + cur.pq : ""),
      fields: (cur.g || []).slice(0, 6).map(([n, items]) => ({ name: n, value: cut(items.map(x => "• " + x.replace(/^[*~]+/, "")).join("\n"), 1000), inline: false })),
    });
    const hechas = fases.filter(f => f.s === "h").length;
    embeds[0].footer = { text: `${hechas} de ${fases.length} fases hechas · la hoja de ruta completa, en la web` };
    return { embeds: embeds.slice(0, 10), components: [{ type: 1, components: [
      { type: 2, style: 5, label: "Ver la hoja de ruta", url: ctx.site + "/roadmap", emoji: { name: "🗺️" } }, playButton().components[0]] }] };
  }

  // #roadmap: canal de solo lectura en la sección BIENVENIDA, con la hoja de ruta fijada y al día
  async function roadmapChannel() {
    let ch = channel("roadmap");
    if (!ch) {
      const cat = channels.find(c => c.type === 4 && c.name.includes("Bienvenida"));
      ch = await rest("POST", `/guilds/${guildId}/channels`, {
        name: "roadmap", type: 0, ...(cat ? { parent_id: cat.id } : {}), position: 1,
        topic: "La hoja de ruta de La Calle: lo hecho, lo que se está haciendo y lo que viene. Entera en " + ctx.site + "/roadmap",
        permission_overwrites: [{ id: guildId, type: 0, allow: "0", deny: String((1n << 11n) | (1n << 35n) | (1n << 36n)) }],
      });
      channels.push(ch);
      console.log("Discord: creado #roadmap");
    }
    const msg = await roadmapEmbeds();
    const mine = (await rest("GET", `/channels/${ch.id}/messages?limit=20`)).find(m => m.author?.id === meId && m.embeds?.length);
    if (mine) {
      const same = JSON.stringify(mine.embeds.map(e => [e.title, e.description])) === JSON.stringify(msg.embeds.map(e => [e.title, e.description]));
      if (!same) { await rest("PATCH", `/channels/${ch.id}/messages/${mine.id}`, msg); console.log("Discord: hoja de ruta actualizada"); }
    } else {
      const m = await rest("POST", `/channels/${ch.id}/messages`, { allowed_mentions: NO_PINGS, ...msg });
      await safe(rest("PUT", `/channels/${ch.id}/messages/pins/${m.id}`));
      console.log("Discord: hoja de ruta publicada en #roadmap");
    }
  }

  // Anuncia en #anuncios la novedad más reciente si aún no está anunciada
  async function announce() {
    const n = NOVEDADES.find(x => !x.pronto);
    const ch = channel("anuncios");
    if (!n || !ch) return;
    const last = await rest("GET", `/channels/${ch.id}/messages?limit=30`);
    if (last.some(m => m.embeds?.some(e => e.footer?.text?.includes(`#${n.id}`)))) return;
    const otras = NOVEDADES.filter(x => !x.pronto && x.fecha === n.fecha && x !== n).slice(0, 5);
    await rest("POST", `/channels/${ch.id}/messages`, {
      content: "@everyone",                       // Rubén: los anuncios, siempre mencionando a todos
      allowed_mentions: { parse: ["everyone"] },
      embeds: [{
        title: "📢 ¡Novedad en el barrio! " + n.titulo, description: n.texto, color: COLOR, url: ctx.site,
        fields: otras.length ? [{ name: "Y también", value: otras.map(x => "• " + x.titulo).join("\n") }] : [],
        ...(n.imagen ? { image: { url: ctx.site + n.imagen } } : {}),   // imagen opcional (src/data/novedades.js)
        footer: { text: `La Calle · #${n.id}` }, timestamp: new Date(n.fecha + "T12:00:00Z").toISOString(),
      }],
      components: [playButton()],
    });
    console.log("Discord: anunciada la novedad", n.id);
  }

  const playButton = () => ({ type: 1, components: [{ type: 2, style: 5, label: "Jugar a La Calle", url: ctx.site, emoji: { name: "🎮" } }] });

  async function onCommand(it) {
    const reply = (data, ephemeral = false) => rest("POST", `/interactions/${it.id}/${it.token}/callback`,
      { type: 4, data: { allowed_mentions: NO_PINGS, ...data, ...(ephemeral ? { flags: 64 } : {}) } });
    const opt = n => it.data.options?.find(o => o.name === n)?.value;
    switch (it.data.name) {
      case "online": {
        const list = ctx.who();
        if (!list.length) return reply({ content: "El barrio está más vacío que la Plaça de la Llum un lunes de agosto. ¡Entra tú y estrena la calle! " + ctx.site });
        const lines = list.slice(0, 25).map(p => `${p.admin ? "👑" : "•"} **${esc(p.name)}**${p.gang ? ` [${esc(p.gang)}]` : ""}${p.where ? ` — ${esc(p.where)}` : ""}`);
        if (list.length > 25) lines.push(`…y ${list.length - 25} más`);
        return reply({ embeds: [{ title: `🏙️ ${list.length} en el barrio ahora mismo`, description: lines.join("\n"), color: COLOR }], components: [playButton()] });
      }
      case "jugar":
        return reply({ embeds: [{ title: "La Calle", description: "Búscate la vida en un barrio de València. Gratis, en el navegador y con los colegas.", color: COLOR, url: ctx.site, image: { url: ctx.site + "/og.png" } }], components: [playButton()] });
      case "novedades": {
        const ns = NOVEDADES.filter(x => !x.pronto).slice(0, 5);
        const pronto = NOVEDADES.filter(x => x.pronto).slice(0, 3);
        return reply({ embeds: [{
          title: "🗞️ Lo último en La Calle", color: COLOR,
          fields: [...ns.map(x => ({ name: `${x.titulo} · ${x.fecha.split("-").reverse().join("/")}`, value: cut(x.texto, 300) })),
            ...(pronto.length ? [{ name: "🔜 En camino", value: pronto.map(x => "• " + x.titulo).join("\n") }] : [])],
        }] });
      }
      case "roadmap":
        return reply({ allowed_mentions: NO_PINGS, ...(await roadmapEmbeds()) });
      case "rangos":
        return reply({ embeds: [{ title: "Los rangos del barrio", color: COLOR, description: RANGOS.map(([n, d]) => `**${n}** — ${d}`).join("\n") }] }, true);
      case "idea": {
        const user = it.member?.nick || it.member?.user?.global_name || it.member?.user?.username || it.user?.username || "Alguien";
        const uid = it.member?.user?.id || it.user?.id || "?";
        const out = await sendIdea({ texto: opt("texto"), cat: opt("tema") || "otros" }, uid, user);
        return reply({ content: out.error ? "❌ " + out.error : `📮 ¡Apuntada! Es la idea #${out.id}. El Jefe del Barrio la leerá en #buzón-de-ideas.` }, true);
      }
    }
  }

  async function onMemberJoin(m) {
    if (m.guild_id !== guildId || m.user?.bot) return;
    const vecino = role("vecino");
    if (vecino) await safe(rest("PUT", `/guilds/${guildId}/members/${m.user.id}/roles/${vecino.id}`));
    const ch = channel("bienvenidas") || channel("general");
    if (!ch) return;
    const g = await rest("GET", `/guilds/${guildId}?with_counts=true`).catch(() => null);
    const u = m.user, av = u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=128` : null;
    const gen = channel("general");
    await safe(rest("POST", `/channels/${ch.id}/messages`, {
      content: `<@${u.id}>`,
      allowed_mentions: { users: [u.id] },
      embeds: [{
        title: pick(SALUDOS).replace("{n}", u.global_name || u.username),
        description: `Ya eres 🏠 **Vecino** del barrio. Lee el mensaje fijado de este canal, preséntate en ${gen ? `<#${gen.id}>` : "#general"} y usa \`/jugar\` cuando quieras entrar.`,
        color: COLOR, ...(av ? { thumbnail: { url: av } } : {}),
        footer: { text: g?.approximate_member_count ? `Vecino nº ${g.approximate_member_count} de La Calle` : "La Calle" },
        timestamp: new Date().toISOString(),
      }],
    }));
  }

  /* ---------- Gateway: conexión con latido y reconexión ---------- */
  let ws = null, seq = null, sessionId = null, resumeUrl = null, beat = null, acked = true, lastCount = -1, backoff = 1000;
  const send = (op, d) => ws && ws.readyState === 1 && ws.send(JSON.stringify({ op, d }));
  const presence = () => {
    const n = ctx.count();
    return { since: null, afk: false, status: "online",
      activities: [{ type: 0, name: "La Calle", state: n ? `${n} en el barrio` : "El barrio te espera" }] };
  };

  function connect() {
    const url = resumeUrl && sessionId ? resumeUrl + "/?v=10&encoding=json" : GATEWAY;
    ws = new WebSocket(url);
    ws.on("message", raw => {
      let p; try { p = JSON.parse(raw); } catch { return; }
      if (p.s != null) seq = p.s;
      if (p.op === 10) {                                   // HELLO: empezar a latir e identificarse
        clearInterval(beat); acked = true;
        beat = setInterval(() => { if (!acked) return ws.terminate(); acked = false; send(1, seq); }, p.d.heartbeat_interval);
        if (sessionId) send(6, { token, session_id: sessionId, seq });
        else send(2, { token, intents: INTENTS, properties: { os: "linux", browser: "lacalle", device: "lacalle" }, presence: presence() });
      } else if (p.op === 11) acked = true;
      else if (p.op === 1) send(1, seq);
      else if (p.op === 7) ws.close(4000);                 // Discord pide reconectar
      else if (p.op === 9) { if (!p.d) { sessionId = null; resumeUrl = null; } setTimeout(() => ws.close(4000), 1500); }
      else if (p.op === 0) onDispatch(p.t, p.d);
    });
    ws.on("close", code => {
      clearInterval(beat);
      if ([4004, 4010, 4011, 4012, 4013, 4014].includes(code)) {   // token o intents mal: no insistir
        console.error(`Discord: el gateway ha cerrado con ${code}.` + (code === 4014 ? " Activa SERVER MEMBERS INTENT en el portal del bot." : ""));
        return;
      }
      setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 60000);
    });
    ws.on("error", e => console.error("Discord gateway", e.message));
  }

  function onDispatch(t, d) {
    if (t === "READY") {
      sessionId = d.session_id; resumeUrl = d.resume_gateway_url; appId = d.application.id; backoff = 1000;
      console.log(`Discord: el Pregonero está en la calle como ${d.user.username}`);
      safe((async () => {
        await loadGuild();
        meId = d.user.id;
        await safe(setup(d.user));
        await safe(roadmapChannel());
        await rest("PUT", `/applications/${appId}/guilds/${guildId}/commands`, COMMANDS);
        await announce();
      })());
    } else if (t === "RESUMED") backoff = 1000;
    else if (t === "INTERACTION_CREATE" && d.type === 2) safe(onCommand(d));
    else if (t === "GUILD_MEMBER_ADD") safe(onMemberJoin(d));
    else if (["CHANNEL_CREATE", "CHANNEL_UPDATE", "CHANNEL_DELETE", "GUILD_ROLE_CREATE", "GUILD_ROLE_UPDATE", "GUILD_ROLE_DELETE"].includes(t)) safe(loadGuild());
  }

  // El estado ("N en el barrio") se cambia solo cuando cambia el número, como mucho cada 30 s
  setInterval(() => { const n = ctx.count(); if (n !== lastCount) { lastCount = n; send(3, presence()); } }, 30000);
  connect();
}

const SALUDOS = [
  "¡{n} acaba de llegar al barrio! 🏙️",
  "¡Ojo, que ha entrado {n}! Que alguien le enseñe la Plaça de la Llum",
  "¡Bienvenido, {n}! Aquí la horchata es gratis… es broma, son 2 €",
  "{n} ha bajado del bus en la parada del barrio 🚌",
  "¡Ey, {n}! Deja la bici bien atada, que aquí vuelan 🚲",
  "{n} se ha mudado al barrio. Los vecinos ya están cotilleando desde el balcón 👀",
];
const pick = a => a[Math.floor(Math.random() * a.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const esc = s => String(s).replace(/([*_`~|>\\])/g, "\\$1");
