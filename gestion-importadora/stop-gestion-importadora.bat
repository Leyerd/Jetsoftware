@echo off
echo Deteniendo Gestión Importadora...
:: Kill any node process running vite on port 5173
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5173" ^| findstr "LISTENING"') do (
    taskkill /PID %%a /F >nul 2>nul
)
echo Gestión Importadora detenido.
timeout /t 2 >nul
