/* =====================================================================
   PANEL DE ADMINISTRADOR (solo online y solo si el servidor dice que eres admin)
   Se abre y cierra con F9. Todo lo que hace es pedir órdenes al servidor
   ({ t: "admin", cmd, ... }); el servidor comprueba siempre que eres admin.
   También muestra los anuncios que llegan a todos los jugadores.
   ===================================================================== */
const CSS = `
.lc-adm { position: absolute; right: 12px; top: 70px; z-index: 55; width: 290px; max-height: calc(100% - 90px); overflow: auto;
  background: #120e16ee; border: 1px solid #ff8a3d66; border-radius: 12px; box-shadow: 0 10px 40px #000a, 0 0 18px #ff8a3d22;
  font: 13px system-ui, "Segoe UI", sans-serif; color: #f3e9dc; padding: 12px 14px; display: none; }
.lc-adm.on { display: block; }
.lc-adm h3 { margin: 0 0 8px; font-size: 13px; letter-spacing: .25em; color: #ff8a3d; display: flex; justify-content: space-between; }
.lc-adm h3 small { color: #8f8478; letter-spacing: 0; font-weight: 400; }
.lc-adm .sec { border-top: 1px solid #ffffff14; padding: 8px 0; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.lc-adm .lbl { width: 100%; font-size: 11px; color: #8f8478; text-transform: uppercase; letter-spacing: .12em; }
.lc-adm button { background: #ffffff12; color: #f3e9dc; border: 1px solid #ffffff22; border-radius: 6px; padding: 5px 9px; cursor: pointer; font: inherit; }
.lc-adm button:hover { background: #ff8a3d33; border-color: #ff8a3d88; }
.lc-adm button.on { background: #2ee6d033; border-color: #2ee6d0; color: #2ee6d0; }
.lc-adm input, .lc-adm select { background: #0008; color: #fff; border: 1px solid #ffffff2a; border-radius: 6px; padding: 5px 7px; font: inherit; min-width: 0; }
.lc-adm input[type=text] { flex: 1; }
.lc-adm .out { min-height: 16px; color: #2ee6d0; font-size: 12px; }
.lc-adm .out.err { color: #ff7b6b; }
.lc-adm .pl { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.lc-adm-badge { position: absolute; right: 12px; top: 44px; z-index: 55; font: 700 10px system-ui, sans-serif; letter-spacing: .2em;
  color: #ff8a3d; border: 1px solid #ff8a3d88; border-radius: 4px; padding: 2px 6px; background: #000a; cursor: pointer; }
.lc-ann { position: absolute; left: 50%; top: 18%; transform: translateX(-50%); z-index: 62; max-width: 80%; text-align: center;
  background: linear-gradient(90deg, #ff8a3dee, #ff4fa3ee); color: #1b0f14; padding: 12px 22px; border-radius: 10px;
  font: 700 16px system-ui, sans-serif; box-shadow: 0 8px 30px #000a; animation: lc-ann 7s ease forwards; }
.lc-ann small { display: block; font-size: 11px; letter-spacing: .2em; opacity: .75; margin-bottom: 2px; }
.lc-adm .bz-tabs { display: flex; gap: 4px; width: 100%; flex-wrap: wrap; }
.lc-adm .bz-tabs button { padding: 2px 7px; font-size: 11px; }
.lc-adm .bz-list { width: 100%; max-height: 340px; overflow: auto; display: flex; flex-direction: column; gap: 6px; }
.lc-adm .bz { background: #0006; border: 1px solid #ffffff14; border-left: 3px solid #ff8a3d; border-radius: 6px; padding: 6px 8px; }
.lc-adm .bz.leida { border-left-color: #8f8478; } .lc-adm .bz.apuntada { border-left-color: #2ee6d0; } .lc-adm .bz.descartada { opacity: .5; border-left-color: #ff7b6b; }
.lc-adm .bz-h { font-size: 11px; color: #8f8478; display: flex; justify-content: space-between; gap: 6px; }
.lc-adm .bz-t { margin: 4px 0; white-space: pre-wrap; word-break: break-word; }
.lc-adm .bz-b { display: flex; gap: 4px; } .lc-adm .bz-b button { padding: 1px 6px; font-size: 11px; }
@keyframes lc-ann { 0% { opacity: 0; transform: translate(-50%, -14px); } 8%, 88% { opacity: 1; transform: translate(-50%, 0); } 100% { opacity: 0; } }
`;

