import ipaddr from "ipaddr.js";
import { Reader } from "maxmind";
import { readFileSync, existsSync } from "node:fs";

const services = new Map([
  [23, "Telnet"],
  [445, "SMB"],
  [3389, "Remote Desktop"],
  [5900, "VNC"],
  [6379, "Redis"],
]);
export function assess(ip, ports, feed) {
  if (!ipaddr.isValid(ip) || ipaddr.process(ip).range() !== "unicast")
    return null;
  const flags = [];
  if (feed.has(ip)) flags.push("Feodo Tracker botnet IP match");
  for (const port of ports)
    if (services.has(port))
      flags.push("Public " + services.get(port) + " port " + port);
  return flags;
}
export function mapper(record) {
  const db = existsSync("city.mmdb")
    ? new Reader(readFileSync("city.mmdb"))
    : null;
  let feed = new Set(),
    updated = 0;
  const alerts = new Map();
  async function refresh() {
    try {
      const res = await fetch(
        "https://feodotracker.abuse.ch/downloads/ipblocklist.json",
        { signal: AbortSignal.timeout(12000), redirect: "error" },
      );
      if (!res.ok) return;
      const rows = await res.json();
      if (
        !Array.isArray(rows) ||
        !rows.every(
          (r) =>
            typeof r.ip_address === "string" && ipaddr.isValid(r.ip_address),
        )
      )
        return;
      feed = new Set(rows.map((r) => r.ip_address));
      updated = Date.now();
    } catch {}
  }
  if (!process.env.KARMA_PORT) {
    refresh();
    setInterval(refresh, 300000).unref();
  }
  return (apps, sockets) => {
    const now = Date.now();
    if (now - updated > 1800000) {
      feed.clear();
      updated = 0;
    }
    for (const [k, v] of alerts) if (now - v > 900000) alerts.delete(k);
    const peers = [];
    for (const app of apps) {
      const addresses = new Set(app.ips.map((a) => a.split(" ")[1]));
      for (const ip of addresses) {
        const ports = [
          ...new Set(
            sockets
              .filter((s) => s.ip === ip && app.pids.includes(s.pid) && s.port)
              .map((s) => s.port),
          ),
        ];
        const flags = assess(ip, ports, feed);
        if (!flags) continue;
        const geo = db?.get(ip);
        const loc = geo?.location;
        const coordinates =
          Number.isFinite(loc?.longitude) && Number.isFinite(loc.latitude)
            ? [loc.longitude, loc.latitude]
            : null;
        const place =
          [geo?.city?.names?.en, geo?.country?.names?.en]
            .filter(Boolean)
            .join(", ") || "Unknown location";
        peers.push({
          app: app.name,
          ip,
          ports,
          flags,
          listed: feed.has(ip),
          coordinates,
          place,
        });
        if (flags.length) {
          const key = JSON.stringify([app.name, ip, flags]);
          if (!alerts.has(key)) {
            alerts.set(key, now);
            record(
              "Suspicious connection",
              "Network map",
              feed.has(ip) ? "High" : "Medium",
              app.name +
                " / " +
                ip +
                " / " +
                flags.join(", ") +
                ". Review this connection. The rule alone does not confirm a compromise.",
            );
          }
        }
      }
    }
    return { peers, updated, geo: !!db };
  };
}
