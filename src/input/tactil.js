/* =====================================================================
   CONTROLES TÁCTILES (versión móvil)

   Solo se montan si se juega con el dedo (TACTIL en src/ajustes.js).
   No tocan el mundo: el joystick le pasa la dirección a input.js y los
   botones "pulsan" las mismas teclas que en el ordenador (E, Espacio, Q,
   M, P...), así que todo lo demás funciona igual sin cambiar nada.

   - Joystick (mitad izquierda): aparece donde pones el dedo.
   - Botones (derecha): pegar, usar, montar, tomar, tratar y soltar el género.
   - Barra de abajo: pausa, mapa, móvil y chat.
   - Tocar el barrio, un diálogo o el mapa: el toque se convierte en clic
     (y arrastrar o pellizcar mueven y acercan el mapa).
   - En vertical sale un cartel para girar el móvil.
   ===================================================================== */
import { COMO_APP } from "../ajustes.js";

const CSS = `
html.tactil, html.tactil body { overscroll-behavior: none; -webkit-tap-highlight-color: transparent; }
html.tactil #game { touch-action: none; }
.lt { position: absolute; inset: 0; pointer-events: none; z-index: 8; font-family: Bungee, system-ui, sans-serif;
  -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; display: none; }
.lt.on { display: block; }
.lt * { touch-action: none; box-sizing: border-box; }
.lt-zona { position: absolute; left: 0; top: 22%; width: 42%; bottom: 0; pointer-events: auto; }
.lt-base { position: absolute; width: 124px; height: 124px; margin: -62px 0 0 -62px; border-radius: 50%;
  border: 2px solid rgba(46,242,220,.45); background: radial-gradient(circle, rgba(20,18,15,.15), rgba(20,18,15,.45));
  box-shadow: 0 0 18px rgba(46,242,220,.18); opacity: .55; transition: opacity .15s; }
.lt-zona.activa .lt-base { opacity: 1; }
.lt-pomo { position: absolute; left: 50%; top: 50%; width: 56px; height: 56px; margin: -28px 0 0 -28px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffb347, #e8336b); box-shadow: 0 0 14px rgba(232,51,107,.6); }
.lt-b { position: absolute; pointer-events: auto; border-radius: 50%; display: flex; flex-direction: column; align-items: center;
  justify-content: center; color: #f4ead8; background: rgba(20,18,15,.55); border: 2px solid rgba(244,234,216,.35);
  font-size: 9px; letter-spacing: .5px; line-height: 1; text-shadow: 0 1px 2px #000; transition: transform .08s, background .08s; }
.lt-b i { font-style: normal; font-size: 22px; line-height: 1; margin-bottom: 2px; font-family: system-ui, sans-serif; }
.lt-b.pulsado { transform: scale(.9); background: rgba(232,51,107,.55); }
.lt-b[hidden] { display: none; }
.lt-acc .lt-b { width: 54px; height: 54px; }
.lt-acc .lt-pegar { width: 82px; height: 82px; border-color: #e8336b; background: rgba(232,51,107,.28); font-size: 11px; }
.lt-acc .lt-pegar i { font-size: 30px; }
.lt-acc .lt-usar { width: 68px; height: 68px; border-color: #2ef2dc; background: rgba(46,242,220,.2); font-size: 10px; }
.lt-acc .lt-usar i { font-size: 26px; }
.lt-barra { position: absolute; left: 50%; bottom: max(6px, env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; gap: 8px; }
.lt-barra .lt-b { position: static; width: 46px; height: 46px; border-radius: 12px; font-size: 8px; }
.lt-barra .lt-b i { font-size: 18px; }
.lt-mapa { position: absolute; right: max(12px, env(safe-area-inset-right)); bottom: 12px; display: flex; gap: 8px; }
.lt-mapa .lt-b { position: static; width: 50px; height: 50px; border-radius: 12px; }
.lt-gira { display: none; position: fixed; inset: 0; z-index: 100; background: #14120f; color: #f4ead8;
  flex-direction: column; align-items: center; justify-content: center; gap: 14px; text-align: center; padding: 24px;
  font: 600 16px system-ui, sans-serif; }
.lt-gira b { font-family: Bungee, system-ui, sans-serif; font-size: 22px; font-weight: 400;
  background: linear-gradient(90deg, #ffb347, #e8336b); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lt-gira .lt-giro { font-size: 64px; animation: lt-giro 2.2s ease-in-out infinite; }
@keyframes lt-giro { 0%, 30% { transform: rotate(0); } 60%, 100% { transform: rotate(-90deg); } }
@media (orientation: portrait) { html.tactil .lt-gira { display: flex; } }
`;

