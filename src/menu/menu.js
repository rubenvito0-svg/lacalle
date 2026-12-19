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
import { LOOK_CHOICES } from "../sim/actions.js";
import { adultOk, showAviso18, addAdultTag } from "./aviso18.js";
import { addNovedades } from "./novedades.js";
import { openIdeas } from "./ideas.js";
import { calidad, setCalidad, CALIDADES, TACTIL, COMO_APP } from "../ajustes.js";
import { showInstalar, toca as tocaInstalar } from "./instalar.js";

const GHOST = "menu-cam";          // "jugador" invisible que hace de cámara
const SHOT_S = 9;                  // segundos por plano
const START_AT = 20.1;             // hora del barrio de fondo: atardecer, luego se encienden las farolas

// Colores (muestras) y formas (botones) del creador de personaje.
// Las formas permitidas salen de sim/actions.js, que es quien las valida.
export const LOOKS = {
  shirt: ["#1fd6c4", "#e8336b", "#ff8a1f", "#f4d03f", "#3c8dde", "#7d4ad9", "#2e9e5b", "#f4f1ea", "#1d1d1d"],
  skin:  ["#f0c9a8", "#e8bf9a", "#d9a77f", "#c68e62", "#a8724a", "#8d5a3b"],
  hair:  ["#1a1a1a", "#3a2a20", "#6b4a2e", "#a07a4a", "#d9b56a", "#7a3a2a", "#c9c9c9"],
  eye:   ["#3a2a1a", "#6b4a2e", "#3c7a4a", "#3c6a9e", "#7a8a96", "#1a1a1a"],
  pants: ["#2b3a55", "#3a3a3a", "#1d1d1d", "#5a5048", "#4a5a6a", "#6b5a3a", "#8a2a2a"],
};
const LOOK_LABELS = { shirt: "Camiseta", skin: "Piel", hair: "Pelo", eye: "Ojos", pants: "Pantalón",
  build: "Complexión", hairStyle: "Peinado", beard: "Barba" };
