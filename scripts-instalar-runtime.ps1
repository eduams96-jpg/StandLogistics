$ErrorActionPreference='Stop'
$root=Split-Path -Parent $MyInvocation.MyCommand.Path
$runtime=Join-Path $root 'runtime'
$tmp=Join-Path $env:TEMP 'stand-logistics-node.zip'
$extract=Join-Path $env:TEMP 'stand-logistics-node'
$arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
$url="https://nodejs.org/download/release/v22.16.0/node-v22.16.0-win-$arch.zip"
Write-Host 'A descarregar Node.js portatil oficial...' -ForegroundColor Cyan
Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $tmp
if(Test-Path $extract){Remove-Item $extract -Recurse -Force}
Expand-Archive -Path $tmp -DestinationPath $extract -Force
$src=Join-Path $extract "node-v22.16.0-win-$arch"
if(Test-Path $runtime){Remove-Item $runtime -Recurse -Force}
New-Item -ItemType Directory -Path $runtime | Out-Null
Copy-Item (Join-Path $src 'node.exe') (Join-Path $runtime 'node.exe')
# Licenca do runtime oficial, quando presente.
if(Test-Path (Join-Path $src 'LICENSE')){Copy-Item (Join-Path $src 'LICENSE') (Join-Path $runtime 'NODE-LICENSE.txt')}
Remove-Item $tmp -Force -ErrorAction SilentlyContinue
Remove-Item $extract -Recurse -Force -ErrorAction SilentlyContinue
Write-Host 'Runtime pronto.' -ForegroundColor Green
