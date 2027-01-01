$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$searcher=(New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher()
$searcher.Online=$false
$result=$searcher.Search("IsInstalled=0 and Type='Software'")
if($result.ResultCode -ne 2){throw 'Incomplete update metadata'}
$rows=@(foreach($update in $result.Updates){
 $ids=@($update.CveIDs | Where-Object {$_ -match '^CVE-\d{4}-\d{4,}$'})
 if(!$ids.Count){continue}
 $products=@($update.Categories | Where-Object {$_.Type -eq 'Product'} | ForEach-Object {$_.Name})
 @{products=$products;title=[string]$update.Title;severity=[string]$update.MsrcSeverity;cves=$ids}
})
ConvertTo-Json -InputObject $rows -Compress -Depth 4
