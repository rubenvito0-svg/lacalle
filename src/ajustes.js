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

// Android/Chrome avisa de que se puede instalar: se guarda el aviso para ofrecer un botón "Instalar"
// (menu/instalar.js). En iPhone no existe: allí se explica cómo hacerlo a mano.
export let avisoInstalar = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); avisoInstalar = e; });
window.addEventListener("appinstalled", () => { avisoInstalar = null; });

// Textos de misiones y diálogos que hablan de teclas: en el móvil se dicen con los botones de la pantalla
const A_TACTIL = [
  [/\(WASD o (las )?flechas\)/g, "(con el joystick)"], [/\bcon WASD o las flechas\b/gi, m => m[0] + "on el joystick"],
  [/pulsa E, o haz clic encima/g, "toca ✋ USAR, o tócale"], [/[Pp]ulsa E\b/g, m => (m[0] === "P" ? "T" : "t") + "oca ✋ USAR"],
  [/\bcon E\b/g, "con ✋ USAR"], [/\(Espacio\)/g, "(👊 PEGAR)"], [/[Pp]ulsa Espacio/g, m => (m[0] === "P" ? "T" : "t") + "oca 👊 PEGAR"],
  [/con Espacio/g, "con 👊 PEGAR"], [/con M\b/g, "con 🗺️ MAPA"], [/[Pp]ulsa M\b/g, m => (m[0] === "P" ? "T" : "t") + "oca 🗺️ MAPA"],
];
export const aTactil = s => !TACTIL || typeof s !== "string" ? s : A_TACTIL.reduce((t, [re, by]) => t.replace(re, by), s);
