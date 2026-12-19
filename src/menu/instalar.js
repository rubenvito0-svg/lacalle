/* =====================================================================
   INSTALAR COMO APP (versión móvil)

   Tarjeta que explica cómo poner La Calle en la pantalla de inicio,
   según el móvil y el navegador. Sale sola la primera vez que se entra
   desde un móvil (si no está ya instalada) y luego con el botón
   "Instalar app" del menú de inicio. En Android con Chrome, si el
   navegador lo permite, hay botón para instalarla de un toque.
   ===================================================================== */
import { avisoInstalar, COMO_APP, TACTIL } from "../ajustes.js";

const VISTO = "lacalle.instalarVisto";
const CSS = `
.lc-inst { position: absolute; inset: 0; z-index: 25; display: flex; align-items: flex-start; justify-content: center; overflow-y: auto;
  padding: 12px 0; background: rgba(6,3,10,.86); backdrop-filter: blur(3px); font-family: system-ui, "Segoe UI", sans-serif; color: #f4ead8; }
.lc-inst-card { margin: auto; width: min(560px, 90%); padding: 16px 22px 14px; background: rgba(18,11,20,.96); border: 2px solid #2ef2dc;
  box-shadow: 0 0 24px rgba(46,242,220,.35); }
.lc-inst h2 { margin: 0 0 6px; font-family: Bungee, Impact, sans-serif; font-weight: normal; font-size: 20px;
  background: linear-gradient(90deg, #ffb347, #e8336b); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lc-inst p { margin: 0 0 8px; font-size: 14px; line-height: 1.4; opacity: .9; }
.lc-inst ol { margin: 0 0 8px 20px; padding: 0; font-size: 14px; line-height: 1.5; }
.lc-inst b { color: #2ef2dc; }
.lc-inst h3 { margin: 10px 0 4px; font-size: 13px; letter-spacing: .05em; text-transform: uppercase; opacity: .75; }
.lc-inst details { margin-top: 6px; font-size: 13px; opacity: .85; }
.lc-inst summary { cursor: pointer; padding: 4px 0; }
.lc-inst-row { display: flex; gap: 10px; margin-top: 10px; flex-wrap: wrap; }
.lc-inst button { font: inherit; font-weight: 700; font-size: 14px; padding: 9px 16px; border-radius: 4px; border: 0; cursor: pointer; }
.lc-inst .si { background: linear-gradient(90deg, #ffb347, #e8336b); color: #12080f; }
.lc-inst .no { background: transparent; color: #f4ead8; border: 1px solid rgba(244,234,216,.3); }
`;

const ua = navigator.userAgent;
const IOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(ua);

const PASOS = {
  iosSafari: ["Toca el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba ⬆️), abajo del todo o arriba en el iPad.",
    "Baja y toca <b>«Añadir a pantalla de inicio»</b>.", "Toca <b>Añadir</b>, arriba a la derecha. ¡Ya tienes el icono!"],
  iosOtro: ["En Chrome o Firefox del iPhone: toca <b>Compartir</b> ⬆️ (arriba a la derecha, junto a la dirección).",
    "Toca <b>«Añadir a pantalla de inicio»</b> y luego <b>Añadir</b>.", "Si no te sale, abre la web en <b>Safari</b> y hazlo desde allí."],
  android: ["Toca el menú <b>⋮</b> (los tres puntos, arriba a la derecha).", "Toca <b>«Instalar app»</b> (o «Añadir a pantalla de inicio»).",
    "Confirma con <b>Instalar</b>. ¡Ya la tienes con las demás apps!"],
  samsung: ["Toca el menú <b>☰</b> (abajo a la derecha).", "Toca <b>«Añadir página a»</b> → <b>«Pantalla de inicio»</b>.", "Confirma con <b>Añadir</b>."],
  firefox: ["Toca el menú <b>⋮</b>.", "Toca <b>«Instalar»</b> (o «Añadir a pantalla de inicio»).", "Confirma."],
};
const lista = pasos => `<ol>${pasos.map(p => `<li>${p}</li>`).join("")}</ol>`;

function cual() {
  if (IOS) return /CriOS|FxiOS|EdgiOS/.test(ua) ? ["iPhone o iPad (Chrome/Firefox)", "iosOtro"] : ["iPhone o iPad (Safari)", "iosSafari"];
  if (/SamsungBrowser/.test(ua)) return ["Samsung Internet", "samsung"];
  if (ANDROID && /Firefox/.test(ua)) return ["Firefox en Android", "firefox"];
  return ["Android (Chrome)", "android"];
}

export function showInstalar(parent, { onClose } = {}) {
  if (!document.getElementById("lc-inst-css")) {
    const css = document.createElement("style"); css.id = "lc-inst-css"; css.textContent = CSS; document.head.append(css);
  }
  try { localStorage.setItem(VISTO, "si"); } catch {}
  const [nombre, clave] = cual();
  const otros = [["iPhone o iPad (Safari)", "iosSafari"], ["Android (Chrome)", "android"], ["Samsung Internet", "samsung"], ["Firefox en Android", "firefox"]]
    .filter(([, k]) => k !== clave);
  const root = document.createElement("div");
  root.className = "lc-inst";
  root.innerHTML = `<div class="lc-inst-card">
    <h2>📲 PONTE LA CALLE COMO APP</h2>
    <p>Con su icono en la pantalla de inicio, a <b>pantalla completa</b> y sin barras del navegador. Gratis y sin pasar por ninguna tienda.</p>
    ${avisoInstalar ? `<p>Tu móvil la puede instalar de un toque:</p>` : `<h3>En tu móvil: ${nombre}</h3>${lista(PASOS[clave])}`}
    <details><summary>¿Otro móvil o navegador?</summary>${otros.map(([n, k]) => `<h3>${n}</h3>${lista(PASOS[k])}`).join("")}</details>
    <div class="lc-inst-row">${avisoInstalar ? `<button class="si" data-a="instalar">Instalar ahora</button>` : ""}
      <button class="${avisoInstalar ? "no" : "si"}" data-a="cerrar">${avisoInstalar ? "Ahora no" : "Entendido"}</button></div>
  </div>`;
  const close = () => { root.remove(); if (onClose) onClose(); };
  root.addEventListener("pointerdown", e => e.stopPropagation());
  root.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Escape") close(); });
  root.addEventListener("click", e => {
    e.stopPropagation();
    const a = e.target.dataset && e.target.dataset.a;
    if (a === "cerrar" || e.target === root) close();
    if (a === "instalar" && avisoInstalar) avisoInstalar.prompt().finally(close);
  });
  parent.append(root);
  return { close };
}

// ¿Hay que enseñarla sola? Solo en el móvil, sin instalar y la primera vez
export const toca = () => TACTIL && !COMO_APP && (() => { try { return localStorage.getItem(VISTO) !== "si"; } catch { return false; } })();
