param([string]$InstallDir=(Join-Path $(if(${env:ProgramFiles(x86)}){${env:ProgramFiles(x86)}}else{'C:\Program Files (x86)'}) 'Stand Logistics'),[string]$DataRoot=(Join-Path $env:LOCALAPPDATA 'Stand Logistics'))
$ErrorActionPreference='Stop'
$taskHelper=Join-Path $DataRoot 'updates\recovery-helper.exe'
if(-not (Test-Path -LiteralPath $taskHelper)){throw 'Helper de recuperação em falta. Usa o Setup por cima da instalação.'}
$env:STAND_DATA_DIR=Join-Path $DataRoot 'data';$env:STAND_UPDATE_DIR=Join-Path $DataRoot 'updates';$env:STAND_DESKTOP_DATA_ROOT=$DataRoot;$env:STAND_DESKTOP_EXE=Join-Path $InstallDir 'Stand Logistics.exe';$env:STAND_DESKTOP_READY_FILE=Join-Path $DataRoot 'desktop-ready.json';$env:STAND_DESKTOP_UPDATE_MARKER=Join-Path $DataRoot 'desktop-update-in-progress.json'
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$taskRoot=Join-Path $InstallDir 'resources\app'
& $taskHelper --mode recover --root $taskRoot --no-restart
if($LASTEXITCODE){throw 'Não foi possível recuperar a instalação. Os dados foram mantidos; consulta o Setup e os logs.'}
Start-Process -FilePath $env:STAND_DESKTOP_EXE -WorkingDirectory $InstallDir -WindowStyle Hidden
