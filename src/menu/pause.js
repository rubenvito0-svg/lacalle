/* =====================================================================
   MENÚ DE PAUSA (tecla P)
   Capa DOM encima de #stage con la estética "neón de barrio" del menú de
   inicio y del HUD. En local para el mundo (main.js deja de llamar a
   tick); en online el barrio sigue, solo se abre el menú.

   Secciones: Continuar · Opciones (volumen, vista, pantalla completa) ·
   Controles · Créditos · Salir al menú. En online, a la derecha, quién
   está en el barrio (lo pide al servidor con net.who(): server/index.js).

   Mientras está abierto se queda con el teclado (fase de captura), así
   que el juego no se entera de nada de lo que pulsas.
   ===================================================================== */
import { repTitle, playerZone } from "../sim/player.js";
import { dayOf, clockText } from "../sim/clock.js";
import { openIdeas } from "./ideas.js";
import { TACTIL, calidad, setCalidad } from "../ajustes.js";

const FONTS = "https://fonts.googleapis.com/css2?family=Bungee&family=Permanent+Marker&display=swap";

const CSS = `
.lc-pause { position: absolute; inset: 0; z-index: 30; container-type: size; overflow: hidden; color: #f4ead8;
  font-family: system-ui, "Segoe UI", sans-serif; user-select: none; outline: none;
  background: linear-gradient(100deg, rgba(10,5,14,.92) 0%, rgba(10,5,14,.78) 45%, rgba(10,5,14,.55) 100%);
  backdrop-filter: blur(5px) saturate(.7); -webkit-backdrop-filter: blur(5px) saturate(.7);
  opacity: 0; pointer-events: none; transition: opacity .25s ease; }
.lc-pause.on { opacity: 1; pointer-events: auto; }
.lc-pause::before { content: ""; position: absolute; inset: -50%; pointer-events: none; opacity: .06;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
  animation: lc-p-grain .6s steps(4) infinite; }
@keyframes lc-p-grain { 0% { transform: translate(0,0); } 33% { transform: translate(-3%,2%); } 66% { transform: translate(2%,-3%); } 100% { transform: translate(1%,3%); } }
.lc-pause::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 40cqh; pointer-events: none;
  background: radial-gradient(60% 100% at 30% 100%, rgba(232,51,107,.22), transparent 70%); }

.lc-p-wrap { position: absolute; inset: 0; display: grid; grid-template-columns: minmax(0, 40fr) minmax(0, 60fr);
  gap: 4cqw; padding: 7cqh 5cqw 6cqh; box-sizing: border-box; }
.lc-p-left { display: flex; flex-direction: column; justify-content: center; gap: 1.2cqh; position: relative; z-index: 1; }
.lc-p-title { position: relative; margin: 0 0 6cqh; font-family: "Bungee", "Impact", "Arial Black", sans-serif; font-weight: 400;
  font-size: min(9cqw, 15cqh); line-height: .95; letter-spacing: .02em;
  background: linear-gradient(180deg, #ffe08a 0%, #ffb347 38%, #ff6a3d 62%, #e8336b 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-stroke: .18cqw #1b0f14;
  filter: drop-shadow(.3cqw .3cqw 0 #5b1630) drop-shadow(.3cqw .3cqw 0 #3e0f22) drop-shadow(0 0 2cqw rgba(255,110,60,.45)); }
.lc-pause.on .lc-p-title { animation: lc-p-slam .5s cubic-bezier(.2,.9,.25,1.25) both; }
@keyframes lc-p-slam { from { opacity: 0; transform: scale(1.4) translateY(-2cqh); filter: blur(8px); } }
.lc-p-tag { position: absolute; left: 1cqw; bottom: -3.2cqh; font-family: "Permanent Marker", "Segoe Script", cursive; font-size: min(2.6cqw, 4.6cqh);
  -webkit-text-stroke: 0; background: none; color: #2ef2dc; transform: rotate(-5deg); white-space: nowrap;
  text-shadow: 0 0 .6cqw rgba(46,242,220,.9), 0 0 2cqw rgba(46,242,220,.5), .2cqw .2cqw 0 #08302c; }
.lc-pause.on .lc-p-tag { animation: lc-p-spray .5s .35s ease-out both; }
@keyframes lc-p-spray { from { opacity: 0; clip-path: inset(0 100% 0 0); } to { opacity: 1; clip-path: inset(0 0 0 0); } }

.lc-p-btn { position: relative; display: flex; align-items: center; gap: 1.2cqw; width: min(100%, 36cqw); padding: 1.5cqh 2.2cqw;
  border: 0; cursor: pointer; text-align: left; color: #f4ead8; background: rgba(28,16,30,.7);
  font-family: "Bungee", "Impact", sans-serif; font-size: min(1.9cqw, 3.3cqh); letter-spacing: .05em;
  clip-path: polygon(3% 0, 100% 0, 97% 100%, 0 100%); transition: transform .15s ease, background .15s ease, color .15s; }
.lc-pause.on .lc-p-btn { animation: lc-p-slide .4s both; }
.lc-p-btn:nth-of-type(2) { animation-delay: .04s !important; } .lc-p-btn:nth-of-type(3) { animation-delay: .08s !important; }
.lc-p-btn:nth-of-type(4) { animation-delay: .12s !important; } .lc-p-btn:nth-of-type(5) { animation-delay: .16s !important; }
@keyframes lc-p-slide { from { opacity: 0; transform: translateX(-4cqw); } }
.lc-p-btn i { font-style: normal; display: inline-grid; place-items: center; min-width: 2.2cqw; height: 2.2cqw; font-size: .7em; color: #1b0f14;
  background: rgba(244,234,216,.85); clip-path: polygon(15% 0, 100% 0, 85% 100%, 0 100%); }
.lc-p-btn small { margin-left: auto; font-family: system-ui, sans-serif; font-size: .55em; letter-spacing: .04em; opacity: .6; }
.lc-p-btn.sel { background: linear-gradient(90deg, #ff6a3d, #e8336b); color: #fff; transform: translateX(1.2cqw) scale(1.03); }
.lc-p-btn.sel i { background: #1b0f14; color: #fff; }
.lc-p-btn.danger.sel { background: linear-gradient(90deg, #e8336b, #8a1a4a); }

.lc-p-right { position: relative; display: flex; flex-direction: column; justify-content: center; gap: 2cqh; min-height: 0; z-index: 1; }
.lc-p-card { position: relative; background: rgba(18,11,20,.85); padding: 2.6cqh 2.4cqw 2.4cqh;
  clip-path: polygon(2% 0, 100% 0, 98% 100%, 0 100%); box-shadow: inset 0 0 0 1.5px rgba(255,106,61,.45); }
.lc-p-card::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 3px; background: linear-gradient(90deg, #ffb347, #ff6a3d, #e8336b, transparent); }
.lc-p-card.cyan { box-shadow: inset 0 0 0 1.5px rgba(46,242,220,.45); }
.lc-p-card.cyan::before { background: linear-gradient(90deg, #2ef2dc, rgba(46,242,220,.2), transparent); }
.lc-pause.on .lc-p-card { animation: lc-p-up .45s .1s cubic-bezier(.2,.9,.25,1.1) both; }
/* Al refrescar los datos (reloj, conectados) no se repite la entrada: antes la tarjeta parpadeaba cada 2,5 s */
.lc-p-right.calm .lc-p-card, .lc-p-right.calm .lc-p-pl { animation: none; }
@keyframes lc-p-up { from { opacity: 0; transform: translateY(3cqh); } }
.lc-p-h { display: flex; align-items: baseline; gap: 1cqw; margin: 0 0 1.6cqh; font-family: "Bungee", "Impact", sans-serif; font-weight: 400;
  font-size: min(1.6cqw, 2.8cqh); letter-spacing: .06em; color: #ffb347; }
.lc-p-card.cyan .lc-p-h { color: #2ef2dc; }
.lc-p-h span { margin-left: auto; font-family: system-ui, sans-serif; font-size: .72em; letter-spacing: .02em; color: rgba(244,234,216,.6); }

/* Resumen de la partida */
.lc-p-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1.4cqw; }
.lc-p-stat b { display: block; font-family: "Bungee", "Impact", sans-serif; font-weight: 400; font-size: min(2.2cqw, 3.8cqh); line-height: 1.1;
  background: linear-gradient(180deg, #ffe08a, #ff6a3d 70%, #e8336b); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lc-p-stat span { font-size: min(1.05cqw, 1.9cqh); letter-spacing: .08em; text-transform: uppercase; color: rgba(244,234,216,.6); }
.lc-p-stat.v b { background: none; color: #c3a9ff; } .lc-p-stat.c b { background: none; color: #2ef2dc; }
.lc-p-where { margin-top: 1.4cqh; font-size: min(1.2cqw, 2.1cqh); color: rgba(244,234,216,.75); }

/* Jugadores conectados */
.lc-p-list { display: flex; flex-direction: column; gap: .8cqh; max-height: 34cqh; overflow: auto; padding-right: .6cqw; }
.lc-p-list::-webkit-scrollbar { width: 6px; } .lc-p-list::-webkit-scrollbar-thumb { background: rgba(46,242,220,.35); border-radius: 3px; }
.lc-p-pl { display: flex; align-items: center; gap: 1cqw; padding: .9cqh 1.2cqw; background: rgba(244,234,216,.05);
  clip-path: polygon(1% 0, 100% 0, 99% 100%, 0 100%); font-size: min(1.25cqw, 2.2cqh); animation: lc-p-slide .35s both; }
.lc-p-pl.me { background: rgba(46,242,220,.1); }
.lc-p-sw { flex: none; width: 2.4cqw; height: 2.4cqw; max-width: 4.2cqh; max-height: 4.2cqh; border-radius: 50%; border: 2px solid rgba(0,0,0,.5);
  box-shadow: 0 0 0 2px var(--acc, transparent); }
.lc-p-name { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lc-p-gang { font-family: "Bungee", "Impact", sans-serif; font-size: .72em; letter-spacing: .05em; padding: .25cqh .7cqw; color: #1b0f14;
  clip-path: polygon(8% 0, 100% 0, 92% 100%, 0 100%); white-space: nowrap; }
.lc-p-badge { font-family: "Bungee", "Impact", sans-serif; font-size: .7em; padding: .25cqh .7cqw; color: #fff; white-space: nowrap;
  background: linear-gradient(90deg, #ff6a3d, #e8336b); clip-path: polygon(8% 0, 100% 0, 92% 100%, 0 100%); }
.lc-p-zone { margin-left: auto; font-size: .85em; color: rgba(244,234,216,.55); white-space: nowrap; }
.lc-p-empty { color: rgba(244,234,216,.55); font-size: min(1.2cqw, 2.1cqh); }

/* Opciones */
.lc-p-row { display: flex; align-items: center; gap: 1.4cqw; margin: 1.4cqh 0; font-size: min(1.3cqw, 2.3cqh); }
.lc-p-row > label { width: 12cqw; color: rgba(244,234,216,.75); text-transform: uppercase; letter-spacing: .08em; font-size: .8em; }
.lc-p-row input[type=range] { flex: 1; accent-color: #ff6a3d; height: 2.2cqh; cursor: pointer; }
.lc-p-row output { width: 5cqw; text-align: right; font-family: "Bungee", "Impact", sans-serif; color: #ffb347; }
.lc-p-tog { border: 0; cursor: pointer; padding: .9cqh 1.6cqw; font-family: "Bungee", "Impact", sans-serif; font-size: .85em; letter-spacing: .05em;
  color: rgba(244,234,216,.75); background: rgba(244,234,216,.08); clip-path: polygon(6% 0, 100% 0, 94% 100%, 0 100%); transition: background .15s, color .15s; }
.lc-p-tog:hover { background: rgba(244,234,216,.16); color: #fff; }
.lc-p-tog.on { background: linear-gradient(90deg, #ff6a3d, #e8336b); color: #fff; }

/* Controles */
.lc-p-keys { display: grid; grid-template-columns: 1fr 1fr; gap: 1cqh 2.4cqw; font-size: min(1.2cqw, 2.1cqh); }
.lc-p-keys div { display: flex; align-items: center; gap: .8cqw; }
.lc-p-keys kbd { display: inline-grid; place-items: center; min-width: 2.4cqw; padding: .4cqh .6cqw; font: 700 .85em system-ui, sans-serif; color: #f4ead8;
  background: rgba(244,234,216,.12); border: 1px solid rgba(244,234,216,.35); border-bottom-width: 3px; border-radius: 5px; }

/* Créditos */
.lc-p-cred { display: grid; grid-template-columns: auto 1fr; gap: .6cqh 2cqw; font-size: min(1.2cqw, 2.1cqh); }
.lc-p-cred dt { color: #ffb347; text-transform: uppercase; letter-spacing: .08em; font-size: .8em; align-self: center; }
.lc-p-cred dd { margin: 0; }
.lc-p-by { margin: 1.6cqh 0 0; font-family: "Permanent Marker", cursive; color: #2ef2dc; font-size: min(1.8cqw, 3.2cqh); transform: rotate(-2deg);
  text-shadow: 0 0 .6cqw rgba(46,242,220,.6); }

/* Confirmar salida */
.lc-p-ask { font-size: min(1.4cqw, 2.4cqh); line-height: 1.5; }
.lc-p-ask .lc-p-tog { margin: 1.6cqh 1cqw 0 0; font-size: min(1.2cqw, 2.1cqh); padding: 1.2cqh 2cqw; }

.lc-p-foot { position: absolute; left: 5cqw; bottom: 2.6cqh; z-index: 1; font-size: min(1.05cqw, 1.9cqh); color: rgba(244,234,216,.5); letter-spacing: .04em; }
.lc-p-foot kbd { font: 700 .9em system-ui, sans-serif; padding: .1cqh .5cqw; border: 1px solid rgba(244,234,216,.35); border-radius: 4px; color: #f4ead8; }
.lc-p-live { position: absolute; right: 5cqw; top: 3cqh; z-index: 1; display: flex; align-items: center; gap: .8cqw; font-family: "Bungee", "Impact", sans-serif;
  font-size: min(1.1cqw, 2cqh); letter-spacing: .08em; color: #ff6a3d; }
.lc-p-live::before { content: ""; width: 1cqw; height: 1cqw; max-width: 12px; max-height: 12px; border-radius: 50%; background: #ff3d5a;
  box-shadow: 0 0 10px #ff3d5a; animation: lc-p-blink 1.2s ease-in-out infinite; }
@keyframes lc-p-blink { 50% { opacity: .25; } }
.lc-p-live[hidden] { display: none; }
`;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const euros = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " €";
const TAGS = ["Respira, nano", "Un cigarrito y seguimos", "La calle espera", "Tranqui, que no corre", "Ni la Local te ve aquí"];

