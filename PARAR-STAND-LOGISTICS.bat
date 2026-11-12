@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File ".\launcher\Stop-StandLogistics.ps1"
timeout /t 1 >nul
