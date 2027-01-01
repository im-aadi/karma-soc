$notices="IP Geolocation by DB-IP (https://db-ip.com/). DB-IP City Lite, December 2026. CC BY 4.0: https://creativecommons.org/licenses/by/4.0/. World geometry: Natural Earth. Magic UI Number Ticker adapted from magicui.design. Feodo Tracker data by abuse.ch / https://feodotracker.abuse.ch/. Other licenses follow.`r`n"
$mods=@('react','react-dom','scheduler','animejs','motion','framer-motion','motion-dom','motion-utils','lucide-react','recharts','recharts-scale','react-is','eventemitter3','@reduxjs/toolkit','redux','reselect','redux-thunk','immer','react-redux','use-sync-external-store','victory-vendor','es-toolkit','decimal.js-light','clsx','@fontsource-variable/manrope','@fontsource/ibm-plex-mono','d3-geo','world-atlas','topojson-client','tailwindcss')
$mods+=(Get-ChildItem -Directory node_modules -Filter 'd3-*').Name
foreach($mod in ($mods | Sort-Object -Unique)){
 if(Test-Path "node_modules\$mod"){
  $license=Get-ChildItem "node_modules\$mod" -File | Where-Object {$_.Name -match '^(LICENSE|OFL|LICENCE)'} | Select-Object -First 1
  if($license){$notices+="`r`n"+$mod+"`r`n"+(Get-Content -LiteralPath $license.FullName -Raw -Encoding UTF8)}
 }
}
$notices | Set-Content -Encoding UTF8 "$dir\licenses\frontend.txt"
Copy-Item -LiteralPath "$PSScriptRoot\..\LICENSE" -Destination "$dir\licenses\KARMA-SOC.txt"
$base=(Resolve-Path $dir).Path
$lines=foreach($file in Get-ChildItem $base -Recurse -File){
 'Delete "$INSTDIR'+$file.FullName.Substring($base.Length)+'"'
}
$lines+=foreach($folder in (Get-ChildItem $base -Recurse -Directory | Sort-Object { $_.FullName.Length } -Descending)){
 'RMDir "$INSTDIR'+$folder.FullName.Substring($base.Length)+'"'
}
$lines | Set-Content -Encoding UTF8 packaging\files.nsh
& .\packaging\tools\nsis\makensis.exe /V2 packaging\setup.nsi
if($LASTEXITCODE){throw 'Setup failed'}
Get-Item release\KarmaSOC-Setup-x64.exe | Select-Object FullName,Length
