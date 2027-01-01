$ErrorActionPreference='Stop'
$folder=$PSScriptRoot
$user=[Security.Principal.WindowsIdentity]::GetCurrent().Name
$name='KARMA SOC - Desktop'
$exe=Join-Path $folder 'StartKarma.exe'
if(!(Test-Path $exe)){throw 'Launcher missing'}
if(Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue){throw 'Task already exists'}
$settings=New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([timespan]::Zero) -StartWhenAvailable -RestartInterval (New-TimeSpan -Minutes 1) -RestartCount 100 -MultipleInstances IgnoreNew
$action=New-ScheduledTaskAction -Execute $exe -WorkingDirectory $folder
$principal=New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Description 'KARMA SOC local collector, notifications and desktop dashboard for the signed-in owner.' -Principal $principal -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $user) -Action $action -Settings $settings | Select-Object TaskName,State
