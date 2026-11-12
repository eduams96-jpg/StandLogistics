@echo off
cd /d "%~dp0"
echo.
echo Stand Logistics - atualizacao manual de emergencia
echo.
echo O fluxo normal e: abrir a aplicacao ^> "Atualizar aplicacao" ^> selecionar .slupdate.
echo Este modo manual aceita um ZIP completo quando o atualizador integrado nao pode ser usado.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File ".\launcher\Atualizar-StandLogistics.ps1"
