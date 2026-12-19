/* =====================================================================
   ARRANQUE (modo un jugador, todo en local)

   Flujo de cada fotograma:
     entrada ──acciones──▶ simulación (world) ──eventos──▶ render
   En online: las acciones viajarán al servidor, el servidor ejecutará
   tick() y devolverá el estado; el cliente solo dibujará.

   Hay dos vistas intercambiables con la tecla V: 3D (por defecto) y 2D.
   Ambas comparten la capa de interfaz (HUD, diálogos, etiquetas).
   ===================================================================== */
import { createWorld, addPlayer, addFloat } from "./sim/world.js";
import { dispatch } from "./sim/actions.js";
import { tick } from "./sim/update.js";
import { createOverlay } from "./render/overlay.js";
import { createRenderer2D } from "./render/canvas2d.js";
import { createInput } from "./input/input.js";
import { connectOnline } from "./net/client.js";
import { showLogin, showNotice } from "./net/login.js";
import { showUpdating, finishUpdate, takeAutoEnter, showArrival } from "./net/update.js";
import { createAdminPanel, showAnnouncement } from "./net/admin.js";
let adminPanel = null;   // solo si el servidor dice que tu cuenta es admin (ADMIN_USERS)
import { showTutorial } from "./menu/tutorial.js";
import { createMenu } from "./menu/menu.js";
import { createPause } from "./menu/pause.js";
import { saveGame, loadGame, deleteSave } from "./menu/save.js";
import { createSonido } from "./audio/index.js";
import { createSocialUI } from "./render/social.js";
import { guardarFoto } from "./render/movil.js";
import { TACTIL } from "./ajustes.js";
import { createTactil } from "./input/tactil.js";

// Modo online: abre la página con ?online (o ?online=ws://servidor/ws para otro servidor).
// Con &nombre=Pepe eliges cómo te ven los demás (también se puede poner en "Crear personaje").
// La conexión se abre al elegir en el menú de inicio.
const params = new URLSearchParams(location.search);
// En la web del servidor (lacalle.onrender.com) se juega online sin poner nada en la
// dirección: el servidor marca la página con window.LACALLE_ONLINE. Con ?local se juega solo.
const ONLINE = params.has("online") || (window.LACALLE_ONLINE === true && !params.has("local"));
let net = null;
let account = null;      // online: { token, user, hasChar } tras entrar con usuario y contraseña
function connect(newChar) {
  net = connectOnline({
    newChar,
    token: account.token,
    onUpdate: st => st === "ready" ? finishUpdate(stage) : showUpdating(stage),   // versión nueva publicada
    onMessage: m => m.t === "announce" ? showAnnouncement(stage, m.text, m.from) : adminPanel && adminPanel.onMessage(m),
    url: params.get("online") || `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`,
    onStatus: (st, why) => {
      console.log("[online]", st, why || "");
      if (why) showNotice(stage, why + (st === "auth" || st === "kicked" ? ". Recarga la página para volver a entrar." : ""), 15000);
    },
  });
  window.calle.net = net;
}

let LOCAL_ID = "local";
const stage = document.getElementById("stage");
const canvas = document.getElementById("game");
const glCanvas = document.getElementById("gl");

