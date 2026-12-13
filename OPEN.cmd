@echo off
setlocal
cd /d "%~dp0"
cd /d "%~dp0input 1"
node server.mjs
if errorlevel 1 pause
