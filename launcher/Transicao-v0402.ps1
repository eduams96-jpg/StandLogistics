param(
 [Parameter(Mandatory=$true)][string]$Package,
 [string]$InstallDir=(Join-Path $env:LOCALAPPDATA 'Programs\Stand Logistics'),
 [string]$DataRoot=(Join-Path $env:LOCALAPPDATA 'Stand Logistics')
)
$ErrorActionPreference='Stop'
$taskApp=Join-Path $InstallDir 'resources\app'
$taskReadyPath=Join-Path $DataRoot 'desktop-ready.json'
$taskReady=Get-Content -LiteralPath $taskReadyPath -Raw -Encoding UTF8 | ConvertFrom-Json
if($taskReady.version -ne '0.40.2'){throw 'Esta transição aplica-se apenas à v0.40.2 aberta.'}
$taskControl=Get-Content -LiteralPath (Join-Path $DataRoot 'data\server-control.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$taskBase='http://127.0.0.1:'+$taskControl.port+'/api'
$taskAuth=Invoke-RestMethod ($taskBase+'/auth/desktop') -Method Post -ContentType 'application/json' -Body '{}'
$taskHeaders=@{Authorization=('Bearer '+$taskAuth.token)}
$taskPackagePath=(Resolve-Path -LiteralPath $Package).Path
$taskBody=@{fileName=[IO.Path]::GetFileName($taskPackagePath);dataBase64=[Convert]::ToBase64String([IO.File]::ReadAllBytes($taskPackagePath))}|ConvertTo-Json -Compress
$taskStage=Invoke-RestMethod ($taskBase+'/update/stage') -Method Post -Headers $taskHeaders -ContentType 'application/json' -Body $taskBody
Invoke-RestMethod ($taskBase+'/backup') -Method Post -Headers $taskHeaders | Out-Null
$taskUpdates=Join-Path $DataRoot 'updates'
$taskMarker=Join-Path $DataRoot 'desktop-update-in-progress.json'
$taskHelperSource=Join-Path $InstallDir 'resources\updater\StandLogisticsDesktopUpdater.exe'
if(-not(Test-Path -LiteralPath $taskHelperSource)){$taskHelperSource=Join-Path $taskApp 'desktop\bin\StandLogisticsDesktopUpdater.exe'}
$taskHelper=Join-Path $taskUpdates ('compat-v0402-'+[Guid]::NewGuid().ToString('N')+'.exe')
Copy-Item -LiteralPath $taskHelperSource -Destination $taskHelper
$taskSchema=@{schema=3;version='0.40.2'}|ConvertTo-Json
[IO.File]::WriteAllText((Join-Path $DataRoot 'data\update-schema.json'),$taskSchema)
[IO.File]::WriteAllText($taskMarker,(@{mode='apply';from='0.40.2';to=$taskStage.summary.version;at=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json))
$taskShutdown=@{controlToken=$taskControl.controlToken}|ConvertTo-Json -Compress
Invoke-RestMethod ($taskBase+'/system/shutdown') -Method Post -ContentType 'application/json' -Body $taskShutdown | Out-Null
$taskEnv=@{ELECTRON_RUN_AS_NODE=$null;STAND_DATA_DIR=(Join-Path $DataRoot 'data');STAND_UPDATE_DIR=$taskUpdates;STAND_DESKTOP_DATA_ROOT=$DataRoot;STAND_DESKTOP_EXE=(Join-Path $InstallDir 'Stand Logistics.exe');STAND_ELECTRON_PID=[string]$taskReady.pid;STAND_DESKTOP_READY_FILE=$taskReadyPath;STAND_DESKTOP_UPDATE_MARKER=$taskMarker}
$taskPrevious=@{}
try{
 foreach($taskKey in $taskEnv.Keys){$taskPrevious[$taskKey]=[Environment]::GetEnvironmentVariable($taskKey,'Process');[Environment]::SetEnvironmentVariable($taskKey,$taskEnv[$taskKey],'Process')}
 $taskExe=Join-Path $InstallDir 'Stand Logistics.exe'
 $taskOldProcess=Get-Process -Id $taskReady.pid -ErrorAction SilentlyContinue
 if($taskOldProcess){if($taskOldProcess.Path -ne $taskExe){throw 'O processo aberto não corresponde à instalação indicada.'};Stop-Process -Id $taskReady.pid -Force}
 Start-Sleep -Milliseconds 1000
 $taskArgs='--mode apply --no-restart --root "'+$taskApp+'" --package "'+$taskStage.packagePath+'"'
 $taskProcess=Start-Process -FilePath $taskHelper -ArgumentList $taskArgs -WorkingDirectory $taskUpdates -WindowStyle Hidden -PassThru
 if(-not $taskProcess.WaitForExit(120000)){throw 'O updater ainda está a trabalhar. Consulta o resultado nas Definições.'}
 $taskResult=Get-Content -LiteralPath (Join-Path $DataRoot 'data\update-result.json') -Raw -Encoding UTF8|ConvertFrom-Json
 if(-not $taskResult.ok){throw $taskResult.message}
 $taskStarted=[DateTime]::UtcNow
 Remove-Item -LiteralPath $taskReadyPath -Force -ErrorAction SilentlyContinue
 $taskNewProcess=Start-Process -FilePath $taskExe -WorkingDirectory $InstallDir -WindowStyle Hidden -PassThru
 $taskHealthy=$false
 for($taskAttempt=0;$taskAttempt -lt 90;$taskAttempt++){
  Start-Sleep -Milliseconds 500
  if(Test-Path -LiteralPath $taskReadyPath){try{$taskNewReady=Get-Content -LiteralPath $taskReadyPath -Raw -Encoding UTF8|ConvertFrom-Json;if($taskNewReady.ok -and $taskNewReady.version -eq $taskStage.summary.version){$taskHealthy=$true;break}}catch{}}
 }
 if(-not $taskHealthy){
  Stop-Process -Id $taskNewProcess.Id -Force -ErrorAction SilentlyContinue
  $taskHistory=Get-Content -LiteralPath (Join-Path $DataRoot 'data\update-history.json') -Raw -Encoding UTF8|ConvertFrom-Json
  $taskRollback=$taskHistory[0].rollback
  $taskRollbackArgs='--mode rollback --no-restart --root "'+$taskApp+'" --rollback "'+$taskRollback+'"'
  $taskRollbackProcess=Start-Process -FilePath $taskHelper -ArgumentList $taskRollbackArgs -WorkingDirectory $taskUpdates -WindowStyle Hidden -PassThru
  if(-not $taskRollbackProcess.WaitForExit(60000) -or $taskRollbackProcess.ExitCode -ne 0){throw 'O novo arranque e a reposição falharam. Os dados permanecem na pasta indicada.'}
  Start-Process -FilePath $taskExe -WorkingDirectory $InstallDir -WindowStyle Hidden | Out-Null
  throw 'O novo arranque não ficou saudável; a versão anterior foi reposta.'
 }
 $taskResult.message='Atualização concluída e aplicação saudável (transição da v0.40.2).'
 $taskResult.at=[DateTime]::UtcNow.ToString('o')
 [IO.File]::WriteAllText((Join-Path $DataRoot 'data\update-result.json'),($taskResult|ConvertTo-Json))
 Write-Output ('Atualização concluída: '+$taskResult.version)
}finally{
 foreach($taskKey in $taskPrevious.Keys){[Environment]::SetEnvironmentVariable($taskKey,$taskPrevious[$taskKey],'Process')}
 if($taskProcess -and $taskProcess.HasExited){Remove-Item -LiteralPath $taskHelper -Force -ErrorAction SilentlyContinue}
}
