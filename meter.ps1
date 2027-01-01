$ErrorActionPreference='Stop'
$listener=Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 4173 -State Listen
$owner=$listener.OwningProcess
if((Get-Process -Id $owner).ProcessName -ne 'node'){throw 'Start KARMA SOC first'}
$exe=Join-Path $PSScriptRoot 'AppMeter.exe'
if(!(Test-Path -LiteralPath $exe) -or (Get-Item "$PSScriptRoot\AppMeter.cs").LastWriteTime -gt (Get-Item $exe).LastWriteTime){
 & "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /platform:x64 /target:winexe "/out:$exe" "$PSScriptRoot\AppMeter.cs"
 if($LASTEXITCODE){throw 'Build failed'}
}
$meter=Start-Process -FilePath $exe -ArgumentList "$owner" -Verb RunAs -WindowStyle Hidden -PassThru
if($meter.WaitForExit(3000)){throw "Meter stopped: $($meter.ExitCode)"}
