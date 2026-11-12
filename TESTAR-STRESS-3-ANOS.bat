@echo off
setlocal
cd /d "%~dp0"
set "NODECMD="
if exist "runtime\node.exe" set "NODECMD=runtime\node.exe"
if not defined NODECMD where node >nul 2>nul && set "NODECMD=node"
if not defined NODECMD (
  echo Runtime Node nao encontrado. Executa primeiro INICIAR-STAND-LOGISTICS.bat.
  pause
  exit /b 1
)
echo.
echo ============================================
echo   STAND LOGISTICS - STRESS 3 ANOS
 echo ============================================
echo.
echo Este teste usa uma base TEMPORARIA.
echo Nao altera os teus dados reais.
echo.
%NODECMD% tests\real-life-stress.mjs
if errorlevel 1 goto ERRO
echo.
echo [OK] Stress de 3 anos concluido.
echo Consulta tests\STRESS-3-YEARS-v0.31.7-Lite.json
pause
exit /b 0
:ERRO
echo.
echo [ERRO] O teste de stress falhou.
pause
exit /b 1
