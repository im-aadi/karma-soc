$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$start=[DateTimeOffset]::FromUnixTimeMilliseconds([long]$env:KARMA_FROM).LocalDateTime
$logs=@{System='System'; Application='Application'; Defender='Microsoft-Windows-Windows Defender/Operational'; Security='Security'}
foreach($name in $logs.Keys){
 $query=@{LogName=$logs[$name]; StartTime=$start}
 if($name -eq 'Security'){$query.Id=4625,1102}
 try{
  if($name -eq "Security"){Get-WinEvent -LogName Security -MaxEvents 1 -ErrorAction Stop | Out-Null}
  Get-WinEvent -FilterHashtable $query -MaxEvents 250 | ForEach-Object {
   @{source=$name;provider=$_.ProviderName;time=([DateTimeOffset]$_.TimeCreated).ToUnixTimeMilliseconds();id=$_.Id;level=$_.Level;record=$_.RecordId} | ConvertTo-Json -Compress
  }
  @{channel=$name;ok=$true} | ConvertTo-Json -Compress
 }catch{
  @{channel=$name;ok=($_.FullyQualifiedErrorId -like 'NoMatchingEventsFound*')} | ConvertTo-Json -Compress
 }
}

foreach($svc in 'WinDefend','MpsSvc','EventLog','Schedule','BFE','wuauserv'){
 try{$state=(Get-Service -Name $svc -ErrorAction Stop).Status.ToString()}catch{$state='Unknown'}
 @{service=$svc;state=$state}|ConvertTo-Json -Compress
}
