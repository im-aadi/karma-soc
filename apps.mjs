import { appIdentity } from "./app-rules.mjs";
import { installed, sensor } from "./background.mjs";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import { networkInterfaces } from "node:os";
export function appMeter() {
  let latest = [],
    seen = 0;
  if (!installed)
    createServer((socket) => {
      socket.on("error", () => {});
      let batch = [];
      const reader = createInterface({ input: socket });
      reader.on("error", () => {});
      reader.on("line", (line) => {
        const [pid, ip, proto, up, down] = line.split(" ");
        if (pid === "END") {
          latest = batch.map((r) => ({
            ...r,
            up: Math.round((r.up * 1000) / +ip),
            down: Math.round((r.down * 1000) / +ip),
          }));
          seen = Date.now();
          batch = [];
        } else if (batch.length < 10000 && Number.isFinite(+down))
          batch.push({ pid, ip, proto, up: +up, down: +down });
      });
    }).listen("\\\\.\\pipe\\KarmaAppMeter-" + process.pid);
  return (raw) => {
    if (installed) {
      const snap = sensor();
      latest = snap?.rates || [];
      seen = snap?.sample || 0;
    }
    const active = Date.now() - seen < 6500;
    const local = new Set(
      Object.values(networkInterfaces())
        .flat()
        .map((a) => a.address),
    );
    const groups = new Map();
    for (const row of [...(raw.sockets || []), ...(active ? latest : [])]) {
      if (local.has(row.ip) && !row.down && !row.up) continue;
      const name = raw.names?.[row.pid] || "PID " + row.pid;
      const identity = appIdentity(raw.paths?.[row.pid]);
      const key = identity.id || "pid-" + row.pid;
      if (!groups.has(key))
        groups.set(key, {
          ...identity,
          key,
          name,
          pids: new Set(),
          ips: new Set(),
          up: 0,
          down: 0,
        });
      const g = groups.get(key);
      g.pids.add(row.pid);
      g.ips.add(
        row.proto + " " + (local.has(row.ip) ? "Peer unavailable" : row.ip),
      );
      g.up += row.up || 0;
      g.down += row.down || 0;
    }
    return {
      active,
      apps: Array.from(groups.values(), (g) => ({
        ...g,
        ips: [...g.ips].sort(),
        pids: [...g.pids],
      })).sort(
        (a, b) => b.up + b.down - a.up - a.down || a.name.localeCompare(b.name),
      ),
    };
  };
}
