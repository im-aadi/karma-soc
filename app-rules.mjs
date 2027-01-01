import { createHash } from "node:crypto";
import { win32 } from "node:path";

export function pathId(path) {
  if (
    typeof path !== "string" ||
    path.length > 1024 ||
    !/^[A-Za-z]:\\[^:*?"<>|%\x00-\x1f]+\.exe$/i.test(path) ||
    win32.normalize(path) !== path
  )
    return null;
  return createHash("sha256").update(path.toLowerCase()).digest("hex");
}
export function appIdentity(path) {
  const id = pathId(path);
  if (!id)
    return {
      path: null,
      id: null,
      restriction: "Windows did not expose the executable path.",
    };
  const base = win32.basename(path).toLowerCase();
  const protectedProcess =
    id === pathId(process.execPath) ||
    [
      "svchost.exe",
      "lsass.exe",
      "services.exe",
      "system.exe",
      "msmpeng.exe",
      "nissrv.exe",
      "securityhealthservice.exe",
      "mssense.exe",
      "karmasoc.exe",
      "karmatray.exe",
    ].includes(base);
  return {
    id,
    path,
    restriction: protectedProcess
      ? "Shared system, protection or collector process."
      : null,
  };
}
const init = String.raw`
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Import-Module "$env:SystemRoot\System32\WindowsPowerShell\v1.0\Modules\NetSecurity\NetSecurity.psd1"
$group='KARMA SOC application internet controls'
function Get-KarmaAppRules{
 Get-NetFirewallRule -PolicyStore PersistentStore -Name 'KarmaSOC-App-*' | Where-Object {
 $_.Group -eq $group -and $_.Action -eq 'Block' -and $_.Description -match '^[a-f0-9]{64}$' -and $_.Name -eq ('KarmaSOC-App-'+$_.Direction+'-'+$_.Description)
 }
}
`;
export const inventory =
  init +
  `
Get-KarmaAppRules | ForEach-Object {
 $program=($_ | Get-NetFirewallApplicationFilter).Program
 $remote=($_ | Get-NetFirewallAddressFilter).RemoteAddress
 @{id=$_.Description;path=$program;direction=$_.Direction.ToString();enabled=($_.Enabled -eq 'True' -and $remote -contains 'Internet' -and $_.Profile -eq 'Any')}|ConvertTo-Json -Compress
}
`;
export function parseRules(stdout) {
  const groups = new Map();
  for (const line of stdout.trim().split(/\r?\n/).filter(Boolean)) {
    const r = JSON.parse(line);
    if (!r.id || r.id !== pathId(r.path)) continue;
    if (!groups.has(r.id))
      groups.set(r.id, {
        id: r.id,
        path: r.path,
        name: win32.basename(r.path).replace(/\.exe$/i, ""),
        dirs: new Set(),
      });
    if (r.enabled) groups.get(r.id).dirs.add(r.direction);
  }
  return Array.from(groups.values(), ({ dirs, ...r }) => ({
    ...r,
    full: dirs.has("Outbound") && dirs.has("Inbound"),
  }));
}
export function selectApp(action, id, live, rules) {
  if (typeof id !== "string" || !/^[a-f0-9]{64}$/.test(id)) return null;
  const found = rules.find((r) => r.id === id && pathId(r.path) === id);
  if (action === "restoreApp") return found || null;
  if (action !== "blockApp" || found) return null;
  return (
    live.find(
      (a) =>
        a.id === id &&
        pathId(a.path) === id &&
        !appIdentity(a.path).restriction,
    ) || null
  );
}
export function appScript(action, path) {
  const id = pathId(path);
  if (!id || !["blockApp", "restoreApp"].includes(action))
    throw Error("Invalid program");
  const encoded = Buffer.from(path, "utf16le").toString("base64");
  return (
    init +
    "\n$id='" +
    id +
    "'\n$path=[Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('" +
    encoded +
    "'))\n" +
    (action === "blockApp"
      ? `
 if(!(Test-Path -LiteralPath $path -PathType Leaf)){exit 3}
 $created=@()
 try{
  foreach($direction in 'Outbound','Inbound'){
   $name='KarmaSOC-App-'+$direction+'-'+$id
   $created+=New-NetFirewallRule -PolicyStore PersistentStore -Name $name -Group $group -DisplayName ('KARMA SOC / Internet / '+[IO.Path]::GetFileName($path)+' / '+$direction) -Description $id -Action Block -Direction $direction -Program $path -Enabled True -Profile Any -RemoteAddress Internet
  }
 }catch{
  $created | Remove-NetFirewallRule
  exit 2
 }
 `
      : `
 Get-KarmaAppRules | Where-Object { $_.Description -eq $id -and ($_ | Get-NetFirewallApplicationFilter).Program -eq $path } | Remove-NetFirewallRule
 `) +
    "\nexit 0"
  );
}
export async function applicationRequest(
  input,
  network,
  record,
  shell,
  elevate,
  reply,
) {
  const read = async () => parseRules((await shell(inventory)).stdout);
  try {
    const rules = await read();
    const { id } = input;
    const installed = input.action === "blockInstalled";
    const action = installed ? "blockApp" : input.action;
    if (action === "listApps") return reply(200, { rules });
    let choices;
    if (installed) {
      const { selectedProgram } = await import("./program-picker.mjs");
      const selection = selectedProgram(id);
      choices = selection ? [selection] : [];
    } else choices = network?.()?.apps || [];
    const target = selectApp(action, id, choices, rules);
    if (!target)
      return reply(409, {
        rules,
        error: "This app or its rules changed. Refresh and try again.",
      });
    let failed = false;
    try {
      await elevate(appScript(action, target.path));
    } catch {
      failed = true;
    }
    const current = await read();
    const found = current.find((r) => r.id === id);
    const block = action === "blockApp";
    if (failed || (block ? !found?.full : !!found))
      return reply(409, {
        rules: current,
        error:
          "Windows cancelled the change or the rules could not be verified.",
      });
    record(
      block ? "App internet blocked" : "App internet block removed",
      "Karma Firewall",
      "Info",
      target.path,
    );
    return reply(200, { rules: current });
  } catch {
    return reply(500, {
      error: "Could not verify app rules in Windows Firewall.",
    });
  }
}
