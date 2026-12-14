/* =====================================================================
   PANTALLA DE CUENTA (solo online): entrar o crear cuenta con usuario y
   contraseña. Habla con el servidor por /api/entrar, /api/registro y /api/yo.
   Devuelve { token, user, hasChar }. La ficha se recuerda en este navegador
   (localStorage) para no tener que escribir la contraseña cada vez.
   ===================================================================== */
const KEY = "lacalle.cuenta";

const CSS = `
@import url("https://fonts.googleapis.com/css2?family=Bungee&family=Permanent+Marker&display=swap");
/* Mismo estilo "neón de barrio" que el menú de inicio y el HUD (render/hud.js) */
.lc-login { position: absolute; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; overflow: hidden;
  background:
    radial-gradient(60% 50% at 50% 115%, rgba(232,51,107,.35) 0%, transparent 70%),
    radial-gradient(50% 40% at 15% 0%, rgba(46,242,220,.12) 0%, transparent 70%),
    radial-gradient(120% 80% at 50% 100%, #3b1f2b 0%, #1a1420 55%, #0e0c12 100%);
  font-family: system-ui, "Segoe UI", sans-serif; color: #f4ead8; }
.lc-login::before { content: ""; position: absolute; inset: -50%; pointer-events: none; opacity: .07;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>");
  animation: lc-l-grain .6s steps(4) infinite; }
@keyframes lc-l-grain { 0% { transform: translate(0,0); } 33% { transform: translate(-3%,2%); } 66% { transform: translate(2%,-3%); } 100% { transform: translate(1%,3%); } }
.lc-login form { position: relative; width: min(360px, 84%); display: flex; flex-direction: column; gap: 11px;
  background: rgba(18,11,20,.82); padding: 26px 30px 24px;
  clip-path: polygon(4% 0, 100% 0, 96% 100%, 0 100%);
  box-shadow: inset 0 0 0 1.5px rgba(255,106,61,.55), 0 20px 60px #000a;
  animation: lc-l-in .6s cubic-bezier(.2,.9,.25,1.2) both; }
.lc-login form::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 3px;
  background: linear-gradient(90deg, #ffb347, #ff6a3d, #e8336b, transparent); }
@keyframes lc-l-in { from { opacity: 0; transform: translateY(24px) scale(.96); } }
.lc-login h1 { margin: 0 0 2px; text-align: center; font-family: "Bungee", "Impact", "Arial Black", sans-serif; font-weight: 400;
  font-size: 44px; line-height: 1; letter-spacing: .02em;
  background: linear-gradient(180deg, #ffe08a 0%, #ffb347 38%, #ff6a3d 62%, #e8336b 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent; -webkit-text-stroke: 1px #1b0f14;
  filter: drop-shadow(2px 2px 0 #5b1630) drop-shadow(2px 2px 0 #3e0f22) drop-shadow(0 0 14px rgba(255,110,60,.45)); }
.lc-login p { margin: 0; font-size: 13px; color: rgba(244,234,216,.7); text-align: center; }
.lc-login h1 + p { font-family: "Permanent Marker", "Segoe Script", cursive; font-size: 17px; color: #2ef2dc; transform: rotate(-3deg);
  text-shadow: 0 0 8px rgba(46,242,220,.7), 1px 1px 0 #08302c; margin-bottom: 4px; }
.lc-login .tabs { display: flex; gap: 6px; margin: 6px 0 2px; }
.lc-login .tabs button { flex: 1; padding: 8px; border: 0; background: rgba(244,234,216,.07); color: rgba(244,234,216,.7); cursor: pointer;
  font-family: "Bungee", "Impact", sans-serif; font-size: 12px; letter-spacing: .04em;
  clip-path: polygon(6% 0, 100% 0, 94% 100%, 0 100%); transition: background .15s, color .15s; }
.lc-login .tabs button:hover { color: #fff; background: rgba(244,234,216,.14); }
.lc-login .tabs button.on { background: linear-gradient(90deg, #ff6a3d, #e8336b); color: #fff; }
.lc-login label { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: rgba(244,234,216,.6); display: flex; flex-direction: column; gap: 5px; }
.lc-login input { padding: 10px 12px; border: 1px solid rgba(244,234,216,.18); border-radius: 4px; background: rgba(0,0,0,.4); color: #fff;
  font: inherit; font-size: 15px; letter-spacing: normal; text-transform: none; transition: border-color .15s, box-shadow .15s; }
.lc-login input:focus { outline: none; border-color: #2ef2dc; box-shadow: 0 0 0 3px rgba(46,242,220,.18), 0 0 14px rgba(46,242,220,.25); }
.lc-login .go { margin-top: 6px; padding: 12px; border: 0; cursor: pointer; color: #fff;
  font-family: "Bungee", "Impact", sans-serif; font-size: 16px; letter-spacing: .05em;
  background: linear-gradient(90deg, #ff6a3d, #e8336b); clip-path: polygon(4% 0, 100% 0, 96% 100%, 0 100%);
  transition: transform .15s, filter .15s; }
.lc-login .go:hover:not(:disabled), .lc-login .go:focus-visible { transform: scale(1.04); filter: brightness(1.12); outline: none; }
.lc-login .go:disabled { opacity: .6; cursor: default; }
.lc-login .link { background: none; border: 0; color: rgba(244,234,216,.6); text-decoration: underline; cursor: pointer; font: inherit; font-size: 13px; }
.lc-login .link:hover { color: #2ef2dc; }
.lc-login .err { min-height: 18px; color: #ff5a5a; font-size: 13px; text-align: center; font-weight: 600; }
.lc-notice { position: absolute; left: 50%; top: 16px; transform: translateX(-50%); z-index: 60; color: #f4ead8;
  background: rgba(18,11,20,.9); padding: 11px 22px; font: 600 14px system-ui, sans-serif;
  clip-path: polygon(3% 0, 100% 0, 97% 100%, 0 100%); box-shadow: inset 0 0 0 1.5px #2ef2dc;
  animation: lc-l-drop .45s cubic-bezier(.2,.9,.25,1.2) both; }
@keyframes lc-l-drop { from { opacity: 0; transform: translate(-50%, -20px); } }
`;

