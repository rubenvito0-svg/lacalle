/* =====================================================================
   BUZÓN DE IDEAS (ventanita)
   Se abre desde el menú de inicio y desde el de pausa. El jugador elige
   una categoría, escribe hasta 500 letras y se manda al servidor
   (POST /api/ideas, server/ideas.js). Si ha entrado con su cuenta, la
   idea va con su nombre; si no, como "Anónimo".
   En local (Calle.html) se manda al servidor online de siempre.
   ===================================================================== */
const SERVER = "https://lacalle.onrender.com";
const ACCOUNT_KEY = "lacalle.cuenta";       // la misma ficha que guarda net/login.js
const MAX = 500;
const CATS = [["misiones", "🎯 Misiones"], ["barrios", "🏙️ Barrios"], ["online", "🌐 Online"], ["fallos", "🐛 Fallos"], ["otros", "💬 Otros"]];

const CSS = `
.lc-ideas { position: absolute; inset: 0; z-index: 70; display: grid; place-items: center; background: rgba(8,4,12,.72);
  backdrop-filter: blur(3px); font: 15px system-ui, "Segoe UI", sans-serif; color: #f4ead8; animation: lc-i-in .2s ease both; }
@keyframes lc-i-in { from { opacity: 0; } }
.lc-ideas form { width: min(540px, 92%); max-height: 92%; overflow: auto; box-sizing: border-box; padding: 22px 24px 18px;
  background: linear-gradient(160deg, #1d1420, #120c16); border: 1px solid #ff8a3d66; border-radius: 14px;
  box-shadow: 0 18px 60px #000c, 0 0 30px #ff8a3d22; animation: lc-i-pop .3s cubic-bezier(.2,.9,.25,1.2) both; }
@keyframes lc-i-pop { from { transform: translateY(16px) scale(.97); opacity: 0; } }
.lc-ideas h2 { margin: 0 0 4px; font: 400 26px "Bungee", "Impact", sans-serif; letter-spacing: .03em;
  background: linear-gradient(180deg, #ffe08a, #ff8a3d 55%, #e8336b); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lc-ideas p { margin: 0 0 14px; color: #c9bba8; font-size: 14px; line-height: 1.4; }
.lc-ideas .cats { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.lc-ideas .cats button { border: 1px solid #ffffff26; background: #ffffff0f; color: #f4ead8; border-radius: 999px; padding: 6px 12px;
  font: inherit; font-size: 14px; cursor: pointer; }
.lc-ideas .cats button:hover { border-color: #ff8a3d99; }
.lc-ideas .cats button.on { background: #ff8a3d; border-color: #ff8a3d; color: #1b0f14; font-weight: 700; }
.lc-ideas textarea { width: 100%; box-sizing: border-box; min-height: 130px; resize: vertical; background: #0009; color: #fff;
  border: 1px solid #ffffff2a; border-radius: 10px; padding: 10px 12px; font: inherit; line-height: 1.4; outline: none; }
.lc-ideas textarea:focus { border-color: #2ee6d0; box-shadow: 0 0 0 3px #2ee6d022; }
.lc-ideas .meta { display: flex; justify-content: space-between; gap: 10px; margin: 6px 0 14px; font-size: 12px; color: #8f8478; }
.lc-ideas .meta .n.full { color: #ff7b6b; }
.lc-ideas .row { display: flex; gap: 10px; justify-content: flex-end; align-items: center; }
.lc-ideas .msg { flex: 1; font-size: 13px; color: #ff7b6b; }
.lc-ideas .msg.ok { color: #2ee6d0; }
.lc-ideas .row button { border: 0; cursor: pointer; border-radius: 8px; padding: 9px 16px; font: 400 14px "Bungee", "Impact", sans-serif; letter-spacing: .04em; }
.lc-ideas .no { background: #ffffff14; color: #f4ead8; }
.lc-ideas .go { background: linear-gradient(180deg, #ffb347, #ff6a3d); color: #1b0f14; }
.lc-ideas .go:disabled { opacity: .5; cursor: default; }
.lc-ideas .thanks { text-align: center; padding: 18px 0 6px; }
.lc-ideas .thanks b { display: block; font-size: 46px; margin-bottom: 6px; }
`;

