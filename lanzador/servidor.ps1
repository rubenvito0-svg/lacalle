# Servidor web minimo para jugar a "La Calle" sin instalar nada (solo PowerShell de Windows).
# Sirve la carpeta del juego en http://localhost:5173 y abre el navegador.
# Si Node.js esta instalado, "La Calle.cmd" usa Vite (npm run dev) en vez de este archivo.
param([int]$Port = 5173, [switch]$NoBrowser)

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$url  = "http://localhost:$Port/"

$mime = @{
  '.html'='text/html; charset=utf-8'; '.htm'='text/html; charset=utf-8'
  '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8'
  '.css'='text/css; charset=utf-8'; '.json'='application/json; charset=utf-8'
  '.png'='image/png'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.gif'='image/gif'
  '.svg'='image/svg+xml'; '.ico'='image/x-icon'; '.webp'='image/webp'
  '.mp3'='audio/mpeg'; '.ogg'='audio/ogg'; '.wav'='audio/wav'
  '.glb'='model/gltf-binary'; '.gltf'='model/gltf+json'; '.txt'='text/plain; charset=utf-8'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
try { $listener.Start() }
catch {
  # El puerto ya esta ocupado: lo mas probable es que el juego ya este abierto.
  Write-Host "El servidor ya estaba en marcha; abriendo el navegador."
  if (-not $NoBrowser) { Start-Process $url }
  exit 0
}

$Host.UI.RawUI.WindowTitle = 'La Calle - servidor (cierra esta ventana para apagarlo)'
Write-Host ''
Write-Host '  LA CALLE'
Write-Host "  Jugando en $url"
Write-Host '  Cierra esta ventana cuando termines de jugar.'
Write-Host ''
if (-not $NoBrowser) { Start-Process $url }

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $res = $ctx.Response
    try {
      $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      if ($rel -eq '') { $rel = 'index.html' }
      $full = [IO.Path]::GetFullPath((Join-Path $root $rel))
      if ((Test-Path -LiteralPath $full -PathType Container)) { $full = Join-Path $full 'index.html' }
      if (-not $full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $full -PathType Leaf)) {
        $res.StatusCode = 404
        $bytes = [Text.Encoding]::UTF8.GetBytes('No encontrado')
      } else {
        $ext = [IO.Path]::GetExtension($full).ToLowerInvariant()
        $type = $mime[$ext]; if (-not $type) { $type = 'application/octet-stream' }
        $res.ContentType = $type
        $res.Headers.Add('Cache-Control', 'no-store')
        $bytes = [IO.File]::ReadAllBytes($full)
      }
      $res.ContentLength64 = $bytes.Length
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } catch {
      try { $res.StatusCode = 500 } catch {}
    } finally {
      try { $res.OutputStream.Close() } catch {}
    }
  }
} finally {
  $listener.Stop()
}