function addStyles() {
  if (document.getElementById("lc-adm-css")) return;
  const st = document.createElement("style");
  st.id = "lc-adm-css"; st.textContent = CSS;
  document.head.append(st);
}

export function showAnnouncement(stage, text, from) {
  addStyles();
  const d = document.createElement("div");
  d.className = "lc-ann";
  const s = document.createElement("small"); s.textContent = "ANUNCIO" + (from ? " · " + from : "");
  d.append(s, document.createTextNode(text));
  stage.append(d);
  setTimeout(() => d.remove(), 7200);
}

export function createAdminPanel(stage, net, getWorld) {
  addStyles();
  const root = document.createElement("div");
  root.className = "lc-adm";
  for (const ev of ["keydown", "keyup", "keypress", "mousedown"]) root.addEventListener(ev, e => e.stopPropagation());
  root.innerHTML = `
    <h3>ADMIN <small>F9 o º para cerrar</small></h3>
    <div class="sec"><span class="lbl">Dinero (a ti)</span>
      <button data-money="100">+100 €</button><button data-money="1000">+1000 €</button><button data-money="10000">+10000 €</button>
      <input type="number" name="money" placeholder="cantidad" style="width:80px"><button data-act="money">Dar</button></div>
    <div class="sec"><span class="lbl">Policía y fama</span>
      <button data-act="heat">Quitar calor y persecución</button><button data-act="rep">+5 reputación</button></div>
    <div class="sec"><span class="lbl">Hora del día</span>
      <input type="range" name="hour" min="0" max="23" value="12" style="flex:1"><b class="hv">12:00</b><button data-act="hour">Poner</button></div>
    <div class="sec"><span class="lbl">Ir a…</span>
      <select name="dest" style="flex:1"></select><button data-act="tp">Ir</button></div>
    <div class="sec"><span class="lbl">Invisible</span>
      <button data-act="invisible">Ser invisible</button></div>
    <div class="sec"><span class="lbl">Anuncio a todos</span>
      <input type="text" name="ann" maxlength="160" placeholder="¡Fiesta en la plaza a las 22h!"><button data-act="announce">Enviar</button></div>
    <div class="sec"><span class="lbl">💡 Buzón de ideas <button data-act="ideas" style="float:right;padding:1px 6px">↻</button></span>
      <div class="bz-tabs"><button data-bz="nueva" class="on">Nuevas</button><button data-bz="leida">Leídas</button><button data-bz="apuntada">Apuntadas</button><button data-bz="descartada">Descartadas</button><button data-bz="">Todas</button></div>
      <div class="bz-list"><span style="color:#8f8478">Pulsa ↻ para mirar el buzón</span></div></div>
    <div class="sec"><span class="lbl">Jugadores conectados <button data-act="players" style="float:right;padding:1px 6px">↻</button></span>
      <div class="plist" style="width:100%"></div></div>
    <div class="out"></div>`;
  stage.append(root);

  const badge = document.createElement("div");
  badge.className = "lc-adm-badge"; badge.textContent = "ADMIN · F9 / º";
  badge.onclick = () => toggle();
  stage.append(badge);

  const $ = s => root.querySelector(s);
  const out = $(".out");
  let invisible = false, ideas = null, bzFilter = "nueva";
  const cmd = (c, extra = {}) => net.sendRaw({ t: "admin", cmd: c, ...extra });

  $("[name=hour]").oninput = e => { $(".hv").textContent = e.target.value + ":00"; };

  function fillDest(players = []) {
    const w = getWorld(), sel = $("[name=dest]"), cur = sel.value;
    const opts = [];
    for (const p of players) if (p.key !== net.id.slice(2)) opts.push(`<option value="u:${p.key}">👤 ${esc(p.user)}</option>`);
    for (const n of (w && w.npcs) || []) if (n.name) opts.push(`<option value="n:${esc(n.id)}">${esc(n.name)}</option>`);
    sel.innerHTML = opts.join("");
    if (cur) sel.value = cur;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  root.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.money) return cmd("money", { amount: Number(b.dataset.money) });
    if (b.dataset.bz != null) {
      bzFilter = b.dataset.bz;
      for (const x of root.querySelectorAll(".bz-tabs button")) x.classList.toggle("on", x === b);
      return ideas ? drawIdeas() : cmd("ideas");
    }
    if (b.dataset.mark) return cmd("idea", { id: Number(b.dataset.id), estado: b.dataset.mark });
    if (b.dataset.kick) return cmd("kick", { user: b.dataset.kick, minutes: Number(b.dataset.min) || 0 });
    switch (b.dataset.act) {
      case "money": return cmd("money", { amount: Number($("[name=money]").value) });
      case "heat": return cmd("heat");
      case "rep": return cmd("rep", { amount: 5 });
      case "hour": return cmd("hour", { hour: Number($("[name=hour]").value) });
      case "tp": {
        const v = $("[name=dest]").value;
        if (!v) return;
        return cmd("tp", v.startsWith("u:") ? { toUser: v.slice(2) } : { toNpc: v.slice(2) });
      }
      case "invisible": invisible = !invisible; b.classList.toggle("on", invisible); b.textContent = invisible ? "Invisible (activo)" : "Ser invisible";
        return cmd("invisible", { on: invisible });
      case "announce": { const t = $("[name=ann]").value; $("[name=ann]").value = ""; return cmd("announce", { text: t }); }
      case "players": return cmd("players");
      case "ideas": return cmd("ideas");
    }
  });

  const CATS = { misiones: "🎯 Misiones", barrios: "🏙️ Barrios", online: "🌐 Online", fallos: "🐛 Fallos", otros: "💬 Otros" };
  const fecha = t => new Date(t).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  function drawIdeas() {
    const list = (ideas || []).filter(i => !bzFilter || (i.estado || "nueva") === bzFilter);
    const nuevas = (ideas || []).filter(i => (i.estado || "nueva") === "nueva").length;
    root.querySelector('.bz-tabs [data-bz="nueva"]').textContent = `Nuevas (${nuevas})`;
    $(".bz-list").innerHTML = list.map(i => `<div class="bz ${esc(i.estado || "nueva")}">
      <div class="bz-h"><span>${CATS[i.cat] || esc(i.cat)} · <b style="color:#f3e9dc">${esc(i.user)}</b></span><span>#${i.id} · ${fecha(i.fecha)}</span></div>
      <div class="bz-t">${esc(i.texto)}</div>
      <div class="bz-b">${[["leida", "✓ Leída"], ["apuntada", "★ Apuntada"], ["descartada", "✕ Descartar"], ["nueva", "↺ Nueva"]]
        .filter(([k]) => k !== (i.estado || "nueva")).map(([k, t]) => `<button data-mark="${k}" data-id="${i.id}">${t}</button>`).join("")}</div></div>`).join("")
      || `<span style="color:#8f8478">Nada por aquí</span>`;
  }

  function toggle() {
    root.classList.toggle("on");
    if (root.classList.contains("on")) { cmd("players"); cmd("ideas"); fillDest(); }
  }
  // F9 o la tecla º (a la izquierda del 1): en algunos portátiles F9 necesita Fn
  window.addEventListener("keydown", e => { if (e.code === "F9" || e.code === "Backquote") { e.preventDefault(); toggle(); } });

  return {
    // Respuestas del servidor
    onMessage(m) {
      if (m.t !== "admin") return;
      if (m.players) {
        $(".plist").innerHTML = m.players.map(p => `<div class="pl"><span>${esc(p.user)}${p.admin ? " ★" : ""} · ${p.money} €</span>${p.admin ? "" :
          `<span><button data-kick="${esc(p.key)}">Echar</button> <button data-kick="${esc(p.key)}" data-min="30">30 min</button></span>`}</div>`).join("") || "Nadie";
        fillDest(m.players);
      }
      if (m.ideas) { ideas = m.ideas; drawIdeas(); }
      if (m.msg) { out.textContent = m.msg; out.classList.toggle("err", !m.ok); }
    },
  };
}
