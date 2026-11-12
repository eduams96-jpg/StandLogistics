$ErrorActionPreference="Stop"
Add-Type -AssemblyName System.Windows.Forms
$Root=Split-Path -Parent $PSScriptRoot
$r=[System.Windows.Forms.MessageBox]::Show("Desinstalar o Stand Logistics?`n`nPor segurança, os dados, anexos e backups serão mantidos.","Stand Logistics",[System.Windows.Forms.MessageBoxButtons]::YesNo,[System.Windows.Forms.MessageBoxIcon]::Question)
if($r -ne [System.Windows.Forms.DialogResult]::Yes){exit 0}
try{
  $stop=Join-Path $Root "launcher\Stop-StandLogistics.ps1";if(Test-Path $stop){& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $stop|Out-Null;Start-Sleep -Milliseconds 800}
  $Desktop=[Environment]::GetFolderPath("Desktop");$Programs=[Environment]::GetFolderPath("Programs")
  Remove-Item (Join-Path $Desktop "Stand Logistics.lnk") -Force -ErrorAction SilentlyContinue
  Remove-Item (Join-Path $Programs "Stand Logistics.lnk") -Force -ErrorAction SilentlyContinue
  & reg.exe DELETE "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Stand Logistics" /f 2>$null | Out-Null
  $keep=@("data","backups","runtime","updates","migration-reports","PRIMEIRO-LOGIN.txt","BACKUP-EXTERNO.txt","EMAIL-SMTP.json")
  Get-ChildItem -Force $Root | Where-Object {$keep -notcontains $_.Name} | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  [System.Windows.Forms.MessageBox]::Show("Stand Logistics desinstalado.`n`nOs teus dados foram mantidos em:`n$Root\data`n`nPodes eliminar essa pasta manualmente quando já não precisares dela.","Stand Logistics",[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Information)|Out-Null
}catch{[System.Windows.Forms.MessageBox]::Show("Não foi possível concluir a desinstalação:`n"+$_.Exception.Message,"Stand Logistics",[System.Windows.Forms.MessageBoxButtons]::OK,[System.Windows.Forms.MessageBoxIcon]::Error)|Out-Null;exit 1}
