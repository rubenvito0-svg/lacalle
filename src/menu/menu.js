/* =====================================================================
   MENÚ DE INICIO
   Pantalla de título con el barrio de fondo (la cámara 3D va siguiendo
   coches y peatones de un mundo de mentira), música callejera y dos
   opciones: "Crear personaje" y "Continuar partida".

   No toca la partida: cuando el jugador elige, cierra el menú y llama a
   onStart({ mode: "new", name, look }) o onStart({ mode: "continue" }).
   ===================================================================== */
import { createWorld, addPlayer } from "../sim/world.js";
import { tick } from "../sim/update.js";
import { DAY_LENGTH, START_HOUR } from "../data/economy.js";
import { W, H } from "../config.js";
import { createMusic } from "./music.js";
import { savedSummary, ago } from "./save.js";
import { MENU_CSS } from "./styles.js";

const GHOST = "menu-cam";          // "jugador" invisible que hace de cámara
const SHOT_S = 9;                  // segundos por plano
const START_AT = 20.1;             // hora del barrio de fondo: atardecer, luego se encienden las farolas

export const LOOKS = {
  shirt: ["#1fd6c4", "#e8336b", "#ff8a1f", "#f4d03f", "#3c8dde", "#7d4ad9", "#2e9e5b", "#f4f1ea", "#1d1d1d"],
  skin:  ["#f0c9a8", "#e8bf9a", "#d9a77f", "#c68e62", "#a8724a", "#8d5a3b"],
  hair:  ["#1a1a1a", "#3a2a20", "#6b4a2e", "#a07a4a", "#d9b56a", "#7a3a2a", "#c9c9c9"],
  pants: ["#2b3a55", "#3a3a3a", "#1d1d1d", "#5a5048", "#4a5a6a", "#6b5a3a", "#8a2a2a"],
};
const LOOK_LABELS = { shirt: "Camiseta", skin: "Piel", hair: "Pelo", pants: "Pantalón" };

const FONTS = "https://fonts.googleapis.com/css2?family=Bungee&family=Permanent+Marker&display=swap";

function loadStyles() {
  if (document.getElementById("lc-menu-css")) return;
  const css = document.createElement("style");
  css.id = "lc-menu-css";
  css.textContent = MENU_CSS;
  const fonts = document.createElement("link");
  fonts.rel = "stylesheet"; fonts.href = FONTS;     // sin conexión se usan fuentes del sistema
  document.head.append(css, fonts);
}

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pickOf = arr => arr[Math.floor(Math.random() * arr.length)];

/**
 * stage:      el div #stage donde va el juego
 * hideCanvas: el canvas de interfaz (se oculta mientras el menú está abierto)
 * getView:    devuelve la vista activa ({ draw, reset, name })
 * online:     null en local; en online { hasChar, name } (el servidor guarda tu personaje unos minutos)
 * onStart:    lo que hay que hacer al elegir
 */