// El juego ocupa toda la ventana: la interfaz se dibuja siempre a 720 px de alto (mínimo
// 960 de ancho) y el ancho sigue la proporción de la ventana. Los canvas se estiran con CSS.
// En un móvil (pantalla táctil y poco alto) la interfaz se dibuja a 380 px: así sale casi el doble de grande y se lee.
function fitCanvas() {
  const r = stage.getBoundingClientRect();
  const a = r.width / Math.max(1, r.height);
  const movil = TACTIL && r.height < 600;
  const base = movil ? 380 : 720, minW = movil ? 760 : 960;
  let w = Math.round(base * a), h = base;
  if (w < minW) { w = minW; h = Math.round(minW / a); }
  if (canvas.width === w && canvas.height === h) return false;
  canvas.width = w; canvas.height = h;
  return true;
}
fitCanvas();
function refit() {
  if (!fitCanvas()) return;
  view2D.resize();
  if (view3D) view3D.resize();
}
// En iPhone, al girar el móvil "resize" llega antes de que cambie el tamaño (o no llega), y el juego
// se quedaba estirado: se vuelve a mirar un poco después y, por si acaso, cada medio segundo.
const refitLuego = () => { refit(); for (const ms of [100, 300, 700, 1500]) setTimeout(refit, ms); };
window.addEventListener("resize", refitLuego);
window.addEventListener("orientationchange", refitLuego);
if (window.visualViewport) window.visualViewport.addEventListener("resize", refitLuego);
setInterval(refit, 500);
// F: pantalla completa (no cuenta si estás escribiendo, p. ej. el nombre en el menú)
window.addEventListener("keydown", e => {
  if (e.code !== "KeyF" || e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
});

const overlay = createOverlay(canvas);
const sonido = createSonido(stage);   // sonido ambiente de València y pasos (src/audio/); N silencia, − y + volumen
const view2D = createRenderer2D(canvas, overlay);
let view3D = null;
let view = view2D;

function setView(v) {
  view = v;
  glCanvas.style.display = v === view3D ? "block" : "none";
}
setView(view2D);

// El 3D se carga aparte: si Three.js no está disponible (sin conexión), el juego sigue en 2D
import("./render/three3d.js")
  .then(m => { view3D = m.createRenderer3D(glCanvas, canvas, overlay); setView(view3D); })
  .catch(err => console.warn("Vista 3D no disponible, se usa la 2D:", err));

let world;
let started = false;     // false mientras está el menú de inicio

// Entre jugadores: Enter para chatear, aviso de la tecla T (render/social.js; lógica en sim/social.js)
const socialUI = createSocialUI(stage, {
  getPlayer: () => started && world ? world.players[LOCAL_ID] : null,
  getWorld: () => world,
  send: a => send(a),
  isOnline: () => !!net,
  isBlocked: () => overlay.mapOpen,
});

function resetViews() {
  overlay.reset();
  if (overlay.mapOpen) overlay.toggleMap();
  view2D.reset();
  if (view3D) view3D.reset();
}

// Partida nueva. Se conservan el nombre y la pinta del personaje.
function newGame(who) {
  const old = who || (world && world.players[LOCAL_ID]);
  if (net) net.restart();
  else {
    world = createWorld(Date.now());
    addPlayer(world, LOCAL_ID);
    if (old && old.look) dispatch(world, LOCAL_ID, { type: "look", name: old.name, look: old.look });
  }
  resetViews();
}

const send = action => net ? net.send(action) : dispatch(world, LOCAL_ID, action);

const input = createInput(canvas, {
  getWorld: () => world,
  getPlayer: () => started && world ? world.players[LOCAL_ID] : null,
  send,
  toggleView: () => { if (started && view3D) setView(view === view3D ? view2D : view3D); },
  overlay,
  pickAt: (sx, sy) => view.pickAt(sx, sy, world),
});

// Menú de pausa (tecla P, menu/pause.js). En local para el mundo; en online solo abre el menú.
let menuOpen = true;   // el menú de inicio está delante
const pause = createPause(stage, {
  getWorld: () => world, getPlayer: () => started && world ? world.players[LOCAL_ID] : null, getNet: () => net,
  sonido, getViewName: () => view.name,
  toggleView: () => { if (view3D) setView(view === view3D ? view2D : view3D); },
  canOpen: () => started && !menuOpen && !document.querySelector(".lc-tut, .lc-login, .lc-menu"),
  onQuit: () => { autosave(); location.reload(); },   // vuelve al menú de inicio (online: la cuenta ya está recordada)
});

// Móvil: joystick y botones en pantalla (input/tactil.js)
const tactil = TACTIL ? createTactil(stage, canvas, { input }) : null;
const tapado = () => !!document.querySelector(".lc-tut, .lc-login, .lc-menu, .lc-ideas, .lc-18");

let last = performance.now();
function loop(now) {
  // Pase lo que pase en este fotograma, se pide el siguiente: un fallo de dibujo no puede dejar el juego congelado
  requestAnimationFrame(loop);
  try { frame(now); }
  catch (err) { console.error("Error en el fotograma:", err); if (world) world.events.length = 0; }
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  send({ type: "move", ...(pause.isOpen ? { dx: 0, dy: 0 } : input.moveVector()) });
  if (net) { world = net.world; LOCAL_ID = net.id; net.frame(dt); }   // en online el servidor simula; aquí solo se suaviza
  else if (!pause.isOpen) tick(world, dt);                            // en local, la pausa para el barrio
  if (world.events.some(e => e.type === "save")) autosave();   // p. ej. al dormir en tu casa (sim/properties.js)
  overlay.consume(world.events);
  sonido.update(world, LOCAL_ID, dt);     // ambiente, pasos y peleas (lee world.events antes de vaciarlo)
  socialUI.update(world, LOCAL_ID, dt);   // chat y "T · Tratar con…" (render/social.js)
  const foto = world.events.find(e => e.type === "foto" && e.id === LOCAL_ID);   // foto con el móvil (sim/movil.js)
  world.events.length = 0;
  overlay.update(dt);
  view.draw(world, LOCAL_ID, dt);
  if (tactil) tactil.update({ jugando: !pause.isOpen && !tapado(), p: world.players[LOCAL_ID], mapOpen: overlay.mapOpen });
  if (foto) hacerFoto(foto.fotoId);
}

// La foto es lo que se ve en pantalla justo ahora (en 3D, sin la interfaz). Se guarda en este navegador.
const fotoCanvas = document.createElement("canvas");
fotoCanvas.width = 240; fotoCanvas.height = 180;
function hacerFoto(id) {
  try {
    const src = view === view3D ? glCanvas : canvas;
    const c = fotoCanvas.getContext("2d"), sw = src.width, sh = src.height, k = Math.min(sw / 4, sh / 3);
    c.drawImage(src, (sw - 4 * k) / 2, (sh - 3 * k) / 2, 4 * k, 3 * k, 0, 0, 240, 180);
    guardarFoto(id, fotoCanvas.toDataURL("image/jpeg", 0.7));
  } catch (err) { console.warn("Foto:", err); }
}
function startLoop() {
  started = true; menuOpen = false;
  sonido.start();
  canvas.focus();
  last = performance.now();
  requestAnimationFrame(loop);
}

/* ---------- Menú de inicio: "Crear personaje" o "Continuar partida" ---------- */
function onStart(choice) {
  if (choice.look) localStorage.setItem("lacalle.look", JSON.stringify(choice.look));
  if (ONLINE) {
    connect(choice.mode === "new");   // "new": personaje nuevo en la cuenta; "continue": el guardado
    const look = choice.mode === "new" ? choice.look : null;
    net.ready.then(() => {
      world = net.world; LOCAL_ID = net.id;
      if (look) net.send({ type: "look", look });
      resetViews();
      startLoop();
      if (net.admin && !adminPanel) adminPanel = createAdminPanel(stage, net, () => world);
      if (choice.mode === "new") showTutorial(stage);   // tarjetas animadas de bienvenida (menu/tutorial.js)
    });
    return;
  }
  const saved = choice.mode === "continue" && loadGame();
  if (saved) {
    world = saved.world;
    LOCAL_ID = saved.playerId;
    resetViews();
    addFloat(world, world.players[LOCAL_ID], -30, "¡De vuelta al barrio!", "#ffb347");
  } else {
    deleteSave();
    newGame({ name: choice.name, look: choice.look });
    saveGame(world, LOCAL_ID);
    showTutorial(stage);   // tarjetas animadas de bienvenida (menu/tutorial.js); luego te recibe la Iaia Reme
  }
  startLoop();
}

const openMenu = online => createMenu({
  stage,
  hideCanvas: canvas,
  getView: () => view,
  online,
  onStart,
}).open();
// Online: primero la cuenta (usuario y contraseña), luego el menú
if (ONLINE) {
  // Si la página se ha recargado por una actualización, se vuelve directo a la partida
  const auto = takeAutoEnter();
  showLogin(stage, { auto }).then(acc => {
    account = acc;
    if (auto && acc.hasChar) { onStart({ mode: "continue" }); showArrival(stage); }
    else openMenu({ hasChar: acc.hasChar, name: acc.user });
  });
}
else openMenu(null);

// Guardado automático (solo en local): cada 15 s, al cambiar de pestaña y al cerrar
const autosave = () => { if (started && !net) saveGame(world, LOCAL_ID); };
setInterval(autosave, 15000);
document.addEventListener("visibilitychange", () => { if (document.hidden) autosave(); });
window.addEventListener("pagehide", autosave);

// Acceso para depurar desde la consola del navegador: calle.world, calle.send({...})
window.calle = { get world() { return world; }, get view() { return view.name; }, get renderer() { return view; }, pick: (sx, sy) => view.pickAt(sx, sy, world), send, get LOCAL_ID() { return LOCAL_ID; }, net, sonido, save: autosave };

// Instalable como app (manifest.webmanifest + sw.js en la raíz). Solo en https o en localhost.
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("sw.js").catch(err => console.warn("Service worker:", err));
}
