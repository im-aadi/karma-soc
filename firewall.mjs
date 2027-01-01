import { canonical, guardedBlock, trustCommand } from "./trusted.mjs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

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
 Get-KarmaRules | ForEach-Object { Write-Output ($_.Description+' '+$_.Direction+' '+$_.Enabled+' '+[int]($_.DisplayName -like 'KARMA SOC / Manual / *')) }
 `,
  );
  const rules = new Map();
  for (const line of stdout.trim().split(/\r?\n/)) {
    const [ip, direction, enabled, manual] = line.split(" ");
    if (!valid(ip)) continue;
    if (!rules.has(ip)) rules.set(ip, []);
    if (manual === "1") rules.get(ip).push("Manual");
    if (enabled === "True") rules.get(ip).push(direction);
  }
  return Array.from(rules, ([ip, dirs]) => ({
    ip,
    manual: dirs.includes("Manual"),
    full: dirs.includes("Inbound") && dirs.includes("Outbound"),
  }));
}
export function permitted(action, ip, peers, rules) {
  if (!valid(ip)) return false;
  if (action === "blacklist" || action === "block") {
    if (rules.some((r) => canonical(r.ip) === canonical(ip))) return false;
    return action === "blacklist" || peers.some((p) => p.ip === ip);
  }
  return action === "unblock" && rules.some((r) => r.ip === ip);
}
export function script(action, ip) {
  if (
    !isIP(ip) ||
    !/^[0-9a-f:.]+$/i.test(ip) ||
    !["block", "blacklist", "unblock"].includes(action)
  )
    throw Error("Invalid rule");
  return (
    init +
    "\n$ip='" +
    ip +
    "'\n" +
    (action !== "unblock"
      ? `
 $created=@()
 try {
 foreach($dir in 'Outbound','Inbound'){
 $name='KarmaSOC-Peer-'+$dir+'-'+$ip
 $created+=New-NetFirewallRule -PolicyStore PersistentStore -Name $name -DisplayName ('KARMA SOC / Manual / '+$dir+' / '+$ip) -Description $ip -Group $group -RemoteAddress $ip -Direction $dir -Action Block -Enabled True -Profile Any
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
export async function elevate(code) {
  const encoded = Buffer.from(code, "utf16le").toString("base64");
  await shell(
    "$ErrorActionPreference='Stop';$p=Start-Process -FilePath $PSHOME\\powershell.exe -Verb RunAs -WindowStyle Hidden -ArgumentList '-NoProfile -NonInteractive -EncodedCommand " +
      encoded +
      "' -PassThru -Wait;exit $p.ExitCode",
  );
}
let busy = false;
export async function firewall(req, res, host, network, record, guard, trust) {
  const reply = (code, data) =>
    res
      .writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(JSON.stringify(data));
  if (
    req.headers.host !== host ||
    req.headers.origin !== "http://" + host ||
    req.method !== "POST" ||
    req.headers["content-type"] !== "application/json"
  )
    return reply(403, { error: "Local dashboard required" });
  if (busy) return reply(409, { error: "Another firewall change is pending." });
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 256) return reply(400, { error: "Invalid request" });
  }
  let input;
  try {
    input = JSON.parse(body);
  } catch {
    return reply(400, { error: "Invalid request" });
  }
  const { action, ip: rawIP } = input || {};
  if (["installedApps", "browseApp"].includes(action)) {
    const { discoverApps } = await import("./program-picker.mjs");
    return discoverApps(action, shell, reply);
  }
  if (
    ["listApps", "blockApp", "restoreApp", "blockInstalled"].includes(action)
  ) {
    const { applicationRequest } = await import("./app-rules.mjs");
    if (action === "listApps")
      return applicationRequest(input, network, record, shell, elevate, reply);
    if (busy) return reply(409, { error: "Firewall busy." });
    busy = true;
    try {
      return await applicationRequest(
        input,
        network,
        record,
        shell,
        elevate,
        reply,
      );
    } finally {
      busy = false;
    }
  }
  const ip = action === "blacklist" && valid(rawIP) ? canonical(rawIP) : rawIP;
  if (
    action !== "list" &&
    action !== "enable" &&
    action !== "disable" &&
    !valid(ip)
  )
    return reply(400, { error: "Enter one public IPv4 or IPv6 address." });
  if (busy) return reply(409, { error: "Firewall busy." });
  if (action === "enable" || action === "disable") {
    try {
      if (action === "enable") await guard.enable();
      else await guard.stop();
    } catch {
      return reply(409, {
        error: "Windows did not approve the protection change.",
      });
    }
    return reply(200, guard.status());
  }
  if (guard.status().pending)
    return reply(409, { error: "Automatic block in progress." });
  const change = action !== "list";
  if (change) {
    busy = true;
    guard.editing = true;
  }
  try {
    const rules = await list();
    if (!change) return reply(200, { rules, trusted: trust.all() });
    const key = canonical(ip);
    const isTrusted = () => trust.all().includes(key);
    if (action === "trust" || action === "untrust") {
      const add = action === "trust";
      if (guard.status().pending)
        return reply(409, {
          error: "Automatic block in progress. Retry shortly.",
        });
      if (trust.set) {
        // Standalone installations have no boot worker. Pause the local decision loop during approval.
        const matches = rules.filter((r) => canonical(r.ip) === key);
        if (add)
          for (const rule of matches) await elevate(script("unblock", rule.ip));
        trust.set(key, add);
      } else {
        await elevate(trustCommand(key, add, init));
      }
      const current = await list();
      const trusted = trust.all();
      if (
        trusted.includes(key) !== add ||
        (add && current.some((r) => canonical(r.ip) === key))
      )
        return reply(409, {
          trusted,
          rules: current,
          error: "Trust change incomplete. Refresh and check the rules.",
        });
      if (!add) guard.reconsider?.(key);
      record(
        add ? "Trusted IP added" : "Trusted IP removed",
        "Karma Firewall",
        "Info",
        key,
      );
      return reply(200, { trusted, rules: current });
    }
    const blocking = action === "block" || action === "blacklist";
    if (blocking && isTrusted())
      return reply(409, {
        rules,
        trusted: trust.all(),
        error: "Remove this address from Trusted IPs before blocking it.",
      });

    if (
      !permitted(
        action,
        ip,
        action === "block" ? network?.()?.world?.peers || [] : [],
        rules,
      )
    )
      return reply(409, {
        rules,
        error:
          action === "blacklist"
            ? "A rule already exists for this IP. Check Blocked IPs."
            : "Connection or rule changed. Check the current list.",
      });
    let failed = false;
    try {
      const code = script(action, ip);
      await elevate(blocking && !trust.set ? guardedBlock(ip, code) : code);
    } catch {
      failed = true;
    }
    const current = await list();
    const found = current.find((r) => r.ip === ip);
    if (failed || (blocking ? !found?.full : !!found))
      return reply(409, {
        rules: current,
        error: "Change cancelled or incomplete. Review the firewall list.",
      });
    if (action === "unblock") guard.except(ip);
    record(
      blocking ? "Manual IP block added" : "IP block removed",
      "Karma Firewall",
      "Info",
      ip,
    );
    return reply(200, { rules: current, trusted: trust.all() });
  } catch {
    return reply(500, {
      error:
        "Windows did not confirm the change or rule check. Refresh to check the current state.",
    });
  } finally {
    if (change) {
      busy = false;
      guard.editing = false;
    }
  }
}
