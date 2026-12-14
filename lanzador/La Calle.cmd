@echo off
rem Lanzador de "La Calle": arranca el juego y abre el navegador.
title La Calle
cd /d "%~dp0.."
where npm >nul 2>nul
if errorlevel 1 goto sin_node
if not exist "node_modules" (
  echo Instalando dependencias por primera vez...
  call npm install
)
call npm run dev -- --port 5173 --open
goto fin
:sin_node
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0servidor.ps1"
:fin
