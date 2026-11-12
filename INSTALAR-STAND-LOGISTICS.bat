@echo off
cd /d "%~dp0"
echo.
echo Stand Logistics - instalacao portatil de recurso
echo.
echo Para uma instalacao normal usa o ficheiro StandLogistics_v0.41.2_Setup.exe.
echo Este script fica disponivel como alternativa de emergencia.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File ".\launcher\Instalar-StandLogistics.ps1"
