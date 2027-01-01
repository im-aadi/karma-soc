import { mapper } from "./geo.mjs";
import { appMeter } from "./apps.mjs";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";

export function rates(prev, next, seconds) {
  let down = 0,
    up = 0,
    valid = false;
  for (const [key, [rx, tx]] of Object.entries(next)) {
    const old = prev[key];
    if (!old || rx < old[0] || tx < old[1]) continue;
    valid = true;
    down += rx - old[0];
    up += tx - old[1];
  }
  return valid
    ? { down: Math.round(down / seconds), up: Math.round(up / seconds) }
    : null;
}

const labels = ["Download", "Upload", "Established TCP", "Remote peers"];
const features = (s) => [
  Math.log1p(s.down / 8192),
  Math.log1p(s.up / 8192),
  Math.log1p(s.connections / 5),
  Math.log1p(s.peers / 3),
];
// Mean distance to five nearest observations in a rolling, log-scaled feature space.
export function classify(history, sample) {
  const x = features(sample);
  const candidates = history.map((row) =>
    features(row).map((v, i) => Math.max(0, x[i] - v)),
  );
  const nearest = candidates
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
    .slice(0, 5);
  const scores = x.map((_, i) => nearest.reduce((n, d) => n + d[i], 0) / 5);
  const index = scores.indexOf(Math.max(...scores));
  const distance = Math.hypot(...scores);
  return { distance, reason: labels[index], unusual: distance >= 2.4 };
}
export function monitor(db, record) {
  const apps = appMeter();
  const map = mapper(record);
  db.exec(
    "CREATE TABLE IF NOT EXISTS traffic(time INTEGER PRIMARY KEY,down INTEGER,up INTEGER,connections INTEGER,peers INTEGER)",
  );
  const history = db
    .prepare("SELECT * FROM traffic WHERE time>? ORDER BY time DESC LIMIT 900")
    .all(Date.now() - 1800000)
    .reverse();
  const save = db.prepare("INSERT OR REPLACE INTO traffic VALUES(?,?,?,?,?)");
  const prune = db.prepare("DELETE FROM traffic WHERE time<?");
  let previous,
    latest,
    streak = 0,
    lastAlert = 0,
    lastRead = Date.now();
  const script = readFileSync(
    new URL("./network.ps1", import.meta.url),
    "utf8",
  );
  function start() {
    previous = null;
    lastRead = Date.now();
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      {
        windowsHide: true,
        env: { ...process.env, KARMA_OWNER: String(process.pid) },
      },
    );
    child.stderr.resume();
    child.on("error", () => {});
    const watchdog = setInterval(() => {
      if (Date.now() - lastRead > 12000) child.kill();
    }, 5000);
    child.once("close", () => {
      clearInterval(watchdog);
      setTimeout(start, 4000);
    });
    createInterface({ input: child.stdout }).on("line", (line) => {
      let raw;
      try {
        raw = JSON.parse(line);
      } catch {
        return;
      }
      const time = Date.now();
      const elapsed = (time - lastRead) / 1000;
      const speed =
        previous && elapsed > 0 && elapsed < 8
          ? rates(previous, raw.adapters, elapsed)
          : null;
      previous = raw.adapters;
      lastRead = time;
      if (!speed) {
        latest = null;
        streak = 0;
        return;
      }
      const row = {
        time,
        ...speed,
        connections: raw.connections,
        peers: raw.peers,
      };
      while (history.length && history[0].time < time - 1800000)
        history.shift();
      const model = history.length >= 30 ? classify(history, row) : null;
      streak = model?.unusual ? streak + 1 : 0;
      if (streak >= 3 && time - lastAlert >= 300000) {
        lastAlert = time;
        record(
          "Unusual network activity",
          "Network AI",
          "Medium",
          model.reason +
            " increased relative to recent traffic. " +
            row.down +
            " B/s down, " +
            row.up +
            " B/s up, " +
            row.connections +
            " established TCP connections across " +
            row.peers +
            " peers. Check for expected transfers or app updates. This is an anomaly, not proof of compromise.",
        );
      }
      save.run(time, row.down, row.up, row.connections, row.peers);
      prune.run(time - 1800000);
      history.push(row);
      const snapshot = apps(raw);
      latest = {
        model,
        streak,
        time,
        ...snapshot,
        world: map(snapshot.apps, raw.sockets || []),
      };
    });
  }
  start();
  return () =>
    latest && Date.now() - latest.time < 8000
      ? { ...latest, count: history.length, points: history.slice(-60) }
      : null;
}
