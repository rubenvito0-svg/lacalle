/* =====================================================================
   TUTORIAL DE BIENVENIDA (tarjetas animadas al crear personaje)
   Estilo "neón de barrio" como el menú y el HUD: Bungee con degradado
   naranja-rosa, firmas en Permanent Marker turquesa, paneles inclinados.
   Los dibujos son HTML/CSS animado (sin imágenes externas).
   Mientras está abierto se queda con el teclado (no llega al juego).
   Luego la Iaia Reme te recibe en la plaza (sim/missions.js).
   ===================================================================== */
import { TACTIL } from "../ajustes.js";

const CSS = `
.lc-tut { position: absolute; inset: 0; z-index: 20; container-type: size; overflow: hidden;
  display: flex; align-items: center; justify-content: center; user-select: none;
  font-family: system-ui, "Segoe UI", sans-serif; color: #f4ead8;
  background: radial-gradient(90% 70% at 50% 60%, rgba(40,16,34,.72) 0%, rgba(10,6,12,.9) 100%);
  animation: lcTutIn .5s ease both; }
.lc-tut.out { animation: lcTutOut .45s ease both; }
@keyframes lcTutIn { from { opacity: 0 } to { opacity: 1 } }
@keyframes lcTutOut { to { opacity: 0; transform: scale(1.04) } }
.lc-tut::before { content: ""; position: absolute; inset: 0; pointer-events: none; opacity: .5;
  background: repeating-linear-gradient(0deg, rgba(255,255,255,.025) 0 2px, transparent 2px 4px); }

.lc-tut-card { position: relative; width: min(64cqw, 760px); min-height: 56cqh; padding: 3.2cqh 3.4cqw 2.6cqh;
  background: rgba(18,11,20,.92); clip-path: polygon(2.2cqw 0, 100% 0, calc(100% - 2.2cqw) 100%, 0 100%);
  box-shadow: 0 0 0 2px #e8336b inset; display: grid; grid-template-columns: 1fr 1.1fr; gap: 2.6cqw; align-items: center; }
.lc-tut-card.enter { animation: lcCard .55s cubic-bezier(.2,1.4,.4,1) both; }
@keyframes lcCard { from { opacity: 0; transform: translateX(8cqw) rotate(2deg) scale(.94) } to { opacity: 1; transform: none } }
.lc-tut-card::after { content: ""; position: absolute; inset: 0; pointer-events: none;
  box-shadow: 0 0 2.4cqw rgba(232,51,107,.55) inset; }

.lc-tut-num { position: absolute; top: 1.6cqh; right: 3.4cqw; font-family: "Bungee", "Impact", sans-serif;
  font-size: 1.3cqw; color: rgba(244,234,216,.45); letter-spacing: .1em; }
.lc-tut-tag { font-family: "Permanent Marker", "Segoe Script", cursive; color: #2ef2dc; font-size: 2.1cqw;
  transform: rotate(-4deg); transform-origin: left; display: inline-block;
  text-shadow: 0 0 .6cqw rgba(46,242,220,.8), 0 0 1.6cqw rgba(46,242,220,.4); }
.lc-tut h2 { margin: .6cqh 0 1.4cqh; font-family: "Bungee", "Impact", sans-serif; font-weight: normal; font-size: 3.4cqw; line-height: 1.05;
  background: linear-gradient(180deg, #ffe08a 0%, #ffb347 38%, #ff6a3d 62%, #e8336b 100%); -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(.2cqw .2cqw 0 #5b1630); }
.lc-tut p { margin: 0 0 1cqh; font-size: 1.45cqw; line-height: 1.45; color: rgba(244,234,216,.88); }
.lc-tut p b { color: #ffe08a; font-weight: 700; }

/* Ilustración: es su propio contenedor, así que aquí cqw/cqh son % del recuadro del dibujo */
.lc-tut-art { position: relative; height: 38cqh; border-radius: 1cqw; overflow: hidden; container-type: size;
  background: radial-gradient(120% 100% at 50% 100%, #3b1f2b 0%, #1a1420 70%); border: 1px solid rgba(255,255,255,.08); }
.lc-tut-art * { position: absolute; }
.lc-key { display: grid; place-items: center; width: 14cqw; height: 14cqw; border-radius: 2.2cqw;
  font-family: "Bungee", "Impact", sans-serif; font-size: 6cqw; color: #f4ead8;
  background: linear-gradient(#3a2a3a, #241824); box-shadow: 0 1.6cqw 0 #120a12, 0 0 0 2px rgba(255,255,255,.12) inset; }
.lc-key.wide { width: 50cqw; font-size: 4.6cqw; }
.lc-key.press { animation: lcPress 2.4s infinite; }
.lc-stick { position: absolute; width: 26cqw; height: 26cqw; border-radius: 50%; border: .5cqw solid rgba(46,242,220,.6);
  background: rgba(20,18,15,.4); }
.lc-stick-pomo { position: absolute; left: 50%; top: 50%; width: 11cqw; height: 11cqw; margin: -5.5cqw; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffb347, #e8336b); animation: lcStick 2.4s ease-in-out infinite; }
@keyframes lcStick { 0%, 100% { transform: translate(0, 0); } 20% { transform: translate(0, -7cqw); } 45% { transform: translate(7cqw, 0); }
  70% { transform: translate(0, 7cqw); } 85% { transform: translate(-7cqw, 0); } }
@keyframes lcPress { 0%, 18%, 100% { transform: translateY(0); box-shadow: 0 1.6cqw 0 #120a12, 0 0 0 2px rgba(255,255,255,.12) inset; color: #f4ead8 }
  6%, 12% { transform: translateY(1.4cqw); box-shadow: 0 .2cqw 0 #120a12, 0 0 4cqw #2ef2dc, 0 0 0 2px #2ef2dc inset; color: #2ef2dc } }
.lc-dot { width: 8cqw; height: 8cqw; border-radius: 50%; border: 1.1cqw solid #fff; box-sizing: border-box; }
.lc-bubble { padding: 2.4cqh 3cqw; border-radius: 3cqw; background: #f4ead8; color: #1b0f14; font-weight: 800; font-size: 4.2cqw; white-space: nowrap; }
.lc-pop { animation: lcPop 2.4s infinite; transform-origin: bottom left; }
@keyframes lcPop { 0%, 15% { transform: scale(0); opacity: 0 } 25%, 80% { transform: scale(1); opacity: 1 } 92%, 100% { transform: scale(.6); opacity: 0 } }
.lc-bang { font-family: "Bungee", "Impact", sans-serif; font-size: 8cqw; color: #1b0f14; background: #ffe08a; width: 11cqw; height: 11cqw;
  display: grid; place-items: center; border-radius: 2cqw; animation: lcBounce 1s ease-in-out infinite; box-shadow: 0 0 4cqw rgba(255,224,138,.8); }
@keyframes lcBounce { 50% { transform: translateY(-4cqh) } }
.lc-walk { animation: lcWalk 4.8s ease-in-out infinite; }
@keyframes lcWalk { 0%, 100% { transform: translate(0,0) } 25% { transform: translate(0,-14cqh) } 50% { transform: translate(34cqw,-14cqh) } 75% { transform: translate(34cqw,0) } }
.lc-coin { font-family: "Bungee", "Impact", sans-serif; font-size: 8cqw; color: #ffe08a; text-shadow: 0 0 3cqw rgba(255,224,138,.8); opacity: 0; animation: lcFly 2.4s infinite; }
@keyframes lcFly { 0% { opacity: 0; transform: translate(0,0) scale(.6) } 15% { opacity: 1 } 70% { opacity: 1; transform: translate(var(--dx), var(--dy)) scale(1.1) } 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(1.1) } }
.lc-cash { font-family: "Bungee", "Impact", sans-serif; font-size: 10cqw; color: #7fe08a; text-shadow: 0 0 4cqw rgba(127,224,138,.6); animation: lcBounce 2.4s ease-in-out infinite; }
.lc-bar { height: 7cqh; border-radius: 4cqh; background: #2a1e28; overflow: hidden; box-shadow: 0 0 0 2px rgba(255,255,255,.1) inset; }
.lc-bar i { position: absolute; left: 0; top: 0; bottom: 0; width: 0; border-radius: 4cqh; animation: lcHeat 4s ease-in infinite;
  background: linear-gradient(90deg, #8fbf6a, #ffb04d 55%, #ff5a5a); }
@keyframes lcHeat { 0% { width: 4% } 70%, 85% { width: 92% } 100% { width: 4% } }
.lc-heatlbl { font-family: "Bungee", "Impact", sans-serif; font-size: 4.4cqw; color: rgba(244,234,216,.6); }
.lc-siren { width: 16cqw; height: 4.5cqh; border-radius: 2cqh; animation: lcSiren .5s steps(1) infinite; }
@keyframes lcSiren { 0% { background: #ff3b3b; box-shadow: 0 0 7cqw #ff3b3b, -10cqw 0 9cqw rgba(255,59,59,.5) } 50% { background: #3b7bff; box-shadow: 0 0 7cqw #3b7bff, 10cqw 0 9cqw rgba(59,123,255,.5) } }
.lc-car { width: 36cqw; height: 17cqh; border-radius: 3cqh; background: #e9eef5; box-shadow: 0 0 0 1cqh #1b2a4a inset; animation: lcDrive 4s linear infinite; }
.lc-car b { position: absolute; inset: 0; display: grid; place-items: center; font-weight: 900; font-size: 4.2cqw; color: #1b3a8a; letter-spacing: .1em; }
@keyframes lcDrive { from { transform: translateX(-40cqw) } to { transform: translateX(110cqw) } }
.lc-door { width: 17cqw; height: 40cqh; border-radius: 1.6cqw 1.6cqw 0 0; background: #5b3a2a; box-shadow: 0 0 0 1cqw #2a1a12 inset, 0 0 6cqw rgba(255,179,71,.35); }
.lc-pow { font-family: "Bungee", "Impact", sans-serif; font-size: 12cqw; color: #ffe08a; -webkit-text-stroke: .5cqw #5b1630;
  animation: lcPow 1.6s infinite; text-shadow: .8cqw .8cqw 0 #e8336b; }
@keyframes lcPow { 0%, 30% { transform: scale(0) rotate(-20deg); opacity: 0 } 40% { transform: scale(1.3) rotate(-8deg); opacity: 1 } 70% { transform: scale(1) rotate(-8deg); opacity: 1 } 100% { opacity: 0 } }
.lc-fist { font-size: 15cqw; animation: lcJab 1.6s infinite; }
@keyframes lcJab { 0%, 20%, 60%, 100% { transform: translateX(0) } 35% { transform: translateX(16cqw) } }
.lc-sky { inset: 0; animation: lcSky 8s ease-in-out infinite; }
@keyframes lcSky { 0%, 35% { background: linear-gradient(#ffb347, #ff6a3d 60%, #3b1f2b) } 50%, 85% { background: linear-gradient(#0e1030, #1a1440 60%, #120a18) } 100% { background: linear-gradient(#ffb347, #ff6a3d 60%, #3b1f2b) } }
.lc-orbit { left: 50%; top: 85%; width: 0; height: 0; animation: lcOrbit 8s ease-in-out infinite; }
@keyframes lcOrbit { 0%, 35% { transform: rotate(-25deg) } 50%, 85% { transform: rotate(-180deg) } 100% { transform: rotate(-385deg) } }
.lc-sun, .lc-moon { width: 15cqw; height: 15cqw; border-radius: 50%; left: -7.5cqw; top: -7.5cqw; }
.lc-sun { transform: translateY(-60cqh); background: #ffe08a; box-shadow: 0 0 9cqw #ffb347; }
.lc-moon { transform: translateY(60cqh) rotate(180deg); background: #e6ecff; box-shadow: 0 0 7cqw #9fb6ff; }
.lc-roofs { left: 0; right: 0; bottom: 0; height: 34cqh; background: #120a12;
  clip-path: polygon(0 40%, 10% 40%, 10% 10%, 22% 10%, 22% 50%, 34% 50%, 34% 0, 46% 0, 46% 35%, 60% 35%, 60% 15%, 72% 15%, 72% 45%, 84% 45%, 84% 5%, 100% 5%, 100% 100%, 0 100%); }
.lc-win { width: 3cqw; height: 4cqh; background: #ffd34d; box-shadow: 0 0 3cqw #ffd34d; animation: lcWin 8s infinite; }
@keyframes lcWin { 0%, 40% { opacity: 0 } 50%, 85% { opacity: 1 } 100% { opacity: 0 } }
.lc-reme { width: 40cqh; height: 40cqh; border-radius: 50%; background: radial-gradient(circle at 50% 38%, #f2c9a0 0 30%, #e8b4d8 31% 100%);
  box-shadow: 0 0 0 1.5cqh #fff, 0 0 9cqw rgba(232,180,216,.7); animation: lcBounce 1.6s ease-in-out infinite; }
.lc-hand { font-size: 13cqw; animation: lcWave 1s ease-in-out infinite; transform-origin: 70% 90%; }
@keyframes lcWave { 50% { transform: rotate(22deg) } }

/* Pie: puntos y botones */
.lc-tut-foot { grid-column: 1 / -1; display: flex; align-items: center; gap: 1.2cqw; margin-top: 1.2cqh; }
.lc-tut-dots { display: flex; gap: .6cqw; flex: 1; }
.lc-tut-dots i { width: .9cqw; height: .9cqw; border-radius: 50%; background: rgba(244,234,216,.2); transition: all .3s; }
.lc-tut-dots i.on { background: #2ef2dc; box-shadow: 0 0 .8cqw #2ef2dc; width: 2.4cqw; border-radius: .5cqw; }
.lc-tut-dots i.done { background: #e8336b; }
.lc-tut-btn { font: inherit; font-size: 1.3cqw; font-weight: 700; cursor: pointer; border: 0; color: #f4ead8; padding: 1.1cqh 1.6cqw;
  background: rgba(255,255,255,.07); clip-path: polygon(.8cqw 0, 100% 0, calc(100% - .8cqw) 100%, 0 100%); }
.lc-tut-btn:hover { background: rgba(255,255,255,.14); }
.lc-tut-btn.go { background: linear-gradient(90deg, #ff6a3d, #e8336b); color: #fff; padding: 1.1cqh 2.4cqw; }
.lc-tut-btn.go:hover { filter: brightness(1.12); }
.lc-tut-btn small { opacity: .6; font-weight: 400; margin-left: .4cqw; }
`;

