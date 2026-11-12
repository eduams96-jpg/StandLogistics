@echo off
setlocal
cd /d "%~dp0"
echo.
echo ====================================================
echo   STAND LOGISTICS - ENSAIO DE MIGRACAO REAL
echo ====================================================
echo.
echo Este teste usa uma base TEMPORARIA e nao altera os teus dados.
echo.
set /p FILE="Arrasta para aqui o JSON/Backup da v0.20.65 e prime ENTER: "
set "FILE=%FILE:"=%"
if not exist "%FILE%" (
  echo [ERRO] Ficheiro nao encontrado.
  pause
  exit /b 1
)
set "NODECMD="
if exist "runtime\node.exe" set "NODECMD=runtime\node.exe"
if not defined NODECMD (
  where node >nul 2>nul
  if not errorlevel 1 set "NODECMD=node"
)
if not defined NODECMD (
  powershell -NoProfile -ExecutionPolicy Bypass -File ".\scripts-instalar-runtime.ps1"
  if errorlevel 1 goto ERRO
  set "NODECMD=runtime\node.exe"
)
%NODECMD% tools\migration-rehearsal.mjs "%FILE%"
if errorlevel 1 goto ERRO
echo.
echo O ensaio passou. Consulta migration-reports para o relatorio completo.
pause
exit /b 0
:ERRO
echo.
echo O ensaio encontrou problemas. Nao importes para os dados reais antes de os rever.
pause
exit /b 1
