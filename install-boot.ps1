$ErrorActionPreference='Stop'
$node='C:\Program Files\nodejs\node.exe'
$dest='C:\Program Files\Karma SOC'
$taskName='KARMA SOC - Boot protection'
if((Test-Path -LiteralPath $dest) -or (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue)){exit 11}
New-Item -ItemType Directory -Path $dest | Out-Null
& "$env:SystemRoot\System32\icacls.exe" $dest /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*OWNER_SID:(OI)(CI)RX'
if($LASTEXITCODE){exit 12}
foreach($item in $files){
 $out=Join-Path $dest $item.name
 [IO.File]::WriteAllBytes($out,[IO.File]::ReadAllBytes($item.path))
 if((Get-FileHash -LiteralPath $out).Hash -ne $item.hash){exit 13}
}
$action=New-ScheduledTaskAction -Execute $node -Argument '"C:\Program Files\Karma SOC\boot.mjs"' -WorkingDirectory $dest
$settings=New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([timespan]::Zero) -StartWhenAvailable -RestartInterval (New-TimeSpan -Minutes 1) -RestartCount 100 -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $taskName -Description 'KARMA SOC local network sensor and Feodo Tracker match blocking. Runs before sign-in.' -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) -Settings $settings -User 'SYSTEM' -RunLevel Highest | Out-Null
Start-ScheduledTask -TaskName $taskName
exit 0
