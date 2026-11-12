@echo off
setlocal
cd /d "%~dp0"
echo.
echo Podes indicar uma pasta de OneDrive, disco externo ou outra pasta de backup.
echo O programa copia APENAS snapshots de backup; a base ativa continua local.
echo.
set /p DEST="Arrasta a pasta para aqui e prime ENTER: "
set DEST=%DEST:"=%
if "%DEST%"=="" exit /b 0
if not exist "%DEST%" mkdir "%DEST%"
>"BACKUP-EXTERNO.txt" echo %DEST%
echo Backup externo configurado para:
echo %DEST%
pause
