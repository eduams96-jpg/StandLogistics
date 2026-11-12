$ErrorActionPreference="Stop"
$Root=Split-Path -Parent $PSScriptRoot
$Wsh=New-Object -ComObject WScript.Shell
$Icon=Join-Path $Root "assets\StandLogistics.ico"
function MakeShortcut($Path){
  $Dir=Split-Path -Parent $Path;if(-not (Test-Path $Dir)){New-Item -ItemType Directory -Force -Path $Dir|Out-Null}
  $S=$Wsh.CreateShortcut($Path)
  $S.TargetPath="$env:WINDIR\System32\wscript.exe"
  $S.Arguments="`"$(Join-Path $Root 'Stand Logistics.vbs')`""
  $S.WorkingDirectory=$Root
  if(Test-Path $Icon){$S.IconLocation=$Icon}
  $S.Description="Stand Logistics"
  $S.Save()
}
$Desktop=[Environment]::GetFolderPath("Desktop")
$Programs=[Environment]::GetFolderPath("Programs")
MakeShortcut (Join-Path $Desktop "Stand Logistics.lnk")
MakeShortcut (Join-Path $Programs "Stand Logistics.lnk")
Write-Host "Atalhos do Stand Logistics criados."
