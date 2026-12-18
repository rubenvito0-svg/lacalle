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
import { moveMods, wobbleMove } from "../sim/consumo.js";
import { PLAYER_SPEED, PH } from "../config.js";

const COLLECTIONS = ["npcs", "walkers", "cars", "locals", "spots", "stashPoints", "homePoints"];
const SNAP_DIST = 160;      // si algo salta más que esto (puerta, teletransporte), no se suaviza

export function connectOnline({ url, token, newChar = false, onStatus = () => {}, onUpdate = () => {}, onMessage = () => {} }) {
  let version = null, updating = false, admin = false;
  let whoWait = null;   // respuesta pendiente de net.who()
  let ws = null, world = null, myId = null, index = {}, ready = null;
  let closedByUs = false, lastPosAt = 0, lastPosKey = "", snapAt = 0, snapGap = 0.1;
  // token: la ficha de la cuenta (ver src/net/login.js). Una cuenta = un personaje.
  // newChar: empezar un personaje nuevo (solo la primera vez; al reconectar se recupera).

  // Predicción del propio jugador: te mueves al instante en tu pantalla y el
  // servidor solo corrige si no coincide (choque con un coche, un NPC...).
  let rtt = 0.15, clock = 0, moveVec = { dx: 0, dy: 0 };
  let hist = [];                    // posiciones predichas recientes: { t, x, y }
  const corr = { x: 0, y: 0 };      // corrección pendiente de aplicar poco a poco
  // (tirado en el suelo tras una pelea tampoco te mueves: ver sim/brawl.js)
  const canPredict = me => me && me.status === "playing" && !me.dialog && !me.off && !me.arrest && !(me.act && me.act.type === "down" && me.act.until > world.time);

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
  // Movimiento de los demás: va en línea recta desde donde se ve ahora hasta la posición
  // nueva, a velocidad constante durante lo que tarda en llegar la siguiente instantánea
  function apply(e, o) {
    for (const k in o) if (k !== "x" && k !== "y") e[k] = o[k];
    if (o.x == null && o.y == null) return;
    const tx = o.x ?? e._tx ?? e.x, ty = o.y ?? e._ty ?? e.y;
    const fresh = e.x == null || e.y == null || o.area !== undefined
      || Math.abs(tx - e.x) > SNAP_DIST || Math.abs(ty - e.y) > SNAP_DIST;
    e._tx = tx; e._ty = ty; e._fx = e.x; e._fy = e.y; e._it = 0;
    if (fresh) { e.x = e._fx = tx; e.y = e._fy = ty; }
  }

  // Mi jugador: lo mueve el navegador y el servidor lo acepta si es posible. La posición
  // del servidor siempre debería ser una por la que pasamos hace poco; si no lo es (nos
  // ha frenado algo, o la sim nos ha movido), se vuelve a ella suavemente.
  function applyMe(me, o) {
    const areaChanged = o.area !== undefined && o.area !== me.area;
    for (const k in o) if (k !== "x" && k !== "y") me[k] = o[k];
    if (o.x != null) me._sx = o.x;
    if (o.y != null) me._sy = o.y;
    if (me._sx == null || me._sy == null) return;
    if (me.x == null || areaChanged || !canPredict(me)) {
      me.x = me._sx; me.y = me._sy; hist = []; corr.x = corr.y = 0;
      return;
    }
    const sx = me._sx, sy = me._sy, R = 20;
    const known = Math.abs(sx - me.x) < R && Math.abs(sy - me.y) < R
      || hist.some(h => Math.abs(h.x - sx) < R && Math.abs(h.y - sy) < R);
    if (known) return;
    if (Math.abs(sx - me.x) > 200 || Math.abs(sy - me.y) > 200) { me.x = sx; me.y = sy; corr.x = corr.y = 0; }
    else { corr.x = sx - me.x; corr.y = sy - me.y; }
    hist = [];
  }

  function predict(me, dt) {
    let { dx, dy } = moveVec;
    if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
    if (dx || dy) { me.fx = dx; me.fy = dy; }
    const mods = moveMods(world, me);   // lo que te has tomado (sim/consumo.js)
    [dx, dy] = wobbleMove(world, me, dx, dy, mods.wobble);
    const sp = PLAYER_SPEED * mods.speed * dt;
    if (!hitsArea(me.area, me.x + dx * sp, me.y, PH)) me.x += dx * sp;
    if (!hitsArea(me.area, me.x, me.y + dy * sp, PH)) me.y += dy * sp;
    // Aplica parte de la corrección
    const k = Math.min(1, dt * 10), cx = corr.x * k, cy = corr.y * k;
    me.x += cx; me.y += cy; corr.x -= cx; corr.y -= cy;
    hist.push({ t: clock, x: me.x, y: me.y });
    while (hist.length && hist[0].t < clock - 1.5) hist.shift();
    // Manda la posición al servidor (20 veces por segundo como mucho, y solo si cambia)
    if (clock - lastPosAt >= 0.05) {
      const key = Math.round(me.x) + "," + Math.round(me.y) + "," + me.fx + "," + me.fy;
      if (key !== lastPosKey) {
        send({ t: "pos", x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, area: me.area, fx: me.fx, fy: me.fy });
        lastPosKey = key; lastPosAt = clock;
      }
    }
  }

  function onSnap(s) {
    // Cada cuánto llegan instantáneas (para repartir el movimiento de los demás)
    if (snapAt) snapGap = snapGap * 0.8 + Math.min(0.3, Math.max(0.03, clock - snapAt)) * 0.2;
    snapAt = clock;
    world.time = s.time;
    if (s.market) world.market = s.market;
    if (s.shopCd) world.shopCd = s.shopCd;
    if (s.stashes) world.stashes = s.stashes;
    if (s.homes) world.homes = s.homes;
    if (s.hustleSpots) world.hustleSpots = s.hustleSpots;
    if (s.pilota) world.pilota = Object.assign(world.pilota || {}, s.pilota);   // pelota de la plaza (sim/plaza.js)
    // Agentes a pie: llega la lista entera; se reutilizan los que ya había (para suavizar)
    if (s.cops) {
      const old = new Map((world.cops || []).map(k => [k.id, k]));
      world.cops = s.cops.map(o => { const k = old.get(o.id) || {}; apply(k, o); return k; });
    }
    if (s.carsGone) {   // autobuses que ya no están (sim/bus.js)
      const gone = new Set(s.carsGone);
      world.cars = world.cars.filter(c => !gone.has(c.id));
      for (const id of gone) index.cars.delete(id);
    }
    if (s.graffiti) world.graffiti = s.graffiti;
    if (s.ocio) world.ocio = s.ocio;   // gramolas de los pubs (sim/ocio.js)
    if (s.vehs) world.vehs = s.vehs;   // bicis y motos aparcadas (sim/transporte.js)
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
        admin = !!m.admin;
        onStatus("conectado");
      } else if (m.t === "snap" && world) onSnap(m);
      else if (m.t === "who") { const w = whoWait; whoWait = null; if (w) w(m.list || []); }   // menú de pausa (menu/pause.js)
      else if (m.t === "pong") rtt = rtt * 0.8 + Math.min(1, (performance.now() - m.c) / 1000) * 0.2;
      else if (m.t === "update") { updating = true; onUpdate("start"); }
      else if (m.t === "admin" || m.t === "announce") onMessage(m);   // panel de administrador y anuncios
      else if (m.t === "idle") onStatus("inactivo", m.reason);   // aviso: 1 minuto para que te saquen por inactivo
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
    get admin() { return admin; },
    // Quién está conectado (para el menú de pausa): [{ name, shirt, gang, admin, where, me }]
    who() { return new Promise(res => { whoWait = res; send({ t: "who" }); setTimeout(() => { if (whoWait === res) { whoWait = null; res(null); } }, 4000); }); },          // lo decide el servidor (ADMIN_USERS); él vuelve a comprobarlo en cada orden
    sendRaw: msg => send(msg),
    // Igual que dispatch() en local, pero viaja al servidor.
    // "move" no viaja: el movimiento se hace aquí y se manda la posición (ver predict).
    send(action) {
      if (action.type === "move") { moveVec = { dx: Math.sign(action.dx || 0), dy: Math.sign(action.dy || 0) }; return; }
      send({ t: "act", a: action });
    },
    restart() { send({ t: "restart" }); },
    // Cada fotograma: mueve tu personaje y lleva a los demás hacia su última posición
    frame(dt) {
      if (!world) return;
      clock += dt;
      const me = world.players[myId];
      if (canPredict(me) && me.x != null) predict(me, dt);
      else hist = [];
      const dur = snapGap * 1.1;
      const step = e => {
        if (e._tx == null || e._fx == null) return;
        e._it += dt;
        const a = Math.min(1, e._it / dur);
        e.x = e._fx + (e._tx - e._fx) * a; e.y = e._fy + (e._ty - e._fy) * a;
      };
      for (const col of COLLECTIONS) for (const e of world[col]) step(e);
      for (const k of world.cops || []) step(k);
      for (const id in world.players) if (id !== myId) step(world.players[id]);
    },
  };
}