const CONTROLS = [
  ["WASD", "moverse"], ["E / clic", "hablar, usar, entrar"], ["1-6", "elegir en un diálogo"], ["Espacio", "pegar"],
  ["T", "tratar con otro jugador"], ["Enter", "chat (online)"], ["G", "tirar el género si te persiguen"], ["M", "mapa del barrio"],
  ["V", "vista 3D / 2D"], ["F", "pantalla completa"], ["N", "silenciar"], ["− / +", "volumen"], ["P", "pausa"],
];
// En el móvil (input/tactil.js)
const CONTROLS_TACTIL = [
  ["Joystick", "moverse (pon el dedo en la mitad izquierda)"], ["Tocar", "hablar, usar, elegir en un diálogo"], ["👊", "pegar"],
  ["✋", "usar lo que tienes al lado"], ["🛴", "montar o bajar"], ["🍺", "tomarte algo"], ["🤝", "tratar con otro jugador"],
  ["🗑️", "tirar el género (si te persiguen)"], ["🗺️", "mapa: arrastra y pellizca"], ["📱", "el móvil"], ["💬", "chat (online)"], ["☰", "pausa"],
];
const CREDITS = [
  ["Idea y dirección", "Rubén y Claude"], ["Programación", "Rubén y Claude"], ["Barrio y gráficos 3D", "Rubén y Claude"],
  ["Personajes y bandas", "Rubén y Claude"], ["Economía y trapicheos", "Rubén y Claude"], ["Modo online", "Rubén y Claude"],
  ["Música y sonido", "Rubén y Claude"], ["Interfaz", "Rubén y Claude"], ["Cafés", "Rubén y Claude"],
];

