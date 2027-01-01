$ErrorActionPreference='Stop'
$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$source=Get-Content -LiteralPath install-boot.ps1 -Raw
$manifest=foreach($entry in @('boot.mjs','trusted.mjs','Sensor.exe','firewall.runtime.mjs','node_modules\ipaddr.js\lib\ipaddr.js')){
 $path=(Resolve-Path -LiteralPath $entry).Path
 $name=Split-Path -Leaf $entry
 if($name -eq 'ipaddr.js'){$name='ipaddr.cjs'}
 if($name -eq 'firewall.runtime.mjs'){$name='firewall.mjs'}
 @{path=$path;name=$name;hash=(Get-FileHash -LiteralPath $path).Hash}
}
$json=($manifest | ConvertTo-Json -Compress).Replace("'","''")
$cmd='$files=ConvertFrom-Json '''+$json+"'`n"+$source.Replace('OWNER_SID',$sid)
$encoded=[Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
$admin=Start-Process -FilePath "$PSHOME\powershell.exe" -Verb RunAs -ArgumentList "-NoProfile -NonInteractive -EncodedCommand $encoded" -WindowStyle Hidden -PassThru -Wait
"Install result $($admin.ExitCode)"

