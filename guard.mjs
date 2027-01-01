import { canonical } from "./trusted.mjs";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { elevate, valid, init } from "./firewall.mjs";

export function candidates(world, excluded, now = Date.now()) {
  if (!world?.updated || now - world.updated > 600000) return [];
  return [
    ...new Set(
      world.peers
        .filter((p) => p.listed && valid(p.ip) && !excluded.has(p.ip))
        .map((p) => p.ip),
    ),
  ];
}

// One session. No path, script, or firewall operation is accepted from the pipe.
export function worker(name) {
  if (!/^KarmaGuard-[a-f0-9-]+$/.test(name)) throw Error("Invalid pipe");
  return (
    init +
    `
 $pipe=[IO.Pipes.NamedPipeClientStream]::new('.','${name}',[IO.Pipes.PipeDirection]::InOut,[IO.Pipes.PipeOptions]::None,[Security.Principal.TokenImpersonationLevel]::Anonymous)
 $pipe.Connect(5000)
 $read=[IO.StreamReader]::new($pipe)
 $write=[IO.StreamWriter]::new($pipe)
 $write.AutoFlush=$true
 $write.WriteLine('ready')
 while($null -ne ($ip=$read.ReadLine())){
 if($ip -notmatch '^[0-9A-Fa-f:.]{2,45}$' -or ![Net.IPAddress]::TryParse($ip,[ref]$null)){break}
 $created=@()
 try{
 $existing=@(Get-KarmaRules | Where-Object Description -eq $ip)
 if($existing.Count -gt 0){
 if(@($existing|Where-Object Enabled -eq True).Count -ne 2){throw 'incomplete'}
 $write.WriteLine('exists')
 continue
 }
 foreach($dir in 'Outbound','Inbound'){
 $rule='KarmaSOC-Peer-'+$dir+'-'+$ip
 $created+=New-NetFirewallRule -PolicyStore PersistentStore -Name $rule -DisplayName ('KARMA SOC / '+$dir+' / '+$ip) -Description $ip -Group $group -RemoteAddress $ip -Direction $dir -Action Block -Enabled True -Profile Any
 }
 if(@(Get-KarmaRules | Where-Object { $_.Description -eq $ip -and $_.Enabled -eq 'True' }).Count -ne 2){throw 'verify'}
 $write.WriteLine('blocked')
 }catch{
 $created | Remove-NetFirewallRule -ErrorAction SilentlyContinue
 $write.WriteLine('failed')
 }
 }
 $pipe.Dispose()
 `
  );
}
export function guard(record, trust) {
  let state = "off",
    server,
    socket,
    timer,
    pending,
    revision = 0;
  const excluded = new Set();
  let apps = [];
  function stop(error = false) {
    clearTimeout(timer);
    const active = state !== "off";
    state = "off";
    socket?.destroy();
    server?.close();
    socket = server = pending = null;
    if (active)
      record(
        error ? "Auto-block stopped unexpectedly" : "Auto-block disabled",
        "Karma Firewall",
        error ? "High" : "Info",
        "Existing rules remain in place.",
      );
  }
  function enable() {
    if (state !== "off") return;
    state = "starting";
    excluded.clear();
    const name = "KarmaGuard-" + randomUUID();
    const listener = createServer((client) => {
      if (socket || server !== listener) {
        client.destroy();
        return;
      }
      socket = client;
      const fail = () => {
        if (socket === client) stop(true);
      };
      client.on("error", fail).on("close", fail);
      const lines = createInterface({ input: client });
      lines.on("error", fail);
      lines.on("line", (line) => {
        if (socket !== client) return;
        clearTimeout(timer);
        if (state === "starting" && line === "ready") {
          state = "on";
          record(
            "Auto-block enabled",
            "Karma Firewall",
            "Info",
            "Live Feodo Tracker matches only.",
          );
          return;
        }
        if (!pending || !["blocked", "failed", "exists"].includes(line)) {
          fail();
          return;
        }
        const ip = pending;
        pending = null;
        revision++;
        if (line !== "exists")
          record(
            line === "blocked"
              ? "IP automatically blocked"
              : "Automatic block failed",
            "Karma Firewall",
            line === "blocked" ? "High" : "Critical",
            ip + " / Feodo Tracker match",
            Date.now(),
            apps,
          );
      });
    });
    server = listener;
    const fail = () => {
      if (server === listener) stop(true);
    };
    timer = setTimeout(fail, 90000);
    listener.on("error", fail);
    listener.listen("\\\\.\\pipe\\" + name, () => {
      elevate(worker(name)).then(fail, fail);
    });
  }
  return {
    enable,
    stop,
    except(ip) {
      excluded.add(ip);
    },
    reconsider(ip) {
      for (const x of excluded)
        if (canonical(x) === canonical(ip)) excluded.delete(x);
    },
    status: () => ({ state, revision, pending }),
    check(world) {
      if (state !== "on" || pending || this.editing) return;
      const allowed = new Set(trust?.all() || []);
      const ip = candidates(world, excluded).find(
        (ip) => !allowed.has(canonical(ip)),
      );
      if (!ip) return;
      apps = world.peers
        .filter((p) => p.ip === ip)
        .map((p) => ({ name: p.app, pid: null, protocols: [] }));
      pending = ip;
      excluded.add(ip);
      timer = setTimeout(() => stop(true), 30000);
      socket.write(ip + "\n");
    },
  };
}