function addStyles() {
  if (document.getElementById("lc-login-css")) return;
  const st = document.createElement("style");
  st.id = "lc-login-css"; st.textContent = CSS;
  document.head.append(st);
}

async function post(path, body) {
  try {
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return await r.json();
  } catch { return { error: "No se puede conectar con el servidor. Si lleva rato sin nadie, tarda un minuto en despertar: prueba otra vez." }; }
}

export const forgetAccount = () => localStorage.removeItem(KEY);

// Mensaje corto encima del juego (p. ej. "Has entrado desde otro sitio")
export function showNotice(stage, text, ms = 6000) {
  addStyles();
  const d = document.createElement("div");
  d.className = "lc-notice"; d.textContent = text;
  stage.append(d);
  setTimeout(() => d.remove(), ms);
}

// auto: tras una actualización, si la cuenta recordada vale, se entra sin preguntar
export function showLogin(stage, { auto = false } = {}) {
  addStyles();
  return new Promise(async done => {
    const root = document.createElement("div");
    root.className = "lc-login";
    // Lo que se escribe aquí no debe llegar a los controles del juego (M, R, V...)
    for (const ev of ["keydown", "keyup", "keypress"]) root.addEventListener(ev, e => e.stopPropagation());
    stage.append(root);
    const finish = acc => { localStorage.setItem(KEY, acc.token); root.remove(); done(acc); };

    // ¿Ya entraste antes en este navegador?
    const saved = localStorage.getItem(KEY);
    if (saved) {
      root.innerHTML = `<form><h1>La Calle</h1><p>Comprobando tu cuenta…</p></form>`;
      const r = await post("/api/yo", { token: saved });
      if (!r.error) return auto ? finish(r) : remembered(r);
      forgetAccount();
    }
    form("entrar");

    function remembered(acc) {
      root.innerHTML = "";
      const f = document.createElement("form");
      f.innerHTML = `<h1>La Calle</h1><p>Hola de nuevo</p>
        <button class="go" type="submit"></button>
        <button class="link" type="button">Usar otra cuenta</button>`;
      f.querySelector(".go").textContent = `Entrar como ${acc.user}`;
      f.onsubmit = e => { e.preventDefault(); finish(acc); };
      f.querySelector(".link").onclick = () => { forgetAccount(); form("entrar"); };
      root.append(f);
      f.querySelector(".go").focus();
    }

    function form(mode) {
      root.innerHTML = "";
      const f = document.createElement("form");
      const reg = mode === "registro";
      f.innerHTML = `<h1>La Calle</h1>
        <p>${reg ? "Crea tu cuenta para entrar al barrio" : "Entra con tu cuenta"}</p>
        <div class="tabs"><button type="button" data-m="entrar">Entrar</button><button type="button" data-m="registro">Crear cuenta</button></div>
        <label>Usuario<input name="u" autocomplete="username" maxlength="16" required></label>
        <label>Contraseña<input name="p" type="password" autocomplete="${reg ? "new-password" : "current-password"}" maxlength="72" required></label>
        ${reg ? `<label>Repite la contraseña<input name="p2" type="password" autocomplete="new-password" maxlength="72" required></label>` : ""}
        <div class="err"></div>
        <button class="go" type="submit">${reg ? "Crear cuenta y entrar" : "Entrar"}</button>
        ${reg ? `<p>Tu usuario es el nombre que verán los demás.</p>` : ""}`;
      for (const b of f.querySelectorAll(".tabs button")) {
        if (b.dataset.m === mode) b.classList.add("on");
        b.onclick = () => form(b.dataset.m);
      }
      const err = f.querySelector(".err"), go = f.querySelector(".go");
      f.onsubmit = async e => {
        e.preventDefault();
        const u = f.u.value.trim(), p = f.p.value;
        if (reg && p !== f.p2.value) { err.textContent = "Las contraseñas no coinciden."; return; }
        go.disabled = true; err.textContent = "";
        const r = await post(reg ? "/api/registro" : "/api/entrar", { usuario: u, clave: p });
        go.disabled = false;
        if (r.error) { err.textContent = r.error; return; }
        finish(r);
      };
      root.append(f);
      f.u.focus();
    }
  });
}