// Cada tarjeta: etiqueta en "spray", título, texto y su dibujo animado
const CARDS = [
  { tag: "Benvingut", title: "Muévete por el barri",
    text: (TACTIL ? "Con el <b>joystick</b> (el dedo en la mitad izquierda) te mueves." : "Con <b>WASD</b> o las <b>flechas</b> te mueves.") + " El barrio es grande: calles, plazas, el mercado, el Port...",
    art: (TACTIL ? `<div class="lc-stick" style="left:22%;top:12%"><div class="lc-stick-pomo"></div></div>
          <div class="lc-key wide" style="left:52%;top:20%;width:34cqw;font-size:3.4cqw">PULGAR IZQ.</div>`
    : `<div class="lc-key press" style="left:43%;top:8%;animation-delay:0s">W</div>
          <div class="lc-key press" style="left:27%;top:32%;animation-delay:.6s">A</div>
          <div class="lc-key press" style="left:43%;top:32%;animation-delay:1.2s">S</div>
          <div class="lc-key press" style="left:59%;top:32%;animation-delay:1.8s">D</div>`) + `
          <div class="lc-dot lc-walk" style="left:30%;top:78%;background:#2ef2dc"></div>` },
  { tag: "¿Qué pasa, nano?", title: "Habla con la gente",
    text: (TACTIL ? "Acércate y toca <b>✋ USAR</b> (o tócale a él). Elige respuesta tocándola." : "Acércate y pulsa <b>E</b> (o haz clic). Elige respuesta con <b>1-6</b>.") + " El <b>!</b> amarillo marca a quién buscas.",
    art: `<div class="lc-bang" style="left:12%;top:8%">!</div>
          <div class="lc-dot" style="left:13.5%;top:30%;background:#e8b4d8"></div>
          <div class="lc-bubble lc-pop" style="left:27%;top:14%">¡Xe, nano! ¿Qué tal?</div>
          <div class="lc-dot" style="left:13.5%;top:68%;background:#2ef2dc"></div>
          <div class="lc-key press" style="left:30%;top:62%">${TACTIL ? "✋" : "E"}</div>` },
  { tag: "Compra barato", title: "...y vende caro",
    text: "Los contactos con <b>€</b> encima te compran o te venden. <b>Regatea</b> para sacar más, pero sin pasarte, que se mosquean.",
    art: `<div class="lc-dot" style="left:10%;top:28%;background:#6c7a3a"></div>
          <div class="lc-dot" style="left:80%;top:28%;background:#5aa0a0"></div>
          <div class="lc-coin" style="left:20%;top:22%;--dx:52cqw;--dy:0">€</div>
          <div class="lc-coin" style="left:20%;top:22%;--dx:52cqw;--dy:-10cqh;animation-delay:.8s">€</div>
          <div class="lc-coin" style="left:20%;top:22%;--dx:52cqw;--dy:10cqh;animation-delay:1.6s">€</div>
          <div class="lc-cash" style="left:14%;top:62%">12€ → 25€</div>` },
  { tag: "Ojo con la Local", title: "El calor",
    text: "Trapichear da <b>calor</b>. Si pasa la raya y la patrulla te ve, te cachean. Métete en un <b>portal</b> o guarda el género en un <b>escondite</b>.",
    art: `<div class="lc-heatlbl" style="left:8%;top:6%">CALOR</div>
          <div class="lc-bar" style="left:8%;right:8%;top:20%"><i></i></div>
          <div style="left:50%;top:16%;width:2px;height:15cqh;background:rgba(255,255,255,.6)"></div>
          <div class="lc-door" style="right:8%;bottom:0"></div>
          <div class="lc-car" style="left:0;top:56%"><b>POLICÍA</b><div class="lc-siren" style="left:10cqw;top:-5cqh"></div></div>` },
  { tag: "¡Pam!", title: "Las peleas",
    text: (TACTIL ? "Con <b>👊 PEGAR</b> pegas" : "Con <b>Espacio</b> pegas") + " al que tengas delante. Ganar una pelea justa da reputación; pegar a quien no se defiende, te la quita.",
    art: `<div class="lc-fist" style="left:10%;top:22%">👊</div>
          <div class="lc-pow" style="left:46%;top:16%">¡POW!</div>
          <div class="lc-key wide press" style="left:25%;top:68%">${TACTIL ? "👊 PEGAR" : "ESPACIO"}</div>` },
  { tag: "El barri no dorm", title: "Mapa, día y noche",
    text: (TACTIL ? "<b>🗺️ MAPA</b> abre el mapa:" : "<b>M</b> abre el mapa:") + " la <b>★</b> es adonde tienes que ir. Un día dura 10 minutos y de noche todo cambia: más fiesta, menos ojos.",
    art: `<div class="lc-sky"></div>
          <div class="lc-orbit"><div class="lc-sun"></div><div class="lc-moon"></div></div>
          <div class="lc-roofs"></div>
          <div class="lc-win" style="left:40%;bottom:12%"></div><div class="lc-win" style="left:75%;bottom:8%"></div><div class="lc-win" style="left:15%;bottom:6%"></div>
          <div class="lc-key press" style="right:5%;top:6%">${TACTIL ? "🗺️" : "M"}</div>` },
  { tag: "Te están esperando", title: "La Iaia Reme",
    text: "En la plaza te espera la <b>Iaia Reme</b>: te enseñará el barrio con unas misiones cortas, con premio. Si ya te lo sabes, dile que pasas.",
    art: `<div class="lc-reme" style="left:calc(50% - 20cqh);top:8%"></div>
          <div class="lc-hand" style="left:calc(50% + 16cqh);top:6%">👋</div>
          <div class="lc-bubble lc-pop" style="left:16%;top:66%">¡Ehhh, tú! ¡Nano! Ven p'acá</div>` },
];

