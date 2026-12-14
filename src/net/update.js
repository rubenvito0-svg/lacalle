/* =====================================================================
   ACTUALIZACIONES EN VIVO (solo online)
   Cuando se publica una versión nueva del juego, el servidor avisa a todos
   ({ t: "update" }) antes de apagarse. Sale una animación de "el barrio se
   renueva", y cuando el servidor nuevo contesta con otra versión la página
   se recarga sola y te devuelve a la partida sin pasar por el menú.
   ===================================================================== */
const AUTO_KEY = "lacalle.autoentrar";

const CSS = `
.lc-upd { position: absolute; inset: 0; z-index: 70; overflow: hidden; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 18px; font-family: system-ui, "Segoe UI", sans-serif; color: #f3e9dc;
  background: #0d0b10; opacity: 0; transition: opacity .6s ease; }
.lc-upd.on { opacity: 1; }
.lc-upd .sky { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 120%, #ff8a3d55 0%, #3a1f4a55 35%, transparent 70%); }
.lc-upd .skyline { position: absolute; left: 0; right: 0; bottom: 5%; height: 38%; display: flex; align-items: flex-end; gap: 2px; padding: 0 2%; }
.lc-upd .bld { flex: 1; background: #17131d; border-top: 2px solid #2b2335; position: relative;
  transform: scaleY(0); transform-origin: bottom; animation: lc-rise .9s cubic-bezier(.2,.8,.2,1) forwards; }
.lc-upd .bld i { position: absolute; width: 18%; height: 7%; background: #ffcf6b; opacity: 0; animation: lc-win 2.4s infinite; }
.lc-upd .logo { position: relative; width: clamp(84px, 13vw, 128px); aspect-ratio: 1; border-radius: 22%;
  filter: drop-shadow(0 0 22px #ff8a3d66); animation: lc-pop .9s cubic-bezier(.2,1.4,.3,1) both, lc-glow 2.4s ease-in-out .9s infinite; }
.lc-upd.done .logo { animation: lc-pop .9s cubic-bezier(.2,1.4,.3,1) both, lc-glow .5s ease-in-out infinite; }
@keyframes lc-pop { from { transform: scale(.4) rotate(-8deg); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes lc-glow { 0%, 100% { filter: drop-shadow(0 0 14px #ff8a3d55); } 50% { filter: drop-shadow(0 0 30px #ff8a3daa); } }
.lc-upd h2 { position: relative; margin: 0; font-size: clamp(18px, 3vw, 30px); font-weight: 800; letter-spacing: .22em;
  background: linear-gradient(180deg, #ffd36b, #ff6b4a); -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 0 18px #ff8a3d88); animation: lc-flick 3s infinite; }
.lc-upd p { position: relative; margin: 0; font-size: clamp(14px, 2vw, 18px); color: #c9bcae; }
.lc-upd .bar { position: relative; width: min(320px, 60%); height: 6px; border-radius: 3px; background: #ffffff1a; overflow: hidden; }
.lc-upd .bar::after { content: ""; position: absolute; inset: 0; width: 40%; border-radius: 3px;
  background: linear-gradient(90deg, transparent, #2ee6d0, transparent); animation: lc-scan 1.2s ease-in-out infinite; }
.lc-upd.done .bar::after { width: 100%; animation: none; background: #2ee6d0; }
.lc-upd .tag { position: relative; font-size: 13px; color: #2ee6d0; letter-spacing: .3em; text-transform: uppercase; text-shadow: 0 0 10px #2ee6d0; }
.lc-upd .road { position: absolute; left: 0; right: 0; bottom: 0; height: 5%; background: #0a080d; border-top: 1px solid #ffffff14; overflow: hidden; }
.lc-upd .road b { position: absolute; top: 38%; width: 70px; height: 4px; border-radius: 2px; opacity: .9;
  background: linear-gradient(90deg, transparent, #fff3c4); box-shadow: 0 0 12px #ffe7a0; animation: lc-car 2.6s linear infinite; }
.lc-upd .road b.r { top: 62%; background: linear-gradient(270deg, transparent, #ff4a4a); box-shadow: 0 0 12px #ff4a4a; animation-name: lc-car-r; }
.lc-upd .neon { position: absolute; font: 700 clamp(12px, 1.6vw, 18px) system-ui, sans-serif; letter-spacing: .1em; padding: 3px 8px;
  border: 2px solid currentColor; border-radius: 6px; text-shadow: 0 0 8px currentColor; box-shadow: 0 0 12px currentColor, inset 0 0 8px currentColor;
  z-index: 1; animation: lc-flick 4s infinite; }
.lc-upd .spark { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #ffd36b; box-shadow: 0 0 6px #ffb347;
  animation: lc-spark 3s linear infinite; opacity: 0; }
@keyframes lc-car { from { left: -80px; } to { left: 105%; } }
@keyframes lc-car-r { from { left: 105%; } to { left: -80px; } }
@keyframes lc-spark { 0% { opacity: 0; transform: translateY(0); } 20% { opacity: 1; } 100% { opacity: 0; transform: translateY(-160px); } }
@keyframes lc-rise { to { transform: scaleY(1); } }
@keyframes lc-win { 0%, 100% { opacity: 0; } 30%, 70% { opacity: .9; } }
@keyframes lc-scan { 0% { transform: translateX(-100%); } 100% { transform: translateX(250%); } }
@keyframes lc-flick { 0%, 19%, 21%, 62%, 64%, 100% { opacity: 1; } 20%, 63% { opacity: .55; } }
.lc-arrive { position: absolute; left: 50%; top: 22%; transform: translate(-50%, 0) scale(.9); z-index: 65; pointer-events: none;
  font: 900 clamp(20px, 4vw, 40px) system-ui, sans-serif; letter-spacing: .05em; color: #2ee6d0; text-shadow: 0 0 16px #2ee6d0, 0 2px 0 #000;
  opacity: 0; animation: lc-arrive 3.2s ease forwards; white-space: nowrap; }
@keyframes lc-arrive { 0% { opacity: 0; transform: translate(-50%, 20px) scale(.9); } 15%, 75% { opacity: 1; transform: translate(-50%, 0) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -20px) scale(1.05); } }
`;

