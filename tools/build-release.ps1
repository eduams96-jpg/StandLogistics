param([string]$Destination)
$ErrorActionPreference='Stop'
$taskSource=Split-Path $PSScriptRoot -Parent
if(-not $Destination){$Destination=Join-Path $taskSource 'build\release'}
$taskDestination=[IO.Path]::GetFullPath($Destination)
$taskNode=(Get-Command node -ErrorAction Stop).Source
$taskGoCmd=Get-Command go -ErrorAction SilentlyContinue
$taskGo=if($taskGoCmd){$taskGoCmd.Source}else{
  $localGo=Join-Path (Split-Path (Split-Path $taskSource -Parent) -Parent) 'toolchain\go\bin\go.exe'
  if(-not (Test-Path $localGo)){$localGo='D:\CODEX\StandLogistics\work\toolchain\go\bin\go.exe'}
  if(-not (Test-Path $localGo)){throw 'Go compiler not found'}
  $localGo
}
$taskVersion=(Get-Content (Join-Path $taskSource 'package.json') -Raw | ConvertFrom-Json).version
New-Item -ItemType Directory -Path $taskDestination -Force | Out-Null
$env:GO111MODULE='off'
Push-Location -LiteralPath $taskSource
try { & $taskGo build -ldflags='-H=windowsgui' -o (Join-Path $taskSource 'desktop\bin\StandLogisticsDesktopUpdater.exe') './desktop/updater' }
finally { Pop-Location }
if($LASTEXITCODE){throw 'Falhou o build do atualizador'}
$env:STAND_RELEASE_WORK=$taskDestination;$env:STAND_RELEASE_VERSION=$taskVersion
& $taskNode (Join-Path $PSScriptRoot 'prepare-release.mjs')
if($LASTEXITCODE){throw 'Falhou a preparação do pacote'}
Compress-Archive -Path (Join-Path $taskDestination 'payload\*') -DestinationPath (Join-Path $taskDestination 'installer\payload.zip') -Force
Copy-Item -Path (Join-Path $taskDestination 'installer\payload.zip') -Destination (Join-Path $taskSource 'desktop\installer\payload.zip') -Force
& $taskGo build -ldflags='-H=windowsgui' -o (Join-Path $taskDestination "StandLogistics_v${taskVersion}_Setup.exe") (Join-Path $taskDestination 'installer\main.go')
if($LASTEXITCODE){throw 'Falhou o build do Setup'}
Write-Output "Pacote e Setup criados em $taskDestination. Executa os testes antes de distribuir."
