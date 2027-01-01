import { isIP } from "node:net";
import { readdirSync } from "node:fs";

export function canonical(ip) {
  if (typeof ip !== "string" || !/^[a-f0-9:.]+$/i.test(ip) || !isIP(ip))
    throw Error("Invalid IP");
  return isIP(ip) === 6
    ? new URL("http://[" + ip + "]/").hostname.slice(1, -1)
    : ip;
}
export function marker(ip) {
  return "trusted-" + canonical(ip).replaceAll(":", "_") + ".ip";
}
export function trustedAddresses(directory) {
  return readdirSync(directory)
    .filter((f) => /^trusted-[a-f0-9_.]+\.ip$/.test(f))
    .map((f) => f.slice(8, -3).replaceAll("_", ":"))
    .filter((ip) => isIP(ip));
}

// Serialize changes with automatic rule creation across Windows sessions.
// The lock file is in the protected installation directory and closes on exit.
const lock = String.raw`
$root='C:\Program Files\Karma SOC'
$lock=$null
for($i=0;$i -lt 120 -and !$lock;$i++){
 try{$lock=[IO.File]::Open((Join-Path $root 'trust.lock'),'OpenOrCreate','ReadWrite','None')}
 catch [IO.IOException]{Start-Sleep -Milliseconds 100}
}
if(!$lock){throw 'Trust lock busy'}
`;
export function guardedBlock(ip, code) {
  return (
    "$ErrorActionPreference='Stop'\n" +
    lock +
    "\nif(Test-Path -LiteralPath (Join-Path $root '" +
    marker(ip) +
    "')){exit 0}\n" +
    code
  );
}
export function trustCommand(ip, add, init) {
  const name = marker(ip);
  return (
    init +
    lock +
    "\n$file=Join-Path $root '" +
    name +
    "'\n$target=[Net.IPAddress]::Parse('" +
    canonical(ip) +
    "')\n" +
    (add
      ? `
 $already=Test-Path -LiteralPath $file
 try{
  if(!$already){[IO.File]::WriteAllText($file,$target.ToString())}
  Get-KarmaRules | Where-Object { $target.Equals([Net.IPAddress]::Parse($_.Description)) } | Remove-NetFirewallRule
 }catch{
  if(!$already){[IO.File]::Delete($file)}
  throw
 }
 `
      : "[IO.File]::Delete($file)") +
    "\nexit 0"
  );
}

export function trustStore(db, directory) {
  if (directory) return { all: () => trustedAddresses(directory) };
  db.exec("CREATE TABLE IF NOT EXISTS trusted_ips(ip TEXT PRIMARY KEY)");
  return {
    all: () =>
      db
        .prepare("SELECT ip FROM trusted_ips ORDER BY ip")
        .all()
        .map((r) => r.ip),
    set(ip, add) {
      db.prepare(
        add
          ? "INSERT OR IGNORE INTO trusted_ips VALUES(?)"
          : "DELETE FROM trusted_ips WHERE ip=?",
      ).run(canonical(ip));
    },
  };
}