export function createMenu({ stage, hideCanvas, getView, online = null, onStart }) {
  loadStyles();
  const music = createMusic();

  /* ---------- Barrio de fondo ---------- */
  const world = createWorld((Date.now() % 100000) + 7);
  world.time = (START_AT - START_HOUR) / 24 * DAY_LENGTH;
  const ghost = addPlayer(world, GHOST);
  ghost.dialog = null;
  // Fuera de la lista visible de jugadores: no se dibuja, no choca y los coches no le esperan
  delete world.players[GHOST];
  Object.defineProperty(world.players, GHOST, { value: ghost, enumerable: false, configurable: true });

  let subject = null, shotT = 0, shotN = 0, cutting = false;
  // ¿le queda calle por delante para todo el plano?
  const runway = (c, need) => c.axis === "h"
    ? (c.dir > 0 ? W - c.x : c.x) > need && c.x > 300 && c.x < W - 300
    : (c.dir > 0 ? H - c.y : c.y) > need && c.y > 300 && c.y < H - 300;

  function pickSubject() {
    const wantCar = shotN % 3 !== 2;            // dos de coche, uno de peatón
    let list = wantCar
      ? world.cars.filter(c => !c.police && !(c.hidden > 0) && c.v > 20 && runway(c, c.v * SHOT_S + 400))
      : world.walkers.filter(w => w.speed > 30);
    if (!list.length) list = world.walkers;
    shotN++;
    return pickOf(list);
  }

  function cut() {
    subject = pickSubject();
    shotT = 0;
    const v = getView();
    if (v && v.reset) v.reset();
    followSubject();
  }

  function followSubject() {
    if (!subject) return;
    // un poco por delante del sujeto, en la dirección en que va
    let lx = 0, ly = 0;
    if (subject.axis) { lx = subject.axis === "h" ? subject.dir * 90 : 0; ly = subject.axis === "v" ? subject.dir * 70 : 0; }
    ghost.x = subject.x + lx; ghost.y = subject.y + ly;
    ghost.area = "street";
  }

  /* ---------- DOM ---------- */
  const root = el("div", "lc-menu step-press");
  root.tabIndex = -1;
  root.innerHTML = `
    <div class="lc-bars"></div>
    <div class="lc-shade"></div>
    <div class="lc-grain"></div>
    <div class="lc-center">
      <div class="lc-titlebox">
        <h1 class="lc-title">LA CALLE</h1>
        <div class="lc-tag">València</div>
        <div class="lc-sub">el barri no dorm</div>
      </div>
      <div class="lc-press">Pulsa cualquier tecla</div>
      <nav class="lc-nav"></nav>
      <div class="lc-create"></div>
    </div>
    <button class="lc-mute" type="button"></button>
    <div class="lc-credit">Música original hecha con código</div>
    <div class="lc-help"></div>
    <div class="lc-fade"></div>`;
  stage.appendChild(root);
  const $ = s => root.querySelector(s);
  const fade = $(".lc-fade"), nav = $(".lc-nav"), create = $(".lc-create"), help = $(".lc-help"), muteBtn = $(".lc-mute");

  const setStep = s => {
    root.classList.remove("step-press", "step-main", "step-create");
    root.classList.add("step-" + s);
    step = s;
    help.textContent = s === "main" ? "↑ ↓ para elegir · Enter para aceptar · N música"
      : s === "create" ? "Escribe tu nombre y elige tu pinta · Esc para volver" : "";
  };
  let step = "press";

  const updateMute = () => { muteBtn.textContent = music.muted ? "♪ Música: no" : "♪ Música: sí"; };
  updateMute();
  muteBtn.addEventListener("click", e => { e.stopPropagation(); music.start(); music.toggleMute(); updateMute(); root.focus(); });

  /* ---------- Menú principal ---------- */
  let buttons = [], sel = 0;
  function buildNav() {
    nav.innerHTML = "";
    const save = online ? null : savedSummary();
    const canContinue = online ? online.hasChar : !!save;
    const contInfo = online
      ? (online.hasChar ? `Vuelve con ${esc(online.name || "tu personaje")} (te espera unos minutos)` : "Aún no tienes personaje en el servidor")
      : save ? `${esc(save.name)} · día ${save.day} · ${save.money} € · ${ago(save.savedAt)}` : "No hay partida guardada";
    const bCont = el("button", "lc-btn", `Continuar partida<small>${contInfo}</small>`);
    const bNew = el("button", "lc-btn", `Crear personaje<small>${save ? "Empieza de cero (se borra la partida guardada)" : "Empieza tu vida en el barrio"}</small>`);
    bCont.disabled = !canContinue;
    bCont.onclick = () => go({ mode: "continue" });
    bNew.onclick = () => openCreate();
    buttons = canContinue ? [bCont, bNew] : [bNew, bCont];
    nav.append(...buttons);
    buttons.forEach((b, i) => b.addEventListener("mouseenter", () => { if (!b.disabled) select(i); }));
    select(0);
  }
  // Selecciona el botón i (saltando los desactivados en la dirección dir)
  function select(i, dir = 1) {
    const n = buttons.length;
    for (let k = 0; k < n; k++) {
      sel = ((i % n) + n) % n;
      if (!buttons[sel].disabled) break;
      i += dir;
    }
    buttons.forEach((b, k) => b.classList.toggle("sel", k === sel));
  }

  /* ---------- Crear personaje ---------- */
  const look = {};
  for (const k in LOOKS) look[k] = pickOf(LOOKS[k]);
  let previewCanvas = null, nameInput = null;

  function openCreate() {
    create.innerHTML = "";
    previewCanvas = el("canvas", "lc-preview");
    previewCanvas.width = 220; previewCanvas.height = 340;
    const fields = el("div", "lc-fields");
    fields.append(el("h2", null, "Crear personaje"));
    const nameBox = el("div", null, `<div class="lc-label">Nombre</div>`);
    nameInput = el("input", "lc-name");
    nameInput.maxLength = 16; nameInput.placeholder = "¿Cómo te llaman en el barrio?";
    nameInput.value = localStorage.getItem("lacalle.nombre") || "";
    nameBox.append(nameInput);
    fields.append(nameBox);
    for (const k in LOOKS) {
      const row = el("div", null, `<div class="lc-label">${LOOK_LABELS[k]}</div>`);
      const sw = el("div", "lc-swatches");
      for (const c of LOOKS[k]) {
        const b = el("button", "lc-sw" + (look[k] === c ? " on" : ""));
        b.type = "button"; b.style.background = c; b.title = c;
        b.onclick = () => { look[k] = c; for (const x of sw.children) x.classList.toggle("on", x === b); };
        sw.append(b);
      }
      row.append(sw);
      fields.append(row);
    }
    const btns = el("div", "lc-row");
    const back = el("button", "lc-btn", "Volver"); back.type = "button"; back.onclick = () => { setStep("main"); root.focus(); };
    const rnd = el("button", "lc-btn", "Al azar"); rnd.type = "button";
    rnd.onclick = () => { for (const k in LOOKS) look[k] = pickOf(LOOKS[k]); openCreate(); };
    const goB = el("button", "lc-btn lc-go", "¡A la calle!"); goB.type = "button";
    goB.onclick = startNew;
    btns.append(back, rnd, goB);
    fields.append(btns);
    if (online) fields.append(el("div", "lc-note", "Online: los demás verán tu nombre y tu pinta."));
    create.append(previewCanvas, fields);
    setStep("create");
    nameInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); startNew(); } });
    setTimeout(() => nameInput.focus(), 30);
  }

  function startNew() {
    const name = (nameInput.value || "").trim().slice(0, 16) || pickOf(["Nano", "Chimo", "Yeray", "Lola", "Toni", "Vero", "Rafa", "Mari"]);
    localStorage.setItem("lacalle.nombre", name);
    go({ mode: "new", name, look: { ...look } });
  }

  // Muñeco de frente con los colores elegidos (se mueve un poco, como respirando)
  function drawPreview(t) {
    const c = previewCanvas;
    if (!c || step !== "create") return;
    const g = c.getContext("2d"), W = c.width, H = c.height;
    // pared con un poco de luz de farola y acera
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#2a1e28"); bg.addColorStop(.75, "#3a2a30"); bg.addColorStop(.75, "#555"); bg.addColorStop(1, "#3a3a3a");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2, 40, 5, W / 2, 40, 220);
    glow.addColorStop(0, "rgba(255,190,110,.35)"); glow.addColorStop(1, "rgba(255,190,110,0)");
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    const cx = W / 2, bob = Math.sin(t * 2.2) * 2, foot = H * 0.86;
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(cx, foot + 4, 46, 10, 0, 0, Math.PI * 2); g.fill();
    const r = (x, y, w, h, col, rad = 8) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, rad); g.fill(); };
    // piernas y zapatillas
    r(cx - 30, foot - 110, 26, 108, look.pants, 8); r(cx + 4, foot - 110, 26, 108, look.pants, 8);
    r(cx - 34, foot - 12, 32, 14, "#f0f0f0", 6); r(cx + 2, foot - 12, 32, 14, "#f0f0f0", 6);
    // cuerpo
    const top = foot - 210 + bob;
    r(cx - 64, top + 62, 22, 90, look.shirt, 10); r(cx + 42, top + 62, 22, 90, look.shirt, 10);   // brazos
    r(cx - 62, top + 140, 18, 20, look.skin, 9); r(cx + 44, top + 140, 18, 20, look.skin, 9);     // manos
    r(cx - 46, top + 56, 92, 108, look.shirt, 16);
    g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(cx - 46, top + 140, 92, 24);
    r(cx - 10, top + 44, 20, 18, look.skin, 4);                                                   // cuello
    // cabeza, pelo y cara
    g.fillStyle = look.skin; g.beginPath(); g.arc(cx, top + 18, 36, 0, Math.PI * 2); g.fill();
    g.fillStyle = look.hair; g.beginPath(); g.arc(cx, top + 10, 37, Math.PI * 1.02, Math.PI * 1.98); g.fill();
    g.fillRect(cx - 37, top + 6, 74, 8);
    g.fillStyle = "#1a1a1a";
    const blink = (t % 4) < 0.12 ? 1 : 6;
    g.fillRect(cx - 15, top + 18, 6, blink); g.fillRect(cx + 9, top + 18, 6, blink);
    g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, top + 32, 8, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  }

  /* ---------- Teclado ---------- */
  function onKey(e) {
    if (!isOpen) return;
    e.stopPropagation();                          // que el juego no se entere (R, V, M...)
    if (closing) return;
    if (step === "press") { if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) wake(); return; }
    const typing = e.target === nameInput;
    if (!typing && (e.key === "n" || e.key === "N")) { music.toggleMute(); updateMute(); return; }
    if (step === "main") {
      if (["ArrowUp", "w", "W"].includes(e.key)) { e.preventDefault(); select(sel - 1, -1); }
      else if (["ArrowDown", "s", "S"].includes(e.key)) { e.preventDefault(); select(sel + 1); }
      else if (["Enter", " ", "e", "E"].includes(e.key)) { e.preventDefault(); buttons[sel].click(); }
    } else if (step === "create" && e.key === "Escape") { setStep("main"); root.focus(); }
  }
  root.addEventListener("keydown", onKey);
  root.addEventListener("keyup", e => e.stopPropagation());
  root.addEventListener("pointerdown", () => { if (step === "press") wake(); });

  function wake() {
    music.start();
    buildNav();
    setStep("main");
    root.focus();
  }

  /* ---------- Bucle del fondo ---------- */
  let isOpen = false, closing = false, raf = 0, last = 0, t = 0, firstShot = true;
  function frame(now) {
    if (!isOpen) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now; t += dt;
    tick(world, dt);
    world.events.length = 0;
    shotT += dt;
    const v = getView();
    if (v && v.name === "3D") {
      if (firstShot) { firstShot = false; root.classList.add("has-city"); cut(); setTimeout(() => fade.classList.add("off"), 300); }
      else if (!cutting && shotT > SHOT_S) {
        cutting = true;
        fade.classList.remove("off");
        setTimeout(() => { cut(); cutting = false; setTimeout(() => fade.classList.add("off"), 250); }, 750);
      }
      followSubject();
      v.draw(world, GHOST, dt);
    } else if (firstShot) fade.classList.add("off");
    drawPreview(t);
    raf = requestAnimationFrame(frame);
  }

  function go(choice) {
    if (closing) return;
    closing = true;
    music.stop(1.6);
    fade.classList.remove("off");                 // a negro, y el juego aparece debajo
    setTimeout(() => {
      isOpen = false;
      cancelAnimationFrame(raf);
      hideCanvas.style.visibility = "";
      onStart(choice);
      root.classList.add("closing");
      fade.classList.add("off");
      setTimeout(() => root.remove(), 1000);
    }, 750);
  }

  return {
    get isOpen() { return isOpen; },
    open() {
      isOpen = true; closing = false;
      hideCanvas.style.visibility = "hidden";
      root.focus();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
  };
}
