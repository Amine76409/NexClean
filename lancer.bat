@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js n'est pas installe : https://nodejs.org & pause & exit /b)
if not exist node_modules (call npm ci && node node_modules\electron\install.js)
call npm run demarrer
if errorlevel 1 pause
