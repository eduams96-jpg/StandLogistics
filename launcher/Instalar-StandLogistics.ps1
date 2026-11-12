$ErrorActionPreference="Stop"
Add-Type -AssemblyName System.Windows.Forms
$Source=Split-Path -Parent $PSScriptRoot
$Default=Join-Path $env:LOCALAPPDATA "Stand Logistics"
$answer=[System.Windows.Forms.MessageBox]::Show("Instalar o Stand Logistics em:`n$Default`n`nOs dados futuros ficam nessa pasta e as atualizações preservam-nos.","Instalar Stand Logistics",[System.Windows.Forms.MessageBoxButtons]::OKCancel,[System.Windows.Forms.MessageBoxIcon]::Information)
if($answer -ne [System.Windows.Forms.DialogResult]::OK){exit 0}
try{
  New-Item -ItemType Directory -Force -Path $Default | Out-Null
  $exclude=@("data","backups","runtime","updates","migration-reports")
  Get-ChildItem -Force $Source | Where-Object {$exclude -notcontains $_.Name} | ForEach-Object { $dest=Join-Path $Default $_.Name;if(Test-Path $dest){Remove-Item $dest -Recurse -Force};Copy-Item $_.FullName $dest -Recurse -Force }
  New-Item -ItemType Directory -Force -Path (Join-Path $Default "data"),(Join-Path $Default "backups") | Out-Null
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Default "launcher\Criar-Atalho.ps1") | Out-Null
  [System.Windows.Forms.MessageBox]::Show("Instalação concluída.`n`nFoi criado um atalho no Ambiente de Trabalho.","Stand Logistics",[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Information)|Out-Null
  Start-Process "wscript.exe" -ArgumentList ('"'+(Join-Path $Default 'Stand Logistics.vbs')+'"')
}catch{[System.Windows.Forms.MessageBox]::Show("Não foi possível instalar:`n"+$_.Exception.Message,"Stand Logistics",[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Error)|Out-Null;exit 1}
