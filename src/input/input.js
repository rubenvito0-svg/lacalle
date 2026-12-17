/* =====================================================================
   ENTRADA (teclado y ratón)
   Traduce teclas y clics a ACCIONES (ver src/sim/actions.js). No toca el
   mundo directamente: solo llama a send(acción). En online, send() enviará
   la acción al servidor en vez de ejecutarla en local.
   ===================================================================== */

export function createInput(canvas, { getPlayer, send, toggleView, overlay, pickAt }) {
  const keys = {};

  window.addEventListener("keydown", e => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    if (e.repeat) return;

    if (e.code === "KeyV") { toggleView(); return; }
    if (e.code === "KeyM" || (e.code === "Escape" && overlay.mapOpen)) {
      overlay.toggleMap();
      if (overlay.mapOpen && getPlayer()) send({ type: "seen", what: "map" });   // misiones (sim/missions.js)
      return;
    }
    const p = getPlayer();
    if (!p || p.status !== "playing") return;

    if (p.dialog) {
      if (p.dialog.options) {
        const num = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0"].indexOf(e.code);
        if (num >= 0) send({ type: "choose", index: num });
        else if (e.code === "KeyE" || e.code === "Enter") send({ type: "choose", index: 0 });
        else if (e.code === "Escape" || e.code === "KeyQ") send({ type: "choose", index: p.dialog.options.length - 1 });   // en el móvil, la última es "Atrás" o "Guardar"
      } else if (["KeyE", "Space", "Enter", "Escape"].includes(e.code)) {
        send({ type: "closeDialog" });
      }
      return;
    }
    if (e.code === "KeyE") send({ type: "interact" });
    if (e.code === "KeyB") send({ type: "veh" });      // montarte o bajarte (sim/transporte.js)
    if (e.code === "KeyQ" && !overlay.mapOpen) send({ type: "movil" });   // sacar el móvil (sim/movil.js)
    if (e.code === "KeyT") send({ type: "social" });   // tratar con otro jugador (sim/social.js); Enter = chat (render/social.js)
    if (e.code === "Space") send({ type: "punch" });   // F es pantalla completa (main.js)
    if (e.code === "KeyG" && p.wanted) send({ type: "ditch" });
    if (e.code === "KeyC" && !overlay.mapOpen) send({ type: "consume" });   // tomarse algo (sim/consumo.js)   // tirar el género si te persiguen
  });
  window.addEventListener("keyup", e => { keys[e.code] = false; });
  window.addEventListener("blur", () => { for (const k in keys) keys[k] = false; });

  canvas.addEventListener("mousedown", e => {
    canvas.focus();
    const { x: sx, y: sy } = overlay.eventToCanvas(e);
    const p = getPlayer();
    if (!p || p.status !== "playing") return;
    if (overlay.mapOpen && !p.dialog) return;   // con el mapa abierto, el ratón es del mapa (render/mapa/index.js)

    if (p.dialog) {
      if (p.dialog.options) {
        const i = overlay.optionAt(sx, sy);
        if (i >= 0) send({ type: "choose", index: i });
      } else send({ type: "closeDialog" });
      return;
    }

    // Qué hay bajo el cursor según la vista activa (la simulación comprobará si está a tu alcance)
    const targetId = pickAt(sx, sy);
    if (targetId) send({ type: "interact", targetId });
  });

  return {
    // Dirección que pide el jugador ahora mismo (-1, 0 o 1 en cada eje)
    moveVector() {
      let dx = 0, dy = 0;
      if (keys.KeyA || keys.ArrowLeft) dx -= 1;
      if (keys.KeyD || keys.ArrowRight) dx += 1;
      if (keys.KeyW || keys.ArrowUp) dy -= 1;
      if (keys.KeyS || keys.ArrowDown) dy += 1;
      return { dx, dy };
    },
  };
}
