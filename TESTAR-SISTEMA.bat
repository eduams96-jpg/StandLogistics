@echo off
setlocal
cd /d "%~dp0"
set "NODECMD="
if exist "runtime\node.exe" set "NODECMD=runtime\node.exe"
if not defined NODECMD (
  where node >nul 2>nul
  if not errorlevel 1 (
    node -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)" >nul 2>nul
    if not errorlevel 1 set "NODECMD=node"
  )
)
if not defined NODECMD (
  powershell -NoProfile -ExecutionPolicy Bypass -File ".\scripts-instalar-runtime.ps1"
  if errorlevel 1 goto ERRO
  set "NODECMD=runtime\node.exe"
)
echo.
echo A testar Stand Logistics sem tocar nos teus dados reais...
echo.
set NODE_NO_WARNINGS=1
%NODECMD% tests\smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\migration-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\complete-backup-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\operations-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\fair-archive-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\recovery-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\health-api-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\migration-audit-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\backup-health-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\preflight-recovery-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\control-shutdown-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\bulk-import-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\full-fair-simulation.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\attachment-bundle-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\automation-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\permissions-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\activity-api-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\intelligence-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\desktop-local-auth-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\desktop-backend-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\upgrade-framework-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\update-api-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\update-helper-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\bulk-import-advanced-smoke.mjs
if errorlevel 1 goto ERRO
%NODECMD% tests\deep-real-world-simulation.mjs
if errorlevel 1 goto ERRO
echo.
echo ===========================================
echo    TODOS OS TESTES PASSARAM
 echo ===========================================
pause
exit /b 0
:ERRO
echo.
echo [ERRO] Um dos testes falhou.
pause
exit /b 1
