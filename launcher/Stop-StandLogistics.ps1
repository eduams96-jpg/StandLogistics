$ErrorActionPreference="SilentlyContinue"
$Root=Split-Path -Parent $PSScriptRoot
$Control=Join-Path $Root "data\server-control.json"
if(-not (Test-Path $Control)){Write-Host "Stand Logistics já está parado.";exit 0}
try{
  $c=Get-Content -Raw $Control | ConvertFrom-Json
  $body=@{controlToken=$c.controlToken}|ConvertTo-Json
  Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$($c.port)/api/system/shutdown" -ContentType "application/json" -Body $body -TimeoutSec 3 | Out-Null
  Start-Sleep -Milliseconds 500
  Write-Host "Stand Logistics parado corretamente."
  exit 0
}catch{
  try{
    $c=Get-Content -Raw $Control | ConvertFrom-Json
    Stop-Process -Id $c.pid -Force -ErrorAction SilentlyContinue
    Remove-Item $Control -Force -ErrorAction SilentlyContinue
    Write-Host "Servidor terminado."
    exit 0
  }catch{
    Write-Host "Não foi possível parar automaticamente."
    exit 1
  }
}
