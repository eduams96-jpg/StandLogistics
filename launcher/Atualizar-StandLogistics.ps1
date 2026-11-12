$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Msg($text,$title="Stand Logistics") { [System.Windows.Forms.MessageBox]::Show($text,$title,[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Information) | Out-Null }
function Fail($text) { [System.Windows.Forms.MessageBox]::Show($text,"Stand Logistics - Atualização",[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Error) | Out-Null; exit 1 }
function VersionText($dir) { $f=Join-Path $dir "VERSION.txt"; if(Test-Path $f){ return (Get-Content -Raw $f).Trim() }; return "versão desconhecida" }

$dlg = New-Object System.Windows.Forms.OpenFileDialog
$dlg.Title = "Selecionar nova versão do Stand Logistics (.zip)"
$dlg.Filter = "Stand Logistics ZIP (*.zip)|*.zip"
if($dlg.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK){ exit 0 }
$Zip = $dlg.FileName
$stamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$Updates = Join-Path $Root "updates"
$Stage = Join-Path $env:TEMP "stand-logistics-update-$stamp"
$Rollback = Join-Path $Updates "rollback-$stamp"
$Safety = Join-Path $Updates "data-safety-$stamp"
New-Item -ItemType Directory -Force -Path $Updates,$Stage,$Rollback,$Safety | Out-Null

try {
  $oldVersion = VersionText $Root
  # Para o servidor e garante que SQLite/WAL já não estão abertos.
  $stop = Join-Path $Root "launcher\Stop-StandLogistics.ps1"
  if(Test-Path $stop){ & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $stop | Out-Null; Start-Sleep -Milliseconds 900 }

  # Cópia de segurança dos dados antes de qualquer alteração de programa.
  if(Test-Path (Join-Path $Root "data")){ Copy-Item (Join-Path $Root "data") (Join-Path $Safety "data") -Recurse -Force }
  if(Test-Path (Join-Path $Root "backups")){ Copy-Item (Join-Path $Root "backups") (Join-Path $Safety "backups") -Recurse -Force }
  foreach($f in @("PRIMEIRO-LOGIN.txt","BACKUP-EXTERNO.txt","EMAIL-SMTP.json")){ $p=Join-Path $Root $f;if(Test-Path $p){Copy-Item $p $Safety -Force} }

  Expand-Archive -LiteralPath $Zip -DestinationPath $Stage -Force
  $Candidates = @((Get-Item $Stage)) + @(Get-ChildItem -Path $Stage -Directory -Recurse)
  $Candidate = $Candidates | Where-Object { (Test-Path (Join-Path $_.FullName "app\server.mjs")) -and (Test-Path (Join-Path $_.FullName "public\app.js")) -and (Test-Path (Join-Path $_.FullName "VERSION.txt")) } | Select-Object -First 1
  if(-not $Candidate){ Fail "O ZIP selecionado não contém uma versão válida do Stand Logistics." }
  $NewRoot = $Candidate.FullName
  $newVersion = VersionText $NewRoot

  # Snapshot de rollback apenas do programa; dados ficam na cópia de segurança separada.
  $preserve = @("data","backups","runtime","updates","migration-reports")
  Get-ChildItem -Force $Root | Where-Object { $preserve -notcontains $_.Name } | ForEach-Object { Copy-Item $_.FullName $Rollback -Recurse -Force }

  # Copia o programa novo sem tocar nos dados/configurações locais.
  Get-ChildItem -Force $NewRoot | Where-Object { $preserve -notcontains $_.Name -and $_.Name -notin @("PRIMEIRO-LOGIN.txt","BACKUP-EXTERNO.txt","EMAIL-SMTP.json") } | ForEach-Object {
    $dest = Join-Path $Root $_.Name
    if(Test-Path $dest){ Remove-Item $dest -Recurse -Force }
    Copy-Item $_.FullName $dest -Recurse -Force
  }

  $historyFile = Join-Path $Root "data\update-history.json"
  $history = @()
  if(Test-Path $historyFile){ try { $history = @(Get-Content -Raw $historyFile | ConvertFrom-Json) } catch { $history=@() } }
  $entry=[pscustomobject]@{updatedAt=(Get-Date).ToString("o");from=$oldVersion;to=$newVersion;package=(Split-Path -Leaf $Zip);rollback=$Rollback;safety=$Safety}
  $history=@($entry)+$history | Select-Object -First 20
  $history | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 $historyFile

  Remove-Item $Stage -Recurse -Force -ErrorAction SilentlyContinue
  Msg "Atualização concluída.`n`n$oldVersion`n→ $newVersion`n`nOs dados foram preservados e existe uma cópia de segurança em:`n$Safety"
  Start-Process "wscript.exe" -ArgumentList ('"'+(Join-Path $Root 'Stand Logistics.vbs')+'"')
} catch {
  try {
    if(Test-Path $Rollback){
      Get-ChildItem -Force $Rollback | ForEach-Object { $dest=Join-Path $Root $_.Name;if(Test-Path $dest){Remove-Item $dest -Recurse -Force -ErrorAction SilentlyContinue};Copy-Item $_.FullName $dest -Recurse -Force }
    }
  } catch {}
  Fail ("A atualização falhou. O programa anterior foi reposto quando possível.`n`n"+$_.Exception.Message+"`n`nCópia de segurança dos dados: "+$Safety)
}
