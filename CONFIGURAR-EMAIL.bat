@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File ".\CONFIGURAR-EMAIL.ps1"