const CHOICE_LABELS = {
  delgado: "Delgado", normal: "Normal", fuerte: "Fuerte", barriga: "Barriga",
  short: "Corto", buzz: "Rapado", long: "Largo", bun: "Moño", ponytail: "Coleta", curly: "Rizos", bald: "Calvo", cap: "Gorra",
  none: "Nada", mustache: "Bigote", full: "Barba",
};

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
      <div class="lc-press">${TACTIL ? "Toca la pantalla" : "Pulsa cualquier tecla"}</div>
      <nav class="lc-nav"></nav>
      <div class="lc-create"></div>
      <div class="lc-credits"><div class="lc-roll"></div></div>
    </div>
    <button class="lc-mute" type="button"></button>
    <button class="lc-mute lc-gfx" type="button"></button>
    ${TACTIL && !COMO_APP ? `<button class="lc-mute lc-inst-btn" type="button">📲 Instalar app</button>` : ""}
    <div class="lc-credit">Creado por Rubén Ruiz<br>Música: colab entre Claude y Rubén</div>
    <div class="lc-help"></div>
    <div class="lc-fade"></div>`;
  stage.appendChild(root);
  addAdultTag(root);   // etiqueta "+18" (menu/aviso18.js)
  const news = addNovedades(root);   // tablón de novedades a la izquierda (menu/novedades.js, datos en data/novedades.js)
  const $ = s => root.querySelector(s);
  const fade = $(".lc-fade"), nav = $(".lc-nav"), create = $(".lc-create"), help = $(".lc-help"), muteBtn = $(".lc-mute");

  const setStep = s => {
    root.classList.remove("step-press", "step-main", "step-create", "step-credits");
    root.classList.add("step-" + s);
    step = s;
    if (s === "main" && tocaInstalar()) setTimeout(() => showInstalar(root, { onClose: () => root.focus() }), 600);
    help.textContent = TACTIL ? (s === "create" ? "Escribe tu nombre y elige tu pinta" : s === "credits" ? "Toca para volver" : "")
      : s === "main" ? "↑ ↓ para elegir · Enter para aceptar · N música"
      : s === "create" ? "Escribe tu nombre y elige tu pinta · Esc para volver"
      : s === "credits" ? "Esc, Enter o clic para volver" : "";
  };
  let step = "press";

  const updateMute = () => { muteBtn.textContent = music.muted ? "♪ Música: no" : "♪ Música: sí"; };
  updateMute();
  muteBtn.addEventListener("click", e => { e.stopPropagation(); music.start(); music.toggleMute(); updateMute(); root.focus(); });
  // Calidad gráfica (src/ajustes.js): alta, la de siempre; baja, sin sombras para móviles flojos
  const gfxBtn = $(".lc-gfx");
  const updateGfx = () => { gfxBtn.textContent = `▣ Gráficos: ${CALIDADES[calidad()].toLowerCase()}`; };
  updateGfx();
  // Móvil: cómo ponerla como app (menu/instalar.js). Sale sola la primera vez que se llega al menú.
  const instBtn = $(".lc-inst-btn");
  if (instBtn) instBtn.addEventListener("click", e => { e.stopPropagation(); showInstalar(root, { onClose: () => root.focus() }); });
  gfxBtn.addEventListener("click", e => { e.stopPropagation(); setCalidad(calidad() === "alta" ? "baja" : "alta"); updateGfx(); root.focus(); });

  /* ---------- Menú principal ---------- */
  let buttons = [], sel = 0;
  function buildNav() {
    nav.innerHTML = "";
    const save = online ? null : savedSummary();
    const canContinue = online ? online.hasChar : !!save;
    const contInfo = online
      ? (online.hasChar ? `Vuelve con ${esc(online.name || "tu personaje")} (guardado en tu cuenta)` : "Aún no tienes personaje en el servidor")
      : save ? `${esc(save.name)} · día ${save.day} · ${save.money} € · ${ago(save.savedAt)}` : "No hay partida guardada";
    const bCont = el("button", "lc-btn", `Continuar partida<small>${contInfo}</small>`);
    const bNew = el("button", "lc-btn", `Crear personaje<small>${save ? "Empieza de cero (se borra la partida guardada)" : "Empieza tu vida en el barrio"}</small>`);
    bCont.disabled = !canContinue;
    bCont.onclick = () => go({ mode: "continue" });
    bNew.onclick = () => openCreate();
    const bCred = el("button", "lc-btn lc-small", "Créditos");
    bCred.onclick = openCredits;
    // Buzón de ideas (menu/ideas.js): las ideas llegan al panel ADMIN y a Discord
    const bIdeas = el("button", "lc-btn lc-small", "💡 Ideas");
    bIdeas.onclick = () => openIdeas(root, { donde: "inicio", onClose: () => root.focus() });
    // Discord del juego (rangos y el bot El Pregonero: server/discord.js)
    const bDisc = el("button", "lc-btn lc-small", "💬 Discord");
    bDisc.onclick = () => window.open("https://discord.gg/bUbsRGCbkB", "_blank", "noopener");
    buttons = canContinue ? [bCont, bNew, bCred, bIdeas, bDisc] : [bNew, bCont, bCred, bIdeas, bDisc];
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
  function randomLook() {
    for (const k in LOOKS) look[k] = pickOf(LOOKS[k]);
    for (const k in LOOK_CHOICES) look[k] = pickOf(LOOK_CHOICES[k]);
    look.beard = Math.random() < 0.6 ? "none" : pickOf(LOOK_CHOICES.beard);
    look.height = Math.round((0.9 + Math.random() * 0.2) * 100) / 100;
  }
  randomLook();
  let previewCanvas = null, nameInput = null;

  function openCreate() {
    const typed = nameInput ? nameInput.value : null;
    create.innerHTML = "";
    previewCanvas = el("canvas", "lc-preview");
    previewCanvas.width = 220; previewCanvas.height = 340;
    const fields = el("div", "lc-fields");
    fields.append(el("h2", null, "Crear personaje"));
    const nameBox = el("div", null, `<div class="lc-label">Nombre</div>`);
    nameInput = el("input", "lc-name");
    nameInput.maxLength = 16; nameInput.placeholder = "¿Cómo te llaman en el barrio?";
    nameInput.value = typed ?? (localStorage.getItem("lacalle.nombre") || "");
    nameBox.append(nameInput);
    fields.append(nameBox);

    const cols = el("div", "lc-cols");
    const colA = el("div", "lc-col"), colB = el("div", "lc-col");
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
      colA.append(row);
    }
    // Altura: deslizador de 0.85 a 1.15
    const hRow = el("div", null, `<div class="lc-label">Altura <span class="lc-val"></span></div>`);
    const range = el("input", "lc-range");
    Object.assign(range, { type: "range", min: 0.85, max: 1.15, step: 0.01, value: look.height });
    const showH = () => { hRow.querySelector(".lc-val").textContent = `${Math.round(172 * look.height)} cm`; };
    range.oninput = () => { look.height = Number(range.value); showH(); };
    showH();
    hRow.append(range);
    colB.append(hRow);
    for (const k in LOOK_CHOICES) {
      const row = el("div", null, `<div class="lc-label">${LOOK_LABELS[k]}</div>`);
      const chips = el("div", "lc-chips");
      for (const v of LOOK_CHOICES[k]) {
        const b = el("button", "lc-chip" + (look[k] === v ? " on" : ""), CHOICE_LABELS[v] || v);
        b.type = "button";
        b.onclick = () => { look[k] = v; for (const x of chips.children) x.classList.toggle("on", x === b); };
        chips.append(b);
      }
      row.append(chips);
      colB.append(row);
    }
    cols.append(colA, colB);
    fields.append(cols);

    const btns = el("div", "lc-row");
    const back = el("button", "lc-btn", "Volver"); back.type = "button"; back.onclick = () => { setStep("main"); root.focus(); };
    const rnd = el("button", "lc-btn", "Al azar"); rnd.type = "button";
    rnd.onclick = () => { randomLook(); openCreate(); };
    const goB = el("button", "lc-btn lc-go", "¡A la calle!"); goB.type = "button";
    goB.onclick = startNew;
    btns.append(back, rnd, goB);
    fields.append(btns);
    if (online) fields.append(el("div", "lc-note", "Online: los demás verán tu usuario y tu pinta."));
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

  // Muñeco de frente con lo elegido (se mueve un poco, como respirando).
  // Es solo una muestra: el personaje de verdad lo dibuja el render 3D.
  function drawPreview(t) {
    const c = previewCanvas;
    if (!c || step !== "create") return;
    const g = c.getContext("2d"), W = c.width, H = c.height;
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#2a1e28"); bg.addColorStop(.8, "#3a2a30"); bg.addColorStop(.8, "#555"); bg.addColorStop(1, "#3a3a3a");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2, 30, 5, W / 2, 30, 230);
    glow.addColorStop(0, "rgba(255,190,110,.35)"); glow.addColorStop(1, "rgba(255,190,110,0)");
    g.fillStyle = glow; g.fillRect(0, 0, W, H);

    const S = 0.82 * (look.height || 1);                       // escala por altura
    const bw = { delgado: 0.82, normal: 1, fuerte: 1.18, barriga: 1.08 }[look.build] || 1;
    const cx = W / 2, foot = H * 0.9, bob = Math.sin(t * 2.2) * 2;
    const r = (x, y, w, h, col, rad = 8) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, rad); g.fill(); };
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(cx, foot + 4, 46 * bw, 10, 0, 0, Math.PI * 2); g.fill();
    g.save();
    g.translate(cx, foot); g.scale(S, S);                      // a partir de aquí, coordenadas con los pies en (0,0)
    const legW = 26 * (bw > 1 ? 1.1 : bw < 1 ? 0.85 : 1);
    r(-4 - legW, -120, legW, 118, look.pants); r(4, -120, legW, 118, look.pants);
    r(-8 - legW, -12, legW + 6, 14, "#f0f0f0", 6); r(2, -12, legW + 6, 14, "#f0f0f0", 6);
    const top = -232 + bob, tw = 92 * bw;
    r(-tw / 2 - 20, top + 64, 22, 92, look.shirt, 10); r(tw / 2 - 2, top + 64, 22, 92, look.shirt, 10);
    r(-tw / 2 - 18, top + 146, 18, 20, look.skin, 9); r(tw / 2, top + 146, 18, 20, look.skin, 9);
    r(-tw / 2, top + 58, tw, 118, look.shirt, 16);
    if (look.build === "barriga") { g.fillStyle = look.shirt; g.beginPath(); g.ellipse(0, top + 140, tw / 2 + 8, 34, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(-tw / 2, top + 152, tw, 24);
    r(-10, top + 44, 20, 18, look.skin, 4);
    // pelo largo, coleta y moño van detrás de la cabeza
    const hc = look.hair, hs = look.hairStyle;
    if (hs === "long") r(-40, top + 4, 80, 74, hc, 18);
    if (hs === "ponytail") { g.fillStyle = hc; g.beginPath(); g.ellipse(30, top + 40, 12, 30, -0.3, 0, Math.PI * 2); g.fill(); }
    if (hs === "bun") { g.fillStyle = hc; g.beginPath(); g.arc(0, top - 26, 16, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = look.skin; g.beginPath(); g.arc(0, top + 18, 36, 0, Math.PI * 2); g.fill();
    g.fillStyle = hc;
    if (hs === "curly") for (let i = -3; i <= 3; i++) { g.beginPath(); g.arc(i * 11, top - 12 + Math.abs(i) * 4, 13, 0, Math.PI * 2); g.fill(); }
    else if (hs === "buzz") { g.globalAlpha = 0.55; g.beginPath(); g.arc(0, top + 12, 36, Math.PI * 1.05, Math.PI * 1.95); g.fill(); g.globalAlpha = 1; }
    else if (hs !== "bald" && hs !== "cap") { g.beginPath(); g.arc(0, top + 10, 37, Math.PI * 1.02, Math.PI * 1.98); g.fill(); g.fillRect(-37, top + 6, 74, 8); }
    if (hs === "cap") {
      g.fillStyle = look.shirt; g.beginPath(); g.arc(0, top + 8, 38, Math.PI, 0); g.fill();
      r(-38, top + 2, 76, 10, look.shirt, 4); r(-18, top + 4, 62, 8, "rgba(0,0,0,.35)", 4);
    }
    // ojos (con su color), barba y boca
    const blink = (t % 4) < 0.12;
    for (const ex of [-12, 12]) {
      if (blink) { g.fillStyle = "#1a1a1a"; g.fillRect(ex - 5, top + 20, 10, 2); continue; }
      g.fillStyle = "#fff"; g.beginPath(); g.ellipse(ex, top + 20, 6, 5, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = look.eye || "#3a2a1a"; g.beginPath(); g.arc(ex, top + 21, 3.4, 0, Math.PI * 2); g.fill();
    }
    if (look.beard === "full") { g.fillStyle = hc; g.beginPath(); g.arc(0, top + 26, 34, 0.1 * Math.PI, 0.9 * Math.PI); g.fill(); }
    if (look.beard === "mustache" || look.beard === "full") r(-13, top + 30, 26, 6, hc, 3);
    g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 2;
    g.beginPath(); g.arc(0, top + 34, 7, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.restore();
  }

  /* ---------- Créditos ---------- */
  const CREDITS = [
    ["Idea y dirección", "Rubén y Claude"],
    ["Programación", "Rubén y Claude"],
    ["Diseño del barrio", "Rubén y Claude"],
    ["Gráficos 3D", "Rubén y Claude"],
    ["Personajes", "Rubén y Claude"],
    ["Economía y trapicheos", "Rubén y Claude"],
    ["Modo online", "Rubén y Claude"],
    ["Música", "Rubén y Claude"],
    ["Pruebas", "Rubén y Claude"],
    ["Cafés", "Rubén y Claude"],
  ];
  function openCredits() {
    const roll = $(".lc-roll");
    roll.innerHTML = `<div class="lc-cr-title">LA CALLE</div><div class="lc-cr-by">un juego de Rubén Ruiz</div>` +
      CREDITS.map(([role, who]) => `<div class="lc-cr-role">${role}</div><div class="lc-cr-who">${who}</div>`).join("") +
      `<div class="lc-cr-end">Gracias por jugar<br><span>València · 2026</span></div>`;
    roll.style.animation = "none"; void roll.offsetHeight; roll.style.animation = "";   // vuelve a empezar desde abajo
    setStep("credits");
    root.focus();
  }
  $(".lc-credits").addEventListener("click", () => { setStep("main"); root.focus(); });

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
    else if (step === "credits" && ["Escape", "Enter", " ", "e", "E"].includes(e.key)) { e.preventDefault(); setStep("main"); root.focus(); }
  }
  root.addEventListener("keydown", onKey);
  root.addEventListener("keyup", e => e.stopPropagation());
  root.addEventListener("pointerdown", () => { if (step === "press") wake(); });

  function wake() {
    music.start();
    // La primera vez: aviso de contenido para adultos (menu/aviso18.js)
    if (!adultOk()) {
      if (step === "aviso") return;
      step = "aviso";
      showAviso18(root, () => { step = "press"; wake(); });
      return;
    }
    buildNav();
    news.refresh();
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
