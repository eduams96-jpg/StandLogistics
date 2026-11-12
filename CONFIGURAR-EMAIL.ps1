$ErrorActionPreference='Stop'
$Root=Split-Path -Parent $MyInvocation.MyCommand.Path
$Data=Join-Path $Root 'data'
New-Item -ItemType Directory -Force -Path $Data | Out-Null
Write-Host ''
Write-Host 'STAND LOGISTICS - CONFIGURAR EMAIL SMTP' -ForegroundColor Cyan
Write-Host 'A password fica cifrada pelo Windows para este utilizador (DPAPI).' -ForegroundColor DarkGray
Write-Host ''
$hostName=Read-Host 'Servidor SMTP (ex.: smtp.office365.com)'
$portText=Read-Host 'Porta [587]'; if([string]::IsNullOrWhiteSpace($portText)){$portText='587'}
$user=Read-Host 'Utilizador / email SMTP'
$from=Read-Host "Remetente [$user]"; if([string]::IsNullOrWhiteSpace($from)){$from=$user}
$secureText=Read-Host 'TLS direto (normalmente só porta 465)? [N]'; $secure=$secureText -match '^(s|sim|y|yes)$'
$pwd=Read-Host 'Password / App Password' -AsSecureString
$encrypted=$pwd | ConvertFrom-SecureString
$obj=[ordered]@{host=$hostName;port=[int]$portText;user=$user;from=$from;secure=$secure;passwordEncrypted=$encrypted;configuredAt=(Get-Date).ToString('o')}
$obj | ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $Data 'smtp-config.json')
Write-Host ''
Write-Host 'Configuração guardada. Fecha e volta a abrir o Stand Logistics.' -ForegroundColor Green
Read-Host 'Prime ENTER para terminar'
