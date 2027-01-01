$ErrorActionPreference='Stop'
$root=Get-Location
$dir='release\app'
$agent="$dir\agent"
$wv='packaging\tools\webview'
$csc="$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
New-Item -ItemType Directory -Force $dir,$agent,"$agent\node_modules","$agent\dist\assets","$dir\licenses" | Out-Null
Copy-Item "$wv\lib\net462\Microsoft.Web.WebView2.Core.dll","$wv\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$wv\runtimes\win-x64\native\WebView2Loader.dll" -Destination $dir
Copy-Item "$wv\LICENSE.txt" "$dir\licenses\WebView2.txt"
Copy-Item "$wv\NOTICE.txt" "$dir\licenses\WebView2-Notice.txt"
& $csc /nologo /target:winexe /platform:x64 /optimize+ /win32icon:packaging\karma.ico /win32manifest:packaging\desktop.manifest "/out:$dir\KarmaSOC.exe" "/r:$dir\Microsoft.Web.WebView2.Core.dll" "/r:$dir\Microsoft.Web.WebView2.WinForms.dll" /resource:packaging\sound\Karma-Startup.wav,Karma.Startup.wav /resource:karma.svg,karma.svg packaging\Caption.cs packaging\OwlSplash.cs packaging\Desktop.cs
if($LASTEXITCODE){throw 'Desktop build failed'}
& $csc /nologo /target:winexe /platform:x64 /optimize+ /win32icon:packaging\karma.ico "/out:$agent\KarmaTray.exe" KarmaTray.cs
if($LASTEXITCODE){throw 'Tray build failed'}
Copy-Item 'C:\Program Files\nodejs\node.exe',server.mjs,inventory.mjs,inventory.ps1,app-advisories.mjs,update-metadata.ps1,system-health.mjs,device-check.ps1,startup.mjs,installed-apps.ps1,program-picker.mjs,app-rules.mjs,trusted.mjs,history.mjs,background.mjs,sensor-health.mjs,guard.mjs,geo.mjs,apps.mjs,firewall.mjs,network.mjs,collect.ps1,network.ps1,city.mmdb -Destination $agent
New-Item -ItemType Directory -Force "$agent\packaging\sound" | Out-Null
Copy-Item packaging\sound\Karma-Startup.wav "$agent\packaging\sound"
Copy-Item dist\index.html "$agent\dist"
Copy-Item dist\assets\* "$agent\dist\assets"
foreach($mod in 'ipaddr.js','ws','mmdb-lib','tiny-lru','maxmind'){
 Copy-Item -Recurse -Force "node_modules\$mod" "$agent\node_modules"
}
Copy-Item 'packaging\tools\node-license.txt' "$dir\licenses\node.txt"
Copy-Item 'packaging\tools\nsis\COPYING' "$dir\licenses\nsis.txt"
