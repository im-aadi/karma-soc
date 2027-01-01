$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$owner=Get-Process -Id ([int]$env:KARMA_OWNER)
while(!$owner.HasExited){
 $adapters=@{}
 foreach($nic in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()){
  if($nic.OperationalStatus -ne 'Up' -or $nic.NetworkInterfaceType -eq 'Loopback'){continue}
  $stat=$nic.GetIPStatistics()
  $adapters[$nic.Id]=@($stat.BytesReceived,$stat.BytesSent)
 }
 $tcp=@([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpConnections() | Where-Object {
   $_.State -eq 'Established' -and ![Net.IPAddress]::IsLoopback($_.RemoteEndPoint.Address)
 })
 $names=@{}; $paths=@{}
 foreach($proc in [Diagnostics.Process]::GetProcesses()){
  try{$names[[string]$proc.Id]=$proc.ProcessName;$paths[[string]$proc.Id]=$proc.MainModule.FileName}catch{}finally{$proc.Dispose()}
 }
 $sockets=@(netstat.exe -ano -p TCP; netstat.exe -ano -p TCPv6)
 $rows=@(foreach($line in $sockets){
  if($line -match '^\s*TCP\s+\S+\s+(.+):(\d+)\s+ESTABLISHED\s+(\d+)\s*$'){
   $ip=$Matches[1].Trim('[',']')
   if(![Net.IPAddress]::IsLoopback([Net.IPAddress]::Parse($ip))){
    @{ip=$ip;port=[int]$Matches[2];pid=$Matches[3];proto='TCP'}
   }
  }
 })
 @{names=$names;paths=$paths;sockets=$rows;adapters=$adapters;connections=$tcp.Count;peers=@($tcp | ForEach-Object {$_.RemoteEndPoint.Address.ToString()} | Sort-Object -Unique).Count} | ConvertTo-Json -Compress -Depth 4
 Start-Sleep -Seconds 2
}