/**
 * stage:     #stage
 * getWorld / getPlayer / getNet: estado actual (net es null en local)
 * sonido:    el de audio/index.js (volume, setVolume, muted, toggleMute)
 * toggleView, getViewName: vista 3D/2D
 * canOpen:   ¿se puede abrir ahora? (no en el menú de inicio, ni escribiendo en el chat...)
 * onQuit:    salir al menú de inicio
 */
export function createPause(stage, { getWorld, getPlayer, getNet, sonido, toggleView, getViewName, canOpen, onQuit }) {
  if (!document.getElementById("lc-pause-css")) {
    const st = document.createElement("style"); st.id = "lc-pause-css"; st.textContent = CSS;
    const f = document.createElement("link"); f.rel = "stylesheet"; f.href = FONTS;
    document.head.append(st, f);
  }
  const root = document.createElement("div");
  root.className = "lc-pause"; root.tabIndex = -1;
  root.innerHTML = `
    <div class="lc-p-live" hidden>EN DIRECTO · EL BARRIO NO PARA</div>
    <div class="lc-p-wrap">
      <div class="lc-p-left">
        <h1 class="lc-p-title">PAUSA<span class="lc-p-tag"></span></h1>
        <button class="lc-p-btn" data-a="resume"><i>P</i>Continuar<small>P · Esc</small></button>
        <button class="lc-p-btn" data-a="options"><i>♪</i>Opciones</button>
        <button class="lc-p-btn" data-a="controls"><i>⌨</i>Controles</button>
        <button class="lc-p-btn" data-a="credits"><i>★</i>Créditos</button>
        <button class="lc-p-btn" data-a="ideas"><i>💡</i>Ideas<small>buzón</small></button>
        <button class="lc-p-btn danger" data-a="quit"><i>⏏</i>Salir al menú</button>
      </div>
      <div class="lc-p-right"></div>
    </div>
    <div class="lc-p-foot"><kbd>W</kbd> <kbd>S</kbd> moverte · <kbd>Enter</kbd> elegir · <kbd>Esc</kbd> volver</div>`;
  stage.append(root);
  const $ = s => root.querySelector(s);
  const buttons = [...root.querySelectorAll(".lc-p-btn")];
  const right = $(".lc-p-right");
  let open = false, sel = 0, section = "home", whoTimer = 0, who = null, ideas = null;

  /* ---------- Paneles de la derecha ---------- */
  function homeCard() {
    const p = getPlayer(), w = getWorld();
    if (!p || !w) return "";
    const z = playerZone(p);
    return `<div class="lc-p-card"><h2 class="lc-p-h">TU CALLE <span>${esc(p.name || "Tú")}</span></h2>
      <div class="lc-p-stats">
        <div class="lc-p-stat"><b>${euros(p.money)}</b><span>dinero</span></div>
        <div class="lc-p-stat v"><b>${p.rep}</b><span>${esc(repTitle(p))}</span></div>
        <div class="lc-p-stat c"><b>${clockText(w)}</b><span>día ${dayOf(w)}</span></div>
        <div class="lc-p-stat"><b>${p.jobsDone || 0}</b><span>encargos</span></div>
      </div>
      <div class="lc-p-where">📍 ${esc(z.name)}${z.district ? ` · ${esc(z.district)}` : ""}${(p.homes || []).length ? ` · ${(p.homes || []).length} casa${p.homes.length > 1 ? "s" : ""}` : ""}</div></div>`;
  }
  function playersCard() {
    const net = getNet();
    if (!net) return "";
    let rows;
    if (!who) rows = `<div class="lc-p-empty">Preguntando quién anda por el barrio…</div>`;
    else if (!who.length) rows = `<div class="lc-p-empty">No hay nadie más. El barrio es tuyo.</div>`;
    else rows = who.map((q, i) => {
      const shirt = q.shirt || "#888", acc = q.gang ? q.gang.color : "transparent";
      return `<div class="lc-p-pl${q.me ? " me" : ""}" style="animation-delay:${Math.min(i, 10) * 30}ms">
        <span class="lc-p-sw" style="background:${esc(shirt)};--acc:${esc(acc)}"></span>
        <span class="lc-p-name">${esc(q.name)}${q.me ? " (tú)" : ""}</span>
        ${q.gang ? `<span class="lc-p-gang" style="background:${esc(q.gang.color)}">${esc(q.gang.tag || q.gang.name)}</span>` : ""}
        ${q.admin ? `<span class="lc-p-badge">ADMIN</span>` : ""}
        <span class="lc-p-zone">${esc(q.where || "")}</span></div>`;
    }).join("");
    return `<div class="lc-p-card cyan"><h2 class="lc-p-h">EN EL BARRIO <span>${who ? `${who.length} conectado${who.length === 1 ? "" : "s"}` : ""}</span></h2>
      <div class="lc-p-list">${rows}</div></div>`;
  }
  function optionsCard() {
    const v = Math.round((sonido.volume ?? 0.8) * 100), muted = sonido.muted, view = getViewName();
    return `<div class="lc-p-card"><h2 class="lc-p-h">OPCIONES</h2>
      <div class="lc-p-row"><label>Volumen</label><input type="range" min="0" max="100" step="10" value="${v}" data-o="vol"><output>${v}%</output></div>
      <div class="lc-p-row"><label>Sonido</label><button class="lc-p-tog${muted ? "" : " on"}" data-o="snd">${muted ? "Silenciado" : "Activado"}</button><span style="opacity:.55">N</span></div>
      <div class="lc-p-row"><label>Vista</label><button class="lc-p-tog${view === "3D" ? " on" : ""}" data-o="v3">3D</button><button class="lc-p-tog${view !== "3D" ? " on" : ""}" data-o="v2">2D</button><span style="opacity:.55">V</span></div>
      <div class="lc-p-row"><label>Gráficos</label><button class="lc-p-tog${calidad() === "alta" ? " on" : ""}" data-o="qa">Alta</button><button class="lc-p-tog${calidad() === "baja" ? " on" : ""}" data-o="qb">Baja</button><span style="opacity:.55">${calidad() === "baja" ? "sin sombras, para móviles flojos" : "la de siempre"}</span></div>
      <div class="lc-p-row"><label>Pantalla</label><button class="lc-p-tog${document.fullscreenElement ? " on" : ""}" data-o="fs">${document.fullscreenElement ? "Completa" : "Ventana"}</button><span style="opacity:.55">F</span></div>
    </div>`;
  }
  const controlsCard = () => `<div class="lc-p-card"><h2 class="lc-p-h">CONTROLES</h2><div class="lc-p-keys">${
    (TACTIL ? CONTROLS_TACTIL : CONTROLS).map(([k, t]) => `<div>${k.split(" / ").map(x => `<kbd>${esc(x)}</kbd>`).join(" ")}<span>${esc(t)}</span></div>`).join("")}</div></div>`;
  const creditsCard = () => `<div class="lc-p-card"><h2 class="lc-p-h">CRÉDITOS <span>LA CALLE · València 2026</span></h2><dl class="lc-p-cred">${
    CREDITS.map(([r, w]) => `<dt>${esc(r)}</dt><dd>${esc(w)}</dd>`).join("")}</dl><p class="lc-p-by">un juego de Rubén Ruiz</p></div>`;
  const quitCard = () => `<div class="lc-p-card"><h2 class="lc-p-h">¿TE PIRAS?</h2><div class="lc-p-ask">${
    getNet() ? "Tu personaje se queda guardado en el servidor. Vuelves al menú de inicio." : "Se guarda la partida y vuelves al menú de inicio."}
    <br><button class="lc-p-tog on" data-o="quit">Sí, al menú</button><button class="lc-p-tog" data-o="stay">Mejor me quedo</button></div></div>`;

  // render(): pinta el panel con su animación de entrada. refresh(): solo actualiza datos, sin animar
  // y sin tocar nada si no ha cambiado (si no, el panel "aparece y desaparece" a cada refresco).
  function html() {
    const parts = { home: () => homeCard() + playersCard(), options: optionsCard, controls: controlsCard, credits: creditsCard, quit: quitCard };
    return (parts[section] || parts.home)();
  }
  function render() { right.classList.remove("calm"); right.innerHTML = html(); }
  function refresh() {
    const h = html();
    if (h === right.innerHTML) return;
    right.classList.add("calm"); right.innerHTML = h;
  }
  function refreshWho() {
    const net = getNet();
    if (!net || !open || typeof net.who !== "function") return;
    net.who().then(list => { if (!open) return; who = list; if (section === "home") refresh(); }).catch(() => {});
  }

  function select(i) {
    sel = (i + buttons.length) % buttons.length;
    buttons.forEach((b, k) => b.classList.toggle("sel", k === sel));
  }
  function act(a) {
    if (a === "resume") return close();
    if (a === "ideas") { if (!ideas) ideas = openIdeas(root, { donde: "pausa", onClose: () => { ideas = null; root.focus(); } }); return; }
    section = section === a && a !== "quit" ? "home" : a;
    render();
  }
  buttons.forEach((b, i) => {
    b.addEventListener("mouseenter", () => select(i));
    b.addEventListener("click", () => { select(i); act(b.dataset.a); });
  });
  right.addEventListener("input", e => {
    if (e.target.dataset.o !== "vol") return;
    const v = sonido.setVolume ? sonido.setVolume(+e.target.value / 100) : 0;
    e.target.nextElementSibling.textContent = `${Math.round(v * 100)}%`;
  });
  right.addEventListener("click", e => {
    const o = e.target.dataset && e.target.dataset.o;
    if (!o) return;
    if (o === "snd" && sonido.toggleMute) sonido.toggleMute();
    if ((o === "v3" && getViewName() !== "3D") || (o === "v2" && getViewName() === "3D")) toggleView();
    if (o === "fs") { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); setTimeout(render, 200); }
    if (o === "qa" || o === "qb") setCalidad(o === "qa" ? "alta" : "baja");   // render/three3d.js la aplica al momento
    if (o === "quit") { close(); onQuit(); return; }
    if (o === "stay") { section = "home"; }
    render();
  });

  // Teclado: P abre y cierra; abierto, se queda con todas las teclas
  function onKey(e) {
    const typing = /INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== "range";
    if (!open) {
      if (e.type === "keydown" && e.code === "KeyP" && !e.repeat && !typing && canOpen()) { e.preventDefault(); e.stopImmediatePropagation(); show(); }
      return;
    }
    // Con el buzón de ideas abierto, el teclado es suyo (se escribe en él); Esc lo cierra
    if (ideas) {
      if (e.type === "keydown" && e.code === "Escape") { e.preventDefault(); ideas.close(); }
      e.stopImmediatePropagation();
      return;
    }
    e.stopImmediatePropagation();
    if (e.type !== "keydown") return;
    if (e.code === "KeyP") { e.preventDefault(); close(); }
    else if (e.code === "Escape" || e.code === "Backspace") { e.preventDefault(); section !== "home" ? (section = "home", render()) : close(); }
    else if (["ArrowUp", "KeyW"].includes(e.code)) { e.preventDefault(); select(sel - 1); }
    else if (["ArrowDown", "KeyS"].includes(e.code)) { e.preventDefault(); select(sel + 1); }
    else if (["Enter", "Space", "KeyE"].includes(e.code)) { e.preventDefault(); act(buttons[sel].dataset.a); }
    else if (e.code === "KeyF") { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
  }
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);

  function show() {
    if (open) return;
    open = true; section = "home"; who = null;
    window.dispatchEvent(new Event("blur"));        // suelta las teclas de movimiento que estuvieran pulsadas (input.js)
    $(".lc-p-tag").textContent = TAGS[Math.floor(Math.random() * TAGS.length)];
    $(".lc-p-live").hidden = !getNet();
    root.classList.remove("on"); void root.offsetWidth;   // reinicia las animaciones de entrada
    root.classList.add("on");
    select(0); render(); root.focus();
    refreshWho();
    clearInterval(whoTimer); whoTimer = setInterval(() => { refreshWho(); if (section === "home" && !getNet()) refresh(); }, 2500);
  }
  function close() {
    if (!open) return;
    open = false;
    if (ideas) ideas.close();
    clearInterval(whoTimer);
    root.classList.remove("on");
    const c = stage.querySelector("#game"); if (c) c.focus();
  }

  return { get isOpen() { return open; }, open: show, close, toggle: () => (open ? close() : show()) };
}