let styled = false;
function addStyles() {
  if (styled) return;
  styled = true;
  const s = document.createElement("style");
  s.textContent = CSS;
  document.head.append(s);
}

// Muestra las tarjetas sobre el juego. Devuelve una promesa que se cumple al cerrarlas.
export function showTutorial(stage) {
  addStyles();
  return new Promise(resolve => {
    const root = document.createElement("div");
    root.className = "lc-tut";
    stage.append(root);
    let i = 0, closing = false;

    function render() {
      const c = CARDS[i], last = i === CARDS.length - 1;
      root.innerHTML = `
        <div class="lc-tut-card enter">
          <div class="lc-tut-num">${i + 1} / ${CARDS.length}</div>
          <div><span class="lc-tut-tag">${c.tag}</span><h2>${c.title}</h2><p>${c.text}</p></div>
          <div class="lc-tut-art">${c.art}</div>
          <div class="lc-tut-foot">
            <div class="lc-tut-dots">${CARDS.map((_, k) => `<i class="${k === i ? "on" : k < i ? "done" : ""}"></i>`).join("")}</div>
            ${last ? "" : `<button class="lc-tut-btn" data-a="skip">Saltar${TACTIL ? "" : "<small>Esc</small>"}</button>`}
            ${i > 0 ? `<button class="lc-tut-btn" data-a="prev">Atrás</button>` : ""}
            <button class="lc-tut-btn go" data-a="next">${last ? "¡A la calle!" : "Siguiente"}${TACTIL ? "" : "<small>E</small>"}</button>
          </div>
        </div>`;
    }
    function go(d) {
      if (closing) return;
      const n = i + d;
      if (n < 0) return;
      if (n >= CARDS.length) return close();
      i = n; render();
    }
    function close() {
      if (closing) return;
      closing = true;
      window.removeEventListener("keydown", onKey, true);
      root.classList.add("out");
      setTimeout(() => { root.remove(); resolve(); }, 450);
    }
    // El teclado es del tutorial mientras está abierto (no llega al juego)
    function onKey(e) {
      if (e.code === "KeyF") return;   // pantalla completa sí
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (["KeyE", "Enter", "Space", "ArrowRight", "KeyD"].includes(e.code)) go(1);
      else if (["ArrowLeft", "KeyA", "Backspace"].includes(e.code)) go(-1);
      else if (e.code === "Escape") close();
    }
    root.addEventListener("click", e => {
      const a = e.target.closest("[data-a]");
      if (!a) return;
      if (a.dataset.a === "next") go(1);
      else if (a.dataset.a === "prev") go(-1);
      else close();
    });
    window.addEventListener("keydown", onKey, true);
    render();
  });
}
