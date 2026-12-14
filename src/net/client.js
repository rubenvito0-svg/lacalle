/* =====================================================================
   CLIENTE ONLINE
   En online el navegador NO simula: manda acciones al servidor y recibe
   instantáneas con lo que tiene cerca. Mantiene una copia local del mundo
   ("espejo") que los renders dibujan exactamente igual que en local.
     - El espejo se crea con createWorld(semilla del servidor): así el mapa,
       las rutas y los datos fijos ya están sin mandarlos por la red.
     - Cada instantánea actualiza las entidades por id (solo las que cambian).
     - Las posiciones se suavizan entre instantáneas para que no den saltos.
   ===================================================================== */
import { createWorld } from "../sim/world.js";
import { hitsArea } from "../sim/areas.js";
import { PLAYER_SPEED, PH } from "../config.js";

const COLLECTIONS = ["npcs", "walkers", "cars", "locals", "spots", "stashPoints", "homePoints"];
const SNAP_DIST = 160;      // si algo salta más que esto (puerta, teletransporte), no se suaviza
const SMOOTH = 14;          // cuanto mayor, antes alcanza la posición del servidor

export function connectOnline({ url, token, newChar = false, onStatus = () => {}, onUpdate = () => {} }) {
  let version = null, updating = false;
  let ws = null, world = null, myId = null, index = {}, ready = null;
  let lastMove = "", lastMoveAt = 0, closedByUs = false;
  // token: la ficha de la cuenta (ver src/net/login.js). Una cuenta = un personaje.
  // newChar: empezar un personaje nuevo (solo la primera vez; al reconectar se recupera).

  // Predicción del propio jugador: te mueves al instante en tu pantalla y el
  // servidor solo corrige si no coincide (choque con un coche, un NPC...).
  let rtt = 0.15, clock = 0, moveVec = { dx: 0, dy: 0 };
  let hist = [];                    // posiciones predichas recientes: { t, x, y }
  const corr = { x: 0, y: 0 };      // corrección pendiente de aplicar poco a poco
  // (tirado en el suelo tras una pelea tampoco te mueves: ver sim/brawl.js)
  const canPredict = me => me && me.status === "playing" && !me.dialog && !(me.act && me.act.type === "down" && me.act.until > world.time);

  const readyP = new Promise(res => { ready = res; });

  function indexWorld() {
    index = {};
    for (const col of COLLECTIONS) {
      const m = new Map();
      for (const e of world[col]) m.set(e.id, e);
      index[col] = m;
    }
  }

  // Copia los campos del servidor; x/y van a un "objetivo" que se alcanza poco a poco
  // (las instantáneas solo traen lo que cambia: puede venir x sin y, o al revés)
  function apply(e, o) {
    for (const k in o) if (k !== "x" && k !== "y") e[k] = o[k];
    if (o.x == null && o.y == null) return;
    const tx = o.x ?? e._tx ?? e.x, ty = o.y ?? e._ty ?? e.y;
    const fresh = e.x == null || e.y == null || o.area !== undefined
      || Math.abs(tx - e.x) > SNAP_DIST || Math.abs(ty - e.y) > SNAP_DIST;
    e._tx = tx; e._ty = ty;
    if (fresh) { e.x = tx; e.y = ty; }
  }

  // Mi jugador: el servidor manda dónde estaba hace ~rtt; se compara con dónde
  // creíamos estar entonces y se corrige la diferencia
  function applyMe(me, o) {
    const areaChanged = o.area !== undefined && o.area !== me.area;
    for (const k in o) if (k !== "x" && k !== "y") me[k] = o[k];
    if (o.x != null) me._sx = o.x;
    if (o.y != null) me._sy = o.y;
    if (me._sx == null || me._sy == null) return;
    if (me.x == null || areaChanged || !canPredict(me) || !hist.length) {
      me.x = me._sx; me.y = me._sy; hist = []; corr.x = corr.y = 0;
      return;
    }
    const t = clock - rtt - 0.05;
    let h = hist[0];
    for (const e of hist) { if (e.t > t) break; h = e; }
    const ex = me._sx - h.x, ey = me._sy - h.y;
    if (Math.abs(ex) > 200 || Math.abs(ey) > 200) { me.x = me._sx; me.y = me._sy; hist = []; corr.x = corr.y = 0; return; }
    corr.x = Math.abs(ex) > 3 ? ex : 0;
    corr.y = Math.abs(ey) > 3 ? ey : 0;
  }

  function predict(me, dt) {
    let { dx, dy } = moveVec;
    if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
    if (dx || dy) { me.fx = dx; me.fy = dy; }
    const sp = PLAYER_SPEED * dt;
    if (!hitsArea(me.area, me.x + dx * sp, me.y, PH)) me.x += dx * sp;
    if (!hitsArea(me.area, me.x, me.y + dy * sp, PH)) me.y += dy * sp;
    // Aplica parte de la corrección y desplaza el historial lo mismo
    const k = Math.min(1, dt * 6), cx = corr.x * k, cy = corr.y * k;
    me.x += cx; me.y += cy; corr.x -= cx; corr.y -= cy;
    for (const e of hist) { e.x += cx; e.y += cy; }
    hist.push({ t: clock, x: me.x, y: me.y });
    while (hist.length && hist[0].t < clock - 2) hist.shift();
  }

  function onSnap(s) {
    world.time = s.time;
    if (s.market) world.market = s.market;
    if (s.shopCd) world.shopCd = s.shopCd;
    if (s.stashes) world.stashes = s.stashes;
    if (s.homes) world.homes = s.homes;
    if (s.hustleSpots) world.hustleSpots = s.hustleSpots;
    for (const col in s.ents) {
      for (const o of s.ents[col]) {
        let e = index[col].get(o.id);
        if (!e) { e = {}; world[col].push(e); index[col].set(o.id, e); }   // p. ej. gente de un interior recién abierto
        apply(e, o);
      }
    }
    // Jugadores: yo (completo) y los demás (solo lo visible)
    const meP = world.players[myId] || (world.players[myId] = { id: myId });
    applyMe(meP, s.me);
    for (const o of s.others) apply(world.players[o.id] || (world.players[o.id] = {}), o);
    for (const id in world.players) {
      if (id !== myId && !s.others.some(o => o.id === id)) delete world.players[id];
    }
    world.events.push(...s.ev);
    ready();      // el juego arranca con la primera instantánea (ya está tu personaje)
  }

  function open() {
    onStatus("conectando");
    ws = new WebSocket(url);
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: "hello", token, newChar }));
      newChar = false;
    };
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.t === "hi" || m.t === "welcome") {
        // Servidor con otra versión del juego: hay que recargar la página
        if (version && m.version !== version) { updating = true; closedByUs = true; ws.close(); onUpdate("ready"); return; }
        version = m.version;
        if (m.t === "hi") return;
        if (!world || myId !== m.id || world.seed !== m.seed) {
          world = createWorld(m.seed);
          world.online = true;
          world.seed = m.seed;
          indexWorld();
        }
        myId = m.id;
        onStatus("conectado");
      } else if (m.t === "snap" && world) onSnap(m);
      else if (m.t === "pong") rtt = rtt * 0.8 + Math.min(1, (performance.now() - m.c) / 1000) * 0.2;
      else if (m.t === "update") { updating = true; onUpdate("start"); }
      else if (m.t === "full" || m.t === "kicked" || m.t === "auth") { closedByUs = true; onStatus(m.t, m.reason); }
    };
    ws.onclose = () => {
      if (closedByUs) return;
      if (!updating) onStatus("desconectado");
      setTimeout(open, updating ? 3000 : 2000);   // durante una actualización se reintenta hasta que el servidor nuevo conteste      // reintento automático; el servidor guarda tu personaje unos minutos
    };
  }
  open();
  setInterval(() => send({ t: "ping", c: performance.now() }), 2000);

  const send = msg => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };

  return {
    ready: readyP,
    get world() { return world; },
    get id() { return myId; },
    // Igual que dispatch() en local, pero viaja al servidor.
    // "move" solo se manda cuando cambia (y cada segundo por si se perdió).
    send(action) {
      if (action.type === "move") {
        moveVec = { dx: Math.sign(action.dx || 0), dy: Math.sign(action.dy || 0) };
        const k = action.dx + "," + action.dy, now = performance.now();
        if (k === lastMove && now - lastMoveAt < 1000) return;
        lastMove = k; lastMoveAt = now;
      }
      send({ t: "act", a: action });
    },
    restart() { send({ t: "restart" }); },
    // Cada fotograma: acerca lo dibujado a la última posición del servidor
    frame(dt) {
      if (!world) return;
      clock += dt;
      const me = world.players[myId];
      if (canPredict(me) && me.x != null) predict(me, dt);
      else hist = [];
      const f = 1 - Math.exp(-SMOOTH * dt);
      const step = e => { if (e._tx != null) { e.x += (e._tx - e.x) * f; e.y += (e._ty - e.y) * f; } };
      for (const col of COLLECTIONS) for (const e of world[col]) step(e);
      for (const id in world.players) if (id !== myId) step(world.players[id]);
    },
  };
}
