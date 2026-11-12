@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Transicao-v0402.ps1" -Package "%~dp0StandLogistics_v0.41.2.slupdate"
if errorlevel 1 (
 echo A atualizacao nao ficou concluida. Consulta a mensagem acima.
) else (
 echo Atualizacao concluida. O Stand Logistics foi aberto novamente.
)
pause
