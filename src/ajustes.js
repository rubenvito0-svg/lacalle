/* =====================================================================
   AJUSTES DEL DISPOSITIVO (versión móvil)

   - TACTIL: si se juega con el dedo (móvil o tableta). Entonces salen los
     controles en pantalla (input/tactil.js), la interfaz se dibuja más
     grande y se esconde la chuleta de teclas. Con ?tactil en la dirección
     se fuerza (para probar en el ordenador); con ?teclado se quita.
   - Calidad gráfica: "alta" (la de siempre) o "baja" (sin sombras y a menos
     resolución, para móviles que van justos). Se guarda en este navegador.
     El render 3D escucha el evento "lacalle:calidad" y la cambia al momento.
   ===================================================================== */
const params = new URLSearchParams(location.search);
const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
export const TACTIL = params.has("tactil") || (!params.has("teclado") && coarse && (navigator.maxTouchPoints || 0) > 0);

// Instalada como app (desde "Añadir a pantalla de inicio")
export const COMO_APP = (typeof matchMedia === "function" && matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches)
  || navigator.standalone === true;

const KEY = "lacalle.calidad";
export const CALIDADES = { alta: "Alta", baja: "Baja" };

// Sin elegir nada: alta, salvo en móviles con muy poca memoria (deviceMemory solo existe en Chrome)
function porDefecto() {
  return TACTIL && navigator.deviceMemory && navigator.deviceMemory <= 2 ? "baja" : "alta";
}
export function calidad() {
  try { const v = localStorage.getItem(KEY); if (v in CALIDADES) return v; } catch {}
  return porDefecto();
}
export function setCalidad(v) {
  if (!(v in CALIDADES)) return;
  try { localStorage.setItem(KEY, v); } catch {}
  window.dispatchEvent(new CustomEvent("lacalle:calidad", { detail: v }));
}
