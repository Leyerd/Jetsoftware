@echo off
title Gestión Importadora Server
cd /d "%~dp0"

:: Check if node is available
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo ERROR: Node.js no encontrado. Instala Node.js desde https://nodejs.org
    pause
    exit /b 1
)

:: Check if node_modules exists
if not exist "node_modules" (
    echo Instalando dependencias...
    call npm install
    if %errorlevel% neq 0 (
        echo ERROR: No se pudieron instalar las dependencias.
        pause
        exit /b 1
    )
)

:: Start Vite dev server and open browser
echo Iniciando Gestión Importadora...
echo Cierra esta ventana o ejecuta stop-jet-manager.bat para detener.
start "" http://localhost:5173
call npm run dev