// Botones de acción: [clase, icono, texto, tecla, posición (right, bottom en px)]
const ACCIONES = [
  ["lt-pegar", "👊", "PEGAR", "Space", 22, 26],
  ["lt-usar", "✋", "USAR", "KeyE", 118, 24],
  ["lt-montar", "🛴", "MONTAR", "KeyB", 32, 124],
  ["lt-tomar", "🍺", "TOMAR", "KeyC", 96, 108],
  ["lt-tratar", "🤝", "TRATAR", "KeyT", 196, 30],
  ["lt-soltar", "🗑️", "SOLTAR", "KeyG", 160, 96],
];
const BARRA = [["☰", "PAUSA", "KeyP"], ["🗺️", "MAPA", "KeyM"], ["📱", "MÓVIL", "KeyQ"], ["💬", "CHAT", "Enter"]];
const MAPA = [["＋", "ACERCAR", "Equal"], ["－", "ALEJAR", "Minus"], ["◎", "YO", "KeyC"], ["✕", "CERRAR", "KeyM"]];
const KEY_OF = { Space: " ", Enter: "Enter", Equal: "+", Minus: "-" };

export function createTactil(stage, canvas, { input }) {
  document.documentElement.classList.add("tactil");
  const css = document.createElement("style");
  css.textContent = CSS;
  document.head.append(css);

  const root = document.createElement("div");
  root.className = "lt";
  root.innerHTML = `<div class="lt-juego"><div class="lt-zona"><div class="lt-base"><div class="lt-pomo"></div></div></div>
    <div class="lt-acc"></div><div class="lt-barra"></div></div><div class="lt-mapa"></div>`;
  stage.append(root);
  const gira = document.createElement("div");
  gira.className = "lt-gira";
  gira.innerHTML = `<div class="lt-giro">📱</div><b>GIRA EL MÓVIL</b><div>La Calle se juega en horizontal.</div>`;
  document.body.append(gira);

  const $ = s => root.querySelector(s);
  const juego = $(".lt-juego"), zona = $(".lt-zona"), base = $(".lt-base"), pomo = $(".lt-pomo");

  // "Pulsa" una tecla: la misma que en el ordenador, así no hace falta tocar la lógica
  function tecla(code) {
    const o = { code, key: KEY_OF[code] || code.replace(/^Key/, "").toLowerCase(), bubbles: true, cancelable: true };
    canvas.dispatchEvent(new KeyboardEvent("keydown", o));
    canvas.dispatchEvent(new KeyboardEvent("keyup", o));
  }
  function boton(parent, cls, icono, texto, code, pos) {
    const b = document.createElement("div");
    b.className = "lt-b " + cls;
    b.innerHTML = `<i>${icono}</i>${texto}`;
    if (pos) Object.assign(b.style, { right: `calc(${pos[0]}px + env(safe-area-inset-right))`, bottom: pos[1] + "px" });
    // El chat abre el teclado del móvil: eso solo se deja hacer al soltar el dedo (click)
    const ev = code === "Enter" ? "click" : "pointerdown";
    b.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); tecla(code); });
    b.addEventListener("pointerdown", () => b.classList.add("pulsado"));
    for (const t of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(t, () => b.classList.remove("pulsado"));
    parent.append(b);
    return b;
  }
  const acc = {};
  for (const [cls, ic, tx, code, r, bt] of ACCIONES) acc[cls] = boton($(".lt-acc"), cls, ic, tx, code, [r, bt]);
  for (const [ic, tx, code] of BARRA) boton($(".lt-barra"), "", ic, tx, code);
  for (const [ic, tx, code] of MAPA) boton($(".lt-mapa"), "", ic, tx, code);

  /* ---------- Joystick ---------- */
  const R = 50;                       // recorrido máximo del pomo
  let dedo = null;                    // { id, x, y } donde empezó
  const reposo = () => {
    Object.assign(base.style, { left: "calc(100px + env(safe-area-inset-left))", top: "calc(100% - 96px)" });
    pomo.style.transform = "";
  };
  const colocar = (x, y) => {
    const r = zona.getBoundingClientRect();
    Object.assign(base.style, { left: x - r.left + "px", top: y - r.top + "px" });
  };
  reposo();
  // Con eventos táctiles (y no de puntero): en iPhone, arrastrar en vertical movía la página
  // o sacaba las barras de Safari en vez de mover el joystick.
  const mover = (x, y) => {
    let ox = x - dedo.x, oy = y - dedo.y;
    const len = Math.hypot(ox, oy);
    if (len > R) { ox *= R / len; oy *= R / len; }
    pomo.style.transform = `translate(${ox}px, ${oy}px)`;
    // 8 direcciones, como con WASD: cada eje cuenta si el dedo se aparta más de 22,5° de él
    if (len < 10) return input.setStick(0, 0);
    const c = Math.cos(Math.PI * 3 / 8);
    input.setStick(Math.abs(ox) / len > c ? Math.sign(ox) : 0, Math.abs(oy) / len > c ? Math.sign(oy) : 0);
  };
  const suelta = () => { dedo = null; zona.classList.remove("activa"); input.setStick(0, 0); reposo(); };
  zona.addEventListener("touchstart", e => {
    e.preventDefault();
    if (dedo) return;
    const t = e.changedTouches[0];
    dedo = { id: t.identifier, x: t.clientX, y: t.clientY };
    zona.classList.add("activa");
    colocar(t.clientX, t.clientY);
  }, { passive: false });
  zona.addEventListener("touchmove", e => {
    e.preventDefault();
    const t = dedo && [...e.changedTouches].find(t => t.identifier === dedo.id);
    if (t) mover(t.clientX, t.clientY);
  }, { passive: false });
  const fuera = e => { if (dedo && [...e.changedTouches].some(t => t.identifier === dedo.id)) suelta(); };
  zona.addEventListener("touchend", fuera);
  zona.addEventListener("touchcancel", fuera);
  // Que arrastrar sobre los botones tampoco mueva la página
  root.addEventListener("touchmove", e => e.preventDefault(), { passive: false });

  /* ---------- Tocar el canvas = clic (diálogos, gente, mapa) ---------- */
  const raton = (type, x, y, target = canvas) => target.dispatchEvent(new MouseEvent(type,
    { clientX: x, clientY: y, button: 0, buttons: type === "mouseup" ? 0 : 1, bubbles: true, cancelable: true }));
  let toque = null, pellizco = null, mapaAbierto = false;
  const distancia = ts => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  canvas.addEventListener("touchstart", e => {
    e.preventDefault();                                  // sin esto el navegador manda además sus propios clics
    if (e.touches.length >= 2) {
      if (!mapaAbierto) return;
      // Pellizco en el mapa: el primer dedo deja de arrastrar (se mueve un pelín para que no cuente como clic)
      if (toque) { raton("mousemove", toque.x + 6, toque.y); raton("mouseup", toque.x + 6, toque.y); toque = null; }
      pellizco = { d: distancia(e.touches) };
      return;
    }
    const t = e.changedTouches[0];
    toque = { id: t.identifier, x: t.clientX, y: t.clientY };
    raton("mousemove", t.clientX, t.clientY);
    raton("mousedown", t.clientX, t.clientY);
  }, { passive: false });
  canvas.addEventListener("touchmove", e => {
    e.preventDefault();
    if (pellizco && e.touches.length >= 2) {
      const d = distancia(e.touches);
      const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2, my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      while (d / pellizco.d > 1.18) { pellizco.d *= 1.18; canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, clientX: mx, clientY: my, cancelable: true })); }
      while (pellizco.d / d > 1.18) { pellizco.d /= 1.18; canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, clientX: mx, clientY: my, cancelable: true })); }
      return;
    }
    const t = toque && [...e.changedTouches].find(t => t.identifier === toque.id);
    if (t) { toque.x = t.clientX; toque.y = t.clientY; raton("mousemove", t.clientX, t.clientY); }
  }, { passive: false });
  const fin = e => {
    if (e.touches.length < 2) pellizco = null;
    const t = toque && [...e.changedTouches].find(t => t.identifier === toque.id);
    if (!t) return;
    toque = null;
    raton("mouseup", t.clientX, t.clientY);
    canvas.dispatchEvent(new MouseEvent("mouseleave"));   // que no se quede una opción "iluminada" bajo el dedo
  };
  canvas.addEventListener("touchend", fin);
  canvas.addEventListener("touchcancel", fin);

  /* ---------- Pantalla completa y en horizontal al primer toque ---------- */
  if (!COMO_APP && document.fullscreenEnabled) {
    document.addEventListener("pointerdown", () => {
      if (document.fullscreenElement) return;
      document.documentElement.requestFullscreen({ navigationUI: "hide" })
        .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape").catch(() => {}))
        .catch(() => {});
    }, { once: true, capture: true });
  }

  return {
    // Cada fotograma: qué se enseña según lo que esté pasando en la partida
    update({ jugando, p, mapOpen }) {
      mapaAbierto = !!mapOpen;
      const escribiendo = /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || "");
      root.classList.toggle("on", !!jugando && !escribiendo);
      // Con el mapa abierto, solo sus botones; hablando (diálogo o móvil), se toca la pantalla y ya
      const libre = p && !p.dialog && !mapOpen && !p.arrest;
      juego.style.display = libre ? "" : "none";
      $(".lt-mapa").style.display = mapOpen && !(p && p.dialog) ? "" : "none";
      acc["lt-soltar"].hidden = !(p && p.wanted);
      if (!libre && dedo) suelta();
    },
  };
}
