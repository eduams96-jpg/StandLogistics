$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$Data = Join-Path $Root "data"
New-Item -ItemType Directory -Force -Path $Data | Out-Null
$Log = Join-Path $Data "launcher.log"

function Log($Text) {
  Add-Content -Path $Log -Value "$(Get-Date -Format o) $Text"
}
function ShowError($Text) {
  Log "ERRO: $Text"
  Add-Type -AssemblyName PresentationFramework -ErrorAction SilentlyContinue
  [System.Windows.MessageBox]::Show($Text, "Stand Logistics", "OK", "Error") | Out-Null
}
function Get-Node {
  $portable = Join-Path $Root "runtime\node.exe"
  if (Test-Path $portable) { return $portable }
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) {
    try {
      $major = [int]((& $cmd.Source --version).TrimStart("v").Split(".")[0])
      if ($major -ge 22) { return $cmd.Source }
    } catch {}
  }
  Log "Runtime Node não encontrado; a instalar runtime portátil."
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Root "scripts-instalar-runtime.ps1")
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $portable)) { throw "Não foi possível preparar o runtime portátil." }
  return $portable
}
function Health {
  try {
    $r = Invoke-RestMethod -Uri "http://127.0.0.1:3030/api/health" -TimeoutSec 1
    return $r.ok -eq $true
  } catch { return $false }
}
function Open-App {
  $url = "http://localhost:3030"
  $edgeCandidates = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
  )
  $edge = $edgeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($edge) {
    Start-Process -FilePath $edge -ArgumentList "--app=$url","--start-maximized"
  } else {
    Start-Process $url
  }
}

try {
  Log "Arranque pedido."
  $Node = Get-Node
  if (Health) {
    Log "Servidor já estava ativo."
    Open-App
    exit 0
  }

  & $Node (Join-Path $Root "app\preflight.mjs") *>> $Log
  if ($LASTEXITCODE -ne 0) {
    throw "O diagnóstico de arranque encontrou um problema que não conseguiu recuperar. Consulta data\preflight.log."
  }

  $ServerLog = Join-Path $Data "server.log"
  $ServerErr = Join-Path $Data "server-error.log"
  $env:NODE_NO_WARNINGS = "1"
  Start-Process -FilePath $Node -ArgumentList @("app\server.mjs") -WorkingDirectory $Root -WindowStyle Hidden -RedirectStandardOutput $ServerLog -RedirectStandardError $ServerErr

  $ready = $false
  for ($i=0; $i -lt 45; $i++) {
    Start-Sleep -Milliseconds 500
    if (Health) { $ready = $true; break }
  }
  if (-not $ready) { throw "O servidor não ficou disponível. Consulta data\server.log e data\server-error.log." }

  Log "Servidor pronto."
  Open-App
} catch {
  ShowError $_.Exception.Message
  exit 1
}
