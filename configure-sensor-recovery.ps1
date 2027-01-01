$ErrorActionPreference='Stop'
$name='KARMA SOC - Boot protection'
$task=Get-ScheduledTask -TaskName $name -TaskPath '\'
$action=@($task.Actions)
if($action.Count -ne 1 -or $action[0].Execute -ne 'C:\Program Files\nodejs\node.exe' -or $action[0].Arguments -ne '"C:\Program Files\Karma SOC\boot.mjs"' -or $action[0].WorkingDirectory -ne 'C:\Program Files\Karma SOC'){exit 11}
if($task.Settings.MultipleInstances -ne 'IgnoreNew' -or $task.State -eq 'Disabled'){exit 12}
$original=@($task.Triggers)
if(!($original | Where-Object {$_.CimClass.CimClassName -eq 'MSFT_TaskBootTrigger'})){exit 13}
if(!($original | Where-Object {$_.Id -eq 'KarmaSensorRecovery'})){
 $retry=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
 $retry.Id='KarmaSensorRecovery'
 $backup='C:\Program Files\Karma SOC\boot-task-before-recovery.xml'
 if(!(Test-Path -LiteralPath $backup)){Export-ScheduledTask -TaskName $name -TaskPath '\' | Set-Content -LiteralPath $backup -Encoding Unicode}
 Set-ScheduledTask -TaskName $name -TaskPath '\' -Trigger ($original+@($retry)) | Out-Null
}
$updated=Get-ScheduledTask -TaskName $name -TaskPath '\'
if(!($updated.Triggers | Where-Object {$_.Id -eq 'KarmaSensorRecovery' -and $_.Repetition.Interval -eq 'PT1M'}) -or $updated.Settings.MultipleInstances -ne 'IgnoreNew'){exit 14}
if($updated.State -eq 'Ready'){Start-ScheduledTask -InputObject $updated}
exit 0
