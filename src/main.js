/* =====================================================================
   ARRANQUE (modo un jugador, todo en local)

   Flujo de cada fotograma:
     entrada ──acciones──▶ simulación (world) ──eventos──▶ render
   En online: las acciones viajarán al servidor, el servidor ejecutará
   tick() y devolverá el estado; el cliente solo dibujará.

   Hay dos vistas intercambiables con la tecla V: 3D (por defecto) y 2D.
   Ambas comparten la capa de interfaz (HUD, diálogos, etiquetas).
   ===================================================================== */
import { createWorld, addPlayer } from "./sim/world.js";
import { dispatch } from "./sim/actions.js";
import { tick } from "./sim/update.js";
import { createOverlay } from "./render/overlay.js";
import { createRenderer2D } from "./render/canvas2d.js";
import { createInput } from "./input/input.js";
import { connectOnline } from "./net/client.js";

// Modo online: abre la página con ?online (o ?online=ws://servidor/ws para otro servidor).
// Con &nombre=Pepe eliges cómo te ven los demás.
const params = new URLSearchParams(location.search);
const net = params.has("online") ? connectOnline({
  url: params.get("online") || `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`,
  name: params.get("nombre") || localStorage.getItem("lacalle.nombre") || "",
  onStatus: (st, why) => console.log("[online]", st, why || ""),
}) : null;
if (net && params.get("nombre")) localStorage.setItem("lacalle.nombre", params.get("nombre"));

let LOCAL_ID = "local";
const canvas = document.getElementById("game");
const glCanvas = document.getElementById("gl");

const overlay = createOverlay(canvas);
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
function newGame() {
  if (net) net.restart();
  else {
    world = createWorld(Date.now());
    addPlayer(world, LOCAL_ID);
  }
  overlay.reset();
  view2D.reset();
  if (view3D) view3D.reset();
}

const send = action => net ? net.send(action) : dispatch(world, LOCAL_ID, action);

const input = createInput(canvas, {
  getWorld: () => world,
  getPlayer: () => world.players[LOCAL_ID],
  send,
  restart: newGame,
  toggleView: () => { if (view3D) setView(view === view3D ? view2D : view3D); },
  overlay,
  pickAt: (sx, sy) => view.pickAt(sx, sy, world),
});

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  send({ type: "move", ...input.moveVector() });
  if (net) { world = net.world; LOCAL_ID = net.id; net.frame(dt); }   // en online el servidor simula; aquí solo se suaviza
  else tick(world, dt);
  overlay.consume(world.events);
  world.events.length = 0;
  overlay.update(dt);
  view.draw(world, LOCAL_ID, dt);

  requestAnimationFrame(loop);
}

if (net) {
  net.ready.then(() => { world = net.world; LOCAL_ID = net.id; canvas.focus(); requestAnimationFrame(loop); });
} else {
  newGame();
  canvas.focus();
  requestAnimationFrame(loop);
}

// Acceso para depurar desde la consola del navegador: calle.world, calle.send({...})
window.calle = { get world() { return world; }, get view() { return view.name; }, get renderer() { return view; }, pick: (sx, sy) => view.pickAt(sx, sy, world), send, get LOCAL_ID() { return LOCAL_ID; }, net };
