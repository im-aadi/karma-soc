$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
if((Get-Location).Path -ne (Split-Path -Parent $PSScriptRoot)){throw 'Incorrect project directory'}
New-Item -ItemType Directory -Force 'packaging\tools','release' | Out-Null
function Get-KarmaBuildDependency($address,$name,$hash,$destination){
 $archive=Join-Path 'packaging\tools' $name
 if(!(Test-Path $archive)){curl.exe -fsSL $address -o $archive}
 if((Get-FileHash -LiteralPath $archive).Hash -ne $hash){throw "Checksum mismatch $name"}
 New-Item -ItemType Directory -Force $destination | Out-Null
 tar.exe -xf $archive -C $destination
 if($LASTEXITCODE){throw "Cannot extract $name"}
}
Get-KarmaBuildDependency 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4402.50/microsoft.web.webview2.1.0.4402.50.nupkg' 'webview.zip' 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B' 'packaging\tools\webview'
Get-KarmaBuildDependency 'https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis-3.0.4.1/nsis-3.0.4.1.7z' 'nsis.7z' '9877DF902530F96357D13A7A31AE2B9DF67F48B11FFC9A1700A7C961574EC5FA' 'packaging\tools\nsis'
$version=& 'C:\Program Files\nodejs\node.exe' -p 'process.version'
curl.exe -fsSL "https://raw.githubusercontent.com/nodejs/node/$version/LICENSE" -o packaging/tools/node-license.txt
if($LASTEXITCODE){throw 'Node license unavailable'}
if(!(Test-Path 'city.mmdb')){throw 'Add the DB-IP City Lite database first.'}
if(Test-Path 'release\app'){
 $backup='app-backup-'+(Get-Date -Format 'yyyyMMdd-HHmmss')
 Rename-Item -LiteralPath 'release\app' -NewName $backup
}
node packaging/make-icon.mjs
if($LASTEXITCODE){throw 'Icon build failed'}
npm.cmd run build
if($LASTEXITCODE){throw 'Web build failed'}
. "$PSScriptRoot\build.ps1"
. "$PSScriptRoot\installer.ps1"
