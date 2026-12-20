/* Service worker de La Calle: solo está para que el juego se pueda instalar como app.
   No guarda el juego en caché (siempre se baja la última versión del servidor);
   si no hay conexión, enseña un aviso en vez de la página de error del navegador. */
const OFFLINE = `<!DOCTYPE html><html lang="es"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>La Calle</title><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#14120f;color:#f4ead8;font:600 18px system-ui,sans-serif;text-align:center;padding:24px">
<div>📵<br><br>Sin conexión.<br>La Calle necesita internet: vuelve a intentarlo cuando tengas cobertura.</div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.mode !== "navigate") return;      // el resto (código, imágenes, el online) va directo a la red
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { "content-type": "text/html; charset=utf-8" } })));
});
