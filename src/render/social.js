/* =====================================================================
   INTERFAZ ENTRE JUGADORES (HTML encima del juego)
     - Enter abre una caja para escribir; Enter manda, Esc cancela.
       Lo escrito sale en bocadillo encima de tu muñeco (sim/social.js: chat)
       y en el registro de abajo a la derecha (solo lo de cerca, server/snapshot.js).
     - Si tienes a otro jugador al lado: aviso "T · Tratar con …".
   Solo lee el mundo y manda acciones: no cambia nada por su cuenta.
   ===================================================================== */
import { DISPLAY } from "./hud.js";

const CSS = `
.soc-log { position:absolute; right:14px; bottom:46px; width:min(360px,40vw); display:flex; flex-direction:column; gap:3px;
  pointer-events:none; font:13px system-ui,sans-serif; z-index:6; }
.soc-line { background:rgba(10,12,16,.72); color:#e9fffb; padding:4px 9px; border-radius:8px; border-left:3px solid #4fe0d0;
  transform:skewX(-4deg); transition:opacity .6s; word-wrap:break-word; }
.soc-line b { color:#4fe0d0; font-weight:700; }
.soc-line.me b { color:#ffb347; }
.soc-in { position:absolute; left:50%; bottom:22%; transform:translateX(-50%) skewX(-4deg); width:min(520px,70vw); display:none;
  background:rgba(10,12,16,.9); border:2px solid #4fe0d0; border-radius:10px; padding:6px 10px; z-index:7; box-shadow:0 0 18px rgba(79,224,208,.35); }
.soc-in.on { display:flex; gap:8px; align-items:center; }
.soc-in span { font-family:${DISPLAY}; color:#ffb347; font-size:13px; letter-spacing:.5px; }
.soc-in input { flex:1; background:transparent; border:0; outline:0; color:#fff; font:15px system-ui,sans-serif; }
.soc-hint { position:absolute; left:50%; bottom:44px; transform:translateX(-50%) skewX(-6deg); display:none; z-index:6;
  background:rgba(10,12,16,.78); color:#e9fffb; padding:5px 12px; border-radius:8px; font:12px system-ui,sans-serif; pointer-events:none;
  border:1px solid rgba(79,224,208,.6); }
.soc-hint kbd { font-family:${DISPLAY}; color:#4fe0d0; font-size:12px; margin-right:4px; }
`;

export function createSocialUI(stage, { getPlayer, getWorld, send, isOnline, isBlocked = () => false }) {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);
  const log = document.createElement("div"); log.className = "soc-log";
  const box = document.createElement("div"); box.className = "soc-in";
  box.innerHTML = `<span>DI ALGO</span><input maxlength="80" autocomplete="off" spellcheck="false" placeholder="Enter para mandar · Esc para cancelar">`;
  const input = box.querySelector("input");
  const hint = document.createElement("div"); hint.className = "soc-hint";
  stage.append(log, box, hint);
  let lines = [];

  const isOpen = () => box.classList.contains("on");
  const label = box.querySelector("span");
  let smsTo = null;    // escribiendo un mensaje en el móvil (sim/movil.js: ctx.smsTo) en vez de hablar en voz alta
  function open(to = null) {
    smsTo = to; label.textContent = to ? "MENSAJE" : "DI ALGO";
    input.maxLength = to ? 160 : 80;
    box.classList.add("on"); input.value = ""; input.focus();
  }
  function close() { box.classList.remove("on"); smsTo = null; input.blur(); const c = stage.querySelector("#game"); if (c) c.focus(); }

  // En "captura" sobre document: el tutorial (en window) va antes y se lo queda si está abierto
  document.addEventListener("keydown", e => {
    if (isOpen()) {
      e.stopPropagation();                         // mientras escribes, el teclado no mueve al muñeco
      if (e.code === "Enter" || e.code === "NumpadEnter" || e.key === "Enter") {   // e.key: teclados de móvil
        e.preventDefault();
        const text = input.value.trim();
        if (smsTo) { if (text) send({ type: "sms", to: smsTo, text }); else send({ type: "choose", index: 0 }); }
        else if (text) send({ type: "chat", text });
        close();
      } else if (e.code === "Escape") { e.preventDefault(); if (smsTo) send({ type: "choose", index: 0 }); close(); }
      return;
    }
    if ((e.code !== "Enter" && e.code !== "NumpadEnter") || e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const p = getPlayer();
    if (!p || p.status !== "playing" || p.dialog || isBlocked()) return;
    e.preventDefault(); e.stopPropagation();
    open();
  }, true);
  input.addEventListener("blur", () => { if (isOpen()) setTimeout(() => { if (document.activeElement !== input) box.classList.remove("on"); }, 0); });

  function addLine(name, text, mine) {
    const el = document.createElement("div");
    el.className = "soc-line" + (mine ? " me" : "");
    const b = document.createElement("b"); b.textContent = name + ": ";
    el.append(b, document.createTextNode(text));    // texto plano: nada de HTML de otros jugadores
    log.append(el);
    lines.push({ el, t: 0 });
    while (lines.length > 6) lines.shift().el.remove();
  }

  return {
    // Cada fotograma, antes de vaciar world.events
    update(world, myId, dt) {
      for (const e of world.events) if (e.type === "chat") addLine(e.name || "Alguien", e.text, e.id === myId);
      for (const l of lines) { l.t += dt; if (l.t > 14) l.el.style.opacity = "0"; }
      while (lines.length && lines[0].t > 15) lines.shift().el.remove();
      // Aviso de "T" si tienes a otro jugador cerca (solo en online)
      const p = getPlayer();
      // El móvil pide escribir un mensaje: se abre la caja (y se cierra si el móvil cambia de pantalla)
      const want = p && p.dialog && p.dialog.ctx && p.dialog.ctx.smsTo;
      if (want && !isOpen()) open(want);
      else if (!want && isOpen() && smsTo) close();
      let near = null;
      if (p && isOnline() && !p.dialog && !isOpen()) {
        let bd = 70;
        for (const q of Object.values((getWorld() || world).players)) {
          if (q === p || q.x == null || (q.area || "street") !== (p.area || "street")) continue;
          const d = Math.hypot(q.x - p.x, q.y - p.y);
          if (d < bd) { bd = d; near = q; }
        }
      }
      const name = near ? near.name || "jugador" : null;
      if (name !== hint.dataset.n) {
        hint.dataset.n = name || "";
        hint.textContent = "";
        if (name) {
          const k1 = document.createElement("kbd"), k2 = document.createElement("kbd");
          k1.textContent = "E";  k2.textContent = "Enter";
          hint.append(k1, `Tratar con ${name}   ·   `, k2, "Chat");
        }
      }
      hint.style.display = name ? "block" : "none";
    },
  };
}