function addStyles() {
  if (document.getElementById("lc-upd-css")) return;
  const st = document.createElement("style");
  st.id = "lc-upd-css"; st.textContent = CSS;
  document.head.append(st);
}

let screen = null;

// Pantalla de "actualizando": se queda hasta que el servidor nuevo responda
export function showUpdating(stage) {
  if (screen) return;
  addStyles();
  screen = document.createElement("div");
  screen.className = "lc-upd";
  const blds = Array.from({ length: 22 }, (_, i) => {
    const h = 30 + ((i * 37) % 60), wins = Array.from({ length: 5 }, (_, k) =>
      `<i style="left:${15 + (k % 2) * 45}%;top:${12 + k * 16}%;animation-delay:${((i * 7 + k * 3) % 20) / 10}s"></i>`).join("");
    return `<div class="bld" style="height:${h}%;animation-delay:${(i % 11) * 0.05}s">${wins}</div>`;
  }).join("");
  const cars = [0, 0.9, 1.7].map(d => `<b style="animation-delay:${d}s"></b><b class="r" style="animation-delay:${d + 0.4}s"></b>`).join("");
  const sparks = Array.from({ length: 18 }, (_, i) =>
    `<i class="spark" style="left:${(i * 53) % 100}%;bottom:${30 + (i * 17) % 20}%;animation-delay:${(i * 0.37) % 3}s"></i>`).join("");
  screen.innerHTML = `<div class="sky"></div>${sparks}<div class="skyline">${blds}</div><div class="road">${cars}</div>
    <div class="neon" style="left:12%;bottom:30%;color:#ff4fa3;transform:rotate(-4deg)">BAR</div>
    <div class="neon" style="right:12%;bottom:34%;color:#2ee6d0;transform:rotate(3deg)">OBERT 24H</div>
    <img class="logo" src="/lanzador/la-calle.png" alt=""><div class="tag">Nueva versión</div><h2>EL BARRIO SE RENUEVA</h2>
    <p>Estamos poniendo calles nuevas. Tu partida está guardada.</p><div class="bar"></div>`;
  for (const ev of ["keydown", "mousedown"]) screen.addEventListener(ev, e => e.stopPropagation());
  stage.append(screen);
  requestAnimationFrame(() => screen.classList.add("on"));
}

// El servidor nuevo ya contesta: termina la animación y recarga volviendo a la partida
export function finishUpdate(stage) {
  showUpdating(stage);
  screen.classList.add("done");
  screen.querySelector("p").textContent = "¡Listo! Volviendo a la calle…";
  sessionStorage.setItem(AUTO_KEY, "1");
  setTimeout(() => location.reload(), 1200);
}

// Tras recargar por una actualización: ¿hay que volver directamente a la partida?
export function takeAutoEnter() {
  const v = sessionStorage.getItem(AUTO_KEY);
  sessionStorage.removeItem(AUTO_KEY);
  return !!v;
}

export function showArrival(stage) {
  addStyles();
  const d = document.createElement("div");
  d.className = "lc-arrive"; d.textContent = "¡Barrio actualizado!";
  stage.append(d);
  setTimeout(() => d.remove(), 3500);
}
