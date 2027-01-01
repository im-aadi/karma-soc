import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isIP } from "node:net";
import ipaddr from "./ipaddr.cjs";

const run = promisify(execFile);
const ps =
  process.env.SystemRoot +
  "\\System32\\WindowsPowerShell\\v1.0\\powershell.exe";
export const init = String.raw`
$ErrorActionPreference='Stop'
Import-Module "$env:SystemRoot\System32\WindowsPowerShell\v1.0\Modules\NetSecurity\NetSecurity.psd1"
$group='KARMA SOC IP controls'
function Get-KarmaRules {
 Get-NetFirewallRule -PolicyStore PersistentStore -Name 'KarmaSOC-Peer-*' | Where-Object {
 $_.Group -eq $group -and $_.Action -eq 'Block' -and $_.Name -eq ('KarmaSOC-Peer-'+$_.Direction+'-'+$_.Description) -and $_.Name -match '^KarmaSOC-Peer-(Inbound|Outbound)-[0-9a-fA-F:.]+$'
 }
}
`;
function shell(code) {
  return run(
    ps,
    [
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      Buffer.from(code, "utf16le").toString("base64"),
    ],
    { windowsHide: true, cwd: process.env.SystemRoot },
  );
}
export function valid(ip) {
  return (
    typeof ip === "string" &&
    /^[0-9a-f:.]+$/i.test(ip) &&
    !!isIP(ip) &&
    ipaddr.parse(ip).range() === "unicast"
  );
}
export async function list() {
  const { stdout } = await shell(
    init +
      `
 Get-KarmaRules | ForEach-Object { Write-Output ($_.Description+' '+$_.Direction+' '+$_.Enabled) }
 `,
  );
  const rules = new Map();
  for (const line of stdout.trim().split(/\r?\n/)) {
    const [ip, direction, enabled] = line.split(" ");
    if (!valid(ip)) continue;
    if (!rules.has(ip)) rules.set(ip, []);
    if (enabled === "True") rules.get(ip).push(direction);
  }
  return Array.from(rules, ([ip, dirs]) => ({
    ip,
    full: dirs.includes("Inbound") && dirs.includes("Outbound"),
  }));
}
export function permitted(action, ip, peers, rules) {
  if (!valid(ip)) return false;
  if (action === "block")
    return peers.some((p) => p.ip === ip) && !rules.some((r) => r.ip === ip);
  return action === "unblock" && rules.some((r) => r.ip === ip);
}
export function script(action, ip) {
  if (
    !isIP(ip) ||
    !/^[0-9a-f:.]+$/i.test(ip) ||
    !["block", "unblock"].includes(action)
  )
    throw Error("Invalid rule");
  return (
    init +
    "\n$ip='" +
    ip +
    "'\n" +
    (action === "block"
      ? `
 $created=@()
 try {
 foreach($dir in 'Outbound','Inbound'){
 $name='KarmaSOC-Peer-'+$dir+'-'+$ip
 $created+=New-NetFirewallRule -PolicyStore PersistentStore -Name $name -DisplayName ('KARMA SOC / '+$dir+' / '+$ip) -Description $ip -Group $group -RemoteAddress $ip -Direction $dir -Action Block -Enabled True -Profile Any
 }
 }catch{
 $created | Remove-NetFirewallRule
 exit 2
 }
 `
      : `
 Get-KarmaRules | Where-Object Description -eq $ip | Remove-NetFirewallRule
 `) +
    "\nexit 0"
  );
}
