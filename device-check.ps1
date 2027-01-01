$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$checks=@()
function Result($name,$value,$detail){
 $status=if($null -eq $value){'Unknown'}elseif($value){'Pass'}else{'Review'}
 @{name=$name;status=$status;detail=if($status -eq 'Unknown'){'Windows did not provide a result. Check permissions or service availability.'}else{$detail}}
}
$mp=try{Get-MpComputerStatus}catch{$null}
$checks+=Result 'Defender real-time protection' $mp.RealTimeProtectionEnabled $(if($mp.RealTimeProtectionEnabled){'Enabled'}else{'Check your active antivirus in Windows Security.'})
$checks+=Result 'Defender security intelligence' $(if($mp){!$mp.DefenderSignaturesOutOfDate}) $(if($mp){"Last updated $($mp.AntivirusSignatureLastUpdated). Check Windows Security for updates."})
$checks+=Result 'Defender tamper protection' $mp.IsTamperProtected $(if($mp.IsTamperProtected){'Enabled'}else{'Review tamper protection in Windows Security.'})
$profiles=try{Get-NetFirewallProfile -PolicyStore ActiveStore}catch{$null}
foreach($profile in 'Domain','Private','Public'){
 $p=$profiles|Where-Object Name -eq $profile
 $on=if($p -and $p.Enabled.ToString() -in 'True','False'){$p.Enabled.ToString() -eq 'True'}else{$null}
 $checks+=Result "$profile firewall" $on $(if($on){'Enabled'}else{'Review this profile in Firewall & network protection.'})
}
$secure=try{(Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\SecureBoot\State').UEFISecureBootEnabled}catch{$null}
$checks+=Result 'Secure Boot' $(if($null -ne $secure){$secure -eq 1}) $(if($secure){'Enabled'}else{'Windows reports Secure Boot off. Review System Information.'})
$pending=try{(New-Object -ComObject Microsoft.Update.SystemInfo).RebootRequired}catch{$null}
$checks+=Result 'Update restart' $(if($null -ne $pending){!$pending}) $(if($pending){'Windows Update reports a restart is required.'}else{'No restart requested by Windows Update.'})
try{
 $searcher=(New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher()
 $searcher.Online=$false
 $result=$searcher.Search("IsInstalled=0 and Type='Software'")
 if($result.ResultCode -ne 2){throw 'Incomplete'}
 $missing=@(foreach($u in $result.Updates){
  if(@($u.Categories|Where-Object {$_.CategoryID -in '0fa1201d-4330-4fa8-8ae9-b877473b6441','e6cf1350-c01b-414d-a61f-263d14d133b4'}).Count){$u.Title}
 })
 $checks+=Result 'Security and critical updates' ($missing.Count -eq 0) $(if($missing.Count){"$($missing.Count) pending in Windows Update. "+(($missing|Select-Object -First 8) -join ' / ')}else{'None pending in the local Windows Update cache.'})
}catch{$checks+=Result 'Security and critical updates' $null ''}
$checks | ConvertTo-Json -Compress
