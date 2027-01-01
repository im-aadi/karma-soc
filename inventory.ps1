$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$roots=@('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall','HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall','HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall')
foreach($root in $roots){
 if(!(Test-Path -LiteralPath $root)){continue}
 foreach($key in Get-ChildItem -LiteralPath $root -ErrorAction SilentlyContinue){
  try{
   $name=$key.GetValue('DisplayName')
   if(!$name -or $key.GetValue('SystemComponent') -eq 1 -or $key.GetValue('ParentKeyName')){continue}
   @{name=[string]$name;version=[string]$key.GetValue('DisplayVersion');publisher=[string]$key.GetValue('Publisher');localId=$key.PSChildName;source='Windows'} | ConvertTo-Json -Compress
  }catch{}
 }
}
try{
 foreach($pkg in Get-AppxPackage -PackageTypeFilter Main){
  if($pkg.IsFramework -or $pkg.IsResourcePackage -or $pkg.NonRemovable){continue}
  $publisher=([string]$pkg.Publisher -split ',')[0] -replace '^CN=',''
  @{name=$pkg.Name;version=[string]$pkg.Version;publisher=$publisher;localId=$pkg.PackageFamilyName;source='Store'}|ConvertTo-Json -Compress
 }
}catch{ '{"warning":"Store inventory unavailable"}' }