function addStyles() {
  if (document.getElementById("lc-ideas-css")) return;
  const st = document.createElement("style");
  st.id = "lc-ideas-css"; st.textContent = CSS;
  document.head.append(st);
}

async function send(body) {
  const url = (window.LACALLE_ONLINE ? "" : SERVER) + "/api/ideas";
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return await r.json();
  } catch {
    return { error: "No llega al servidor. Si lleva rato dormido tarda un minuto en despertar: prueba otra vez." };
  }
}

/**
 * Abre la ventanita encima de parent.
 * donde: "inicio" | "pausa" (para saber desde dónde llegan)
 * onClose: se llama al cerrarla
 * Devuelve { close }.
 */
export function openIdeas(parent, { donde = "inicio", onClose = () => {} } = {}) {
  addStyles();
  const root = document.createElement("div");
  root.className = "lc-ideas";
  const logged = !!localStorage.getItem(ACCOUNT_KEY);
  root.innerHTML = `<form>
    <h2>💡 Buzón de ideas</h2>
    <p>¿Qué le falta al barrio? ¿Una misión, un bar, un fallo que te ha amargado la tarde? Cuéntalo: Rubén las lee todas.</p>
    <div class="cats">${CATS.map(([k, t], i) => `<button type="button" data-c="${k}" class="${i ? "" : "on"}">${t}</button>`).join("")}</div>
    <textarea maxlength="${MAX}" placeholder="Estaría guapo que…"></textarea>
    <div class="meta"><span>${logged ? "Va con tu nombre de usuario" : "Va como anónimo (entra con tu cuenta online para firmarla)"}</span><span class="n">0 / ${MAX}</span></div>
    <div class="row"><span class="msg"></span><button type="button" class="no">Cerrar</button><button type="submit" class="go" disabled>Enviar</button></div>
  </form>`;
  parent.append(root);
  const $ = s => root.querySelector(s);
  const ta = $("textarea"), go = $(".go"), msg = $(".msg"), n = $(".n");
  let cat = "misiones", busy = false, closed = false;

  // Lo que se escribe aquí no llega al juego ni a los menús (W, S, E, N, P...)
  for (const ev of ["keydown", "keyup", "keypress"]) root.addEventListener(ev, e => {
    e.stopPropagation();
    if (ev === "keydown" && e.key === "Escape") { e.preventDefault(); close(); }
  });
  root.addEventListener("pointerdown", e => { e.stopPropagation(); if (e.target === root) close(); });

  $(".cats").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    cat = b.dataset.c;
    for (const x of $(".cats").children) x.classList.toggle("on", x === b);
    ta.focus();
  });
  ta.addEventListener("input", () => {
    n.textContent = `${ta.value.length} / ${MAX}`;
    n.classList.toggle("full", ta.value.length >= MAX);
    go.disabled = busy || ta.value.trim().length < 5;
  });
  $(".no").onclick = close;
  $("form").onsubmit = async e => {
    e.preventDefault();
    if (busy || ta.value.trim().length < 5) return;
    busy = true; go.disabled = true; msg.className = "msg"; msg.textContent = "Enviando…";
    const r = await send({ token: localStorage.getItem(ACCOUNT_KEY) || undefined, cat, texto: ta.value, donde });
    busy = false;
    if (closed) return;
    if (r && r.ok) {
      $("form").innerHTML = `<div class="thanks"><b>📮</b><h2>¡Recibida!</h2><p>Gracias, crack. Tu idea ya está en el buzón.</p>
        <div class="row" style="justify-content:center"><button type="button" class="go">Seguir</button></div></div>`;
      const b = $(".thanks .go"); b.onclick = close; b.focus();
    } else {
      msg.textContent = (r && r.error) || "Algo ha fallado";
      go.disabled = false;
    }
  };

  function close() {
    if (closed) return;
    closed = true; root.remove(); onClose();
  }
  setTimeout(() => ta.focus(), 30);
  return { close, get isOpen() { return !closed; } };
}
