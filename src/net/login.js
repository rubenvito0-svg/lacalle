/* =====================================================================
   PANTALLA DE CUENTA (solo online): entrar o crear cuenta con usuario y
   contraseña. Habla con el servidor por /api/entrar, /api/registro y /api/yo.
   Devuelve { token, user, hasChar }. La ficha se recuerda en este navegador
   (localStorage) para no tener que escribir la contraseña cada vez.
   ===================================================================== */
const KEY = "lacalle.cuenta";

const CSS = `
.lc-login { position: absolute; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center;
  background: radial-gradient(ellipse at 50% 30%, #2a1f2b 0%, #14120f 70%); font-family: system-ui, "Segoe UI", sans-serif; color: #f3e9dc; }
.lc-login form { width: min(340px, 80%); display: flex; flex-direction: column; gap: 10px; background: rgba(0,0,0,.35);
  padding: 22px 24px; border-radius: 12px; border: 1px solid #ffffff1f; box-shadow: 0 10px 40px #0008; }
.lc-login h1 { margin: 0 0 4px; font-size: 26px; letter-spacing: .04em; color: #ffb347; text-align: center; }
.lc-login p { margin: 0; font-size: 13px; color: #c9bcae; text-align: center; }
.lc-login .tabs { display: flex; gap: 6px; margin: 6px 0 2px; }
.lc-login .tabs button { flex: 1; padding: 8px; border-radius: 8px; border: 1px solid #ffffff24; background: transparent; color: #c9bcae; cursor: pointer; font: inherit; }
.lc-login .tabs button.on { background: #ffb34722; color: #ffb347; border-color: #ffb34788; }
.lc-login label { font-size: 12px; color: #c9bcae; display: flex; flex-direction: column; gap: 4px; }
.lc-login input { padding: 9px 10px; border-radius: 8px; border: 1px solid #ffffff2e; background: #0006; color: #fff; font: inherit; font-size: 15px; }
.lc-login input:focus { outline: 2px solid #ffb34799; border-color: transparent; }
.lc-login .go { margin-top: 6px; padding: 10px; border-radius: 8px; border: 0; background: #ff8a3d; color: #1b120c; font-weight: 700; font-size: 15px; cursor: pointer; }
.lc-login .go:disabled { opacity: .6; cursor: default; }
.lc-login .link { background: none; border: 0; color: #c9bcae; text-decoration: underline; cursor: pointer; font: inherit; font-size: 13px; }
.lc-login .err { min-height: 18px; color: #ff7b6b; font-size: 13px; text-align: center; }
.lc-notice { position: absolute; left: 50%; top: 16px; transform: translateX(-50%); z-index: 60; background: #000c; color: #fff;
  padding: 10px 16px; border-radius: 8px; font: 14px system-ui, sans-serif; border: 1px solid #ffffff30; }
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

export function showLogin(stage) {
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
      if (!r.error) return remembered(r);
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
