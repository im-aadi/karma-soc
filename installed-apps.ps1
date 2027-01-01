$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
function Write-KarmaCandidate([string]$name,[string]$path){
 if(!$path){return}
 $path=[Environment]::ExpandEnvironmentVariables($path.Trim('"'))
 if($path -match '^[a-z]:\\.*\.exe$'){
  @{name=$name;path=$path} | ConvertTo-Json -Compress
 }
}
$packaged=@{}
$folder=(New-Object -ComObject Shell.Application).Namespace('shell:AppsFolder')
foreach($item in $folder.Items()){
 try{
  $target=$item.ExtendedProperty('System.Link.TargetParsingPath')
  if($item.Path -match '^[^\\]+![^\\]+$'){$packaged[$item.Path]=$item.Name}
  if($target){Write-KarmaCandidate $item.Name $target}
  else{Write-KarmaCandidate $item.Name $item.Path}
 }catch{}
}
foreach($root in 'HKCU:\Software','HKLM:\Software','HKLM:\Software\WOW6432Node'){
 foreach($key in Get-ChildItem -LiteralPath "$root\Microsoft\Windows\CurrentVersion\App Paths" -ErrorAction SilentlyContinue){
  try{Write-KarmaCandidate ([IO.Path]::GetFileNameWithoutExtension($key.PSChildName)) $key.GetValue('')}catch{}
 }
}
foreach($pkg in Get-AppxPackage -ErrorAction SilentlyContinue){
 if(!$pkg.InstallLocation -or $pkg.IsResourcePackage -or $pkg.IsFramework){continue}
 try{
  $manifest=Get-AppxPackageManifest -Package $pkg.PackageFullName
  foreach($app in $manifest.Package.Applications.Application){
   $key=$pkg.PackageFamilyName+'!'+$app.Id
   if($app.Executable -and $packaged.ContainsKey($key)){
    Write-KarmaCandidate $packaged[$key] ([IO.Path]::Combine($pkg.InstallLocation,$app.Executable))
   }
  }
 }catch{}
}
exit 0
