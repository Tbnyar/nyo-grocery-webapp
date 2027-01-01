@echo off
setlocal
set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "UI=%ROOT%ui"

net start MySQL80 >nul 2>&1

start "GSMS Flask API (5050)" cmd /k "cd /d ""%BACKEND%"" && python server.py --host 0.0.0.0 --port 5050"
start "GSMS UI Server (8080)" cmd /k "cd /d ""%UI%"" && python -m http.server 8080"

timeout /t 4 /nobreak >nul
start "" "http://127.0.0.1:8080/sales-dashboard.html"