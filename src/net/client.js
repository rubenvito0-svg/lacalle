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

const COLLECTIONS = ["npcs", "walkers", "cars", "locals", "spots", "stashPoints"];
const SNAP_DIST = 160;      // si algo salta más que esto (puerta, teletransporte), no se suaviza
const SMOOTH = 14;          // cuanto mayor, antes alcanza la posición del servidor

export function connectOnline({ url, name, onStatus = () => {} }) {
  let ws = null, world = null, myId = null, index = {}, ready = null;
  let lastMove = "", lastMoveAt = 0, closedByUs = false;
  const tokenKey = "lacalle.token";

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

  function onSnap(s) {
    world.time = s.time;
    if (s.market) world.market = s.market;
    if (s.shopCd) world.shopCd = s.shopCd;
    if (s.stashes) world.stashes = s.stashes;
    for (const col in s.ents) {
      for (const o of s.ents[col]) {
        let e = index[col].get(o.id);
        if (!e) { e = {}; world[col].push(e); index[col].set(o.id, e); }   // p. ej. gente de un interior recién abierto
        apply(e, o);
      }
    }
    // Jugadores: yo (completo) y los demás (solo lo visible)
    const meP = world.players[myId] || (world.players[myId] = { id: myId });
    apply(meP, s.me);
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
      ws.send(JSON.stringify({ t: "hello", name, token: localStorage.getItem(tokenKey) || undefined }));
    };
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.t === "welcome") {
        localStorage.setItem(tokenKey, m.token);
        if (!world || myId !== m.id) {
          world = createWorld(m.seed);
          world.online = true;
          indexWorld();
        }
        myId = m.id;
        onStatus("conectado");
      } else if (m.t === "snap" && world) onSnap(m);
      else if (m.t === "full") { closedByUs = true; onStatus("lleno", m.reason); }
    };
    ws.onclose = () => {
      if (closedByUs) return;
      onStatus("desconectado");
      setTimeout(open, 2000);      // reintento automático; el servidor guarda tu personaje unos minutos
    };
  }
  open();

  const send = msg => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };

  return {
    ready: readyP,
    get world() { return world; },
    get id() { return myId; },
    // Igual que dispatch() en local, pero viaja al servidor.
    // "move" solo se manda cuando cambia (y cada segundo por si se perdió).
    send(action) {
      if (action.type === "move") {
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
      const f = 1 - Math.exp(-SMOOTH * dt);
      const step = e => { if (e._tx != null) { e.x += (e._tx - e.x) * f; e.y += (e._ty - e.y) * f; } };
      for (const col of COLLECTIONS) for (const e of world[col]) step(e);
      for (const id in world.players) step(world.players[id]);
    },
  };
}
