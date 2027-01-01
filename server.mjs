import { inventoryAPI } from "./inventory.mjs";
import { healthAPI } from "./system-health.mjs";
import { trayStatus, sensor } from "./background.mjs";
import { startup } from "./startup.mjs";
import { trustStore } from "./trusted.mjs";
import { createHistory } from "./history.mjs";
import { installed, service, startTray } from "./background.mjs";
import { guard } from "./guard.mjs";
import { firewall } from "./firewall.mjs";
import { monitor } from "./network.mjs";
let network;

import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync, watch } from "node:fs";
import { cpus, totalmem, freemem, hostname } from "node:os";
import { execFile } from "node:child_process";
import { WebSocketServer } from "ws";

import { join } from "node:path";
const dataHome = process.env.KARMA_DESKTOP_DATA || ".";
const db = new DatabaseSync(join(dataHome, "events.sqlite"));
db.exec(
  "CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,time INTEGER,title TEXT,source TEXT,level TEXT,detail TEXT,done INTEGER DEFAULT 0)",
);
const history = createHistory(
  db,
  installed ? "C:/Program Files/Karma SOC/automatic-blocks.jsonl" : null,
);
const trust = trustStore(db, installed ? "C:/Program Files/Karma SOC" : null);
const protection = installed ? service(db, record) : guard(record, trust);
const port = Number(process.env.KARMA_PORT || 4173);
const host = "127.0.0.1:" + port;
if (
  !db
    .prepare("pragma table_info(events)")
    .all()
    .some((c) => c.name === "uid")
)
  db.exec("ALTER TABLE events ADD COLUMN uid TEXT");
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS event_uid ON events(uid)");
const trim = () =>
  db.exec(
    "DELETE FROM events WHERE id NOT IN (SELECT id FROM events ORDER BY time DESC,id DESC LIMIT 1000)",
  );
let channels = {},
  lastPoll = 0;
function snapshot() {
  const times = cpus().map((c) => c.times);
  return [
    times.reduce((n, t) => n + t.idle, 0),
    times.reduce((n, t) => n + Object.values(t).reduce((a, b) => a + b, 0), 0),
  ];
}
let previous = snapshot();
function pulse() {
  const [idle, total] = snapshot();
  const cpu = Math.round(
    100 * (1 - (idle - previous[0]) / Math.max(1, total - previous[1])),
  );
  previous = [idle, total];
  const net = network?.();
  protection.check(net?.world);
  const message = JSON.stringify({
    cpu,
    network: net,
    guard: protection.status(),
    ram: Math.round(100 * (1 - freemem() / totalmem())),
    time: Date.now(),
  });
  sockets.clients.forEach((c) => c.send(message));
}
setInterval(pulse, 2000);
let services = {},
  watching = false;
const health = healthAPI(db, dataHome, host, () => {
  const s = sensor(),
    net = network?.(),
    g = protection.status();
  return {
    services,
    channels,
    lastPoll,
    watching,
    tray: trayStatus(),
    uptime: Math.floor(process.uptime()),
    boot: installed,
    heartbeat: s?.time,
    sample: s?.sample,
    guard: g.state,
    unavailable: g.unavailable,
    health: g.health,
    feed: g.updated,
    geo: net?.world?.geo,
    networkTime: net?.time,
    meter: net?.active,
    model: !!net?.model,
    mapFeed: net?.world?.updated,
  };
});
const inventory = inventoryAPI(db, host);
const server = createServer((req, res) => {
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
  if (req.url === "/app-inventory") return inventory(req, res);
  if (req.url === "/system-health") return health(req, res);
  if (req.url === "/startup-settings" || req.url === "/startup.wav")
    return startup(req, res, host);
  if (
    req.url === "/protection-history" &&
    req.method === "GET" &&
    req.headers.host === host &&
    req.headers["x-karma-dashboard"] === "1"
  ) {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    try {
      return res.end(JSON.stringify(history.all()));
    } catch {
      return res.writeHead(503).end('{"error":"History unavailable"}');
    }
  }
  if (req.url === "/firewall")
    return firewall(req, res, host, network, record, protection, trust).catch(
      () => res.destroy(),
    );
  const path = req.url === "/" ? "/index.html" : req.url;
  if (
    req.headers.host !== host ||
    !/^\/(index\.html|assets\/[\w.-]+\.(js|css))$/.test(path)
  )
    return res.writeHead(404).end();
  try {
    const file = readFileSync("dist" + path);
    res
      .writeHead(200, {
        "Content-Type": path.endsWith("js")
          ? "text/javascript"
          : path.endsWith("css")
            ? "text/css"
            : "text/html",
      })
      .end(file);
  } catch {
    res.writeHead(404).end();
  }
});
const sockets = new WebSocketServer({
  server,
  maxPayload: 512,
  verifyClient: ({ origin, req }) =>
    origin === "http://" + host && req.headers.host === host,
});
let status = "Checking Windows logs";
function send(client) {
  client.send(
    JSON.stringify({
      channels,
      lastPoll,
      status,
      device: hostname(),
      events: db
        .prepare("SELECT * FROM events ORDER BY time DESC,id DESC LIMIT 1000")
        .all(),
    }),
  );
}
function refresh() {
  sockets.clients.forEach(send);
}
sockets.on("connection", (client) => {
  send(client);
  client.on("error", () => {});
  client.on("message", (data) => {
    if (/^\d+$/.test(String(data))) {
      db.prepare("UPDATE events SET done=1 WHERE id=?").run(Number(data));
      refresh();
    }
  });
});
function record(title, source, level, detail, time = Date.now(), apps) {
  history.capture(title, source, detail, time, apps);
  db.prepare(
    "INSERT INTO events(time,title,source,level,detail) VALUES(?,?,?,?,?)",
  ).run(time, title, source, level, detail);
  trim();
  refresh();
}
mkdirSync(join(dataHome, "watch"), { recursive: true });
const watcher = watch(join(dataHome, "watch"), (kind, name) =>
  record(
    kind === "change" ? "File modified" : "File created, renamed or removed",
    "File monitor",
    "Medium",
    "watch/" + name,
  ),
);
watching = true;
watcher.on("error", () => {
  watching = false;
});
watcher.on("close", () => {
  watching = false;
});
server.listen(port, "127.0.0.1", () => {
  console.log("http://" + host);
  record("Collector started", "Karma Agent", "Info", hostname());
  if (installed || process.env.KARMA_DESKTOP_DATA) startTray(db);
  network = monitor(db, record);
  poll();
});
const script = readFileSync(new URL("./collect.ps1", import.meta.url), "utf8");
let since = Date.now() - 86400000;
const insert = db.prepare(
  "INSERT OR IGNORE INTO events(time,title,source,level,detail,uid) VALUES(?,?,?,?,?,?)",
);
function ingest(e) {
  const uid = [e.source, e.record, e.time].join("/");
  let title = e.provider + " · " + e.id;
  let level = { 1: "Critical", 2: "High", 3: "Medium" }[e.level] || "Info";
  let detail =
    e.provider +
    " · Event ID " +
    e.id +
    " · Record " +
    e.record +
    " · " +
    (["Log always", "Critical", "Error", "Warning", "Information", "Verbose"][
      e.level
    ] || "Information");
  if (e.source === "Security") {
    if (e.id === 1102) {
      title = "Audit log cleared";
      level = "Critical";
    } else {
      const count =
        db
          .prepare(
            "SELECT count(*) AS n FROM events WHERE source='Security' AND detail LIKE '%Event ID 4625 %' AND time BETWEEN ? AND ? AND uid<>?",
          )
          .get(e.time - 60000, e.time, uid).n + 1;
      title = count >= 5 ? "Repeated failed logins" : "Failed login";
      level = count >= 5 ? "High" : "Medium";
      detail += " · " + count + " failures on this host in 60 seconds";
    }
  }
  if (e.source === "Defender" && e.id === 1116) {
    title = "Defender threat detected";
    level = "High";
  }
  insert.run(e.time, title, e.source, level, detail, uid);
}
function poll() {
  const started = Date.now();
  execFile(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      env: { ...process.env, KARMA_FROM: String(since) },
      timeout: 25000,
      windowsHide: true,
      maxBuffer: 4000000,
    },
    (err, out) => {
      try {
        if (err) throw err;
        const lines = out
          .trim()
          .split(/\r?\n/)
          .map((line) => JSON.parse(line));
        services = Object.fromEntries(
          lines.filter((e) => e.service).map((e) => [e.service, e.state]),
        );
        channels = Object.fromEntries(
          lines.filter((e) => e.channel).map((e) => [e.channel, e.ok]),
        );
        const rows = lines
          .filter((e) => e.source)
          .sort((a, b) => a.time - b.time);
        if (rows.length) {
          db.exec("BEGIN");
          try {
            rows.forEach(ingest);
            trim();
            db.exec("COMMIT");
          } catch (error) {
            db.exec("ROLLBACK");
            throw error;
          }
        }
        lastPoll = Date.now();
        since = started - 5000;
        status = "Windows logs";
      } catch (error) {
        services = {};
        channels = {};
        status = "Windows poll failed";
        console.error(error.message);
      }
      refresh();
      setTimeout(poll, 8000);
    },
  );
}
