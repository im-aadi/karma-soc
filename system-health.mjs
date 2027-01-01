import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
const run = promisify(execFile);
const command = readFileSync(
  new URL("./device-check.ps1", import.meta.url),
  "utf8",
);
export async function deviceCheck() {
  const { stdout } = await run(
    join(
      process.env.SystemRoot,
      "System32/WindowsPowerShell/v1.0/powershell.exe",
    ),
    [
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      Buffer.from(command, "utf16le").toString("base64"),
    ],
    { timeout: 60000, windowsHide: true },
  );
  const checks = JSON.parse(stdout);
  if (!Array.isArray(checks) || !checks.length) throw Error("No results");
  return { time: Date.now(), checks };
}
export function diagnostics(dir) {
  const rows = [];
  let unreadable = false,
    skipped = 0;
  for (const filename of ["sensor-health.jsonl.1", "sensor-health.jsonl"]) {
    let log;
    try {
      log = readFileSync(join(dir, filename), "utf8");
    } catch (e) {
      if (e.code !== "ENOENT" || !filename.endsWith(".1")) unreadable = true;
      continue;
    }
    for (const line of log.split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line);
        if (
          !Number.isFinite(Date.parse(entry.time)) ||
          typeof entry.event !== "string"
        )
          throw Error();
        rows.push(entry);
      } catch {
        skipped++;
      }
    }
  }
  const recent = rows.reverse();
  return {
    logs: recent.slice(0, 200),
    recoveries: recent
      .filter(
        (r) =>
          [
            "incident-resolved",
            "checking-boot-task",
            "scheduler-result",
            "read-recovered",
          ].includes(r.event) ||
          (r.event === "sensor-online" && r.interruptionMs > 0),
      )
      .slice(0, 200),
    skipped,
    unreadable,
  };
}
export function healthAPI(db, dir, host, live) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS device_check (id INTEGER PRIMARY KEY, report TEXT)",
  );
  let running = false;
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    const reply = (status, data) =>
      res.writeHead(status).end(JSON.stringify(data));
    if (req.headers.host !== host || req.headers["x-karma-dashboard"] !== "1")
      return reply(403, {});
    try {
      if (req.method === "GET")
        return reply(200, {
          ...live(),
          ...diagnostics(dir),
          time: Date.now(),
          running,
          report: JSON.parse(
            db.prepare("SELECT report FROM device_check WHERE id=1").get()
              ?.report || "null",
          ),
        });
      if (
        req.method !== "POST" ||
        req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "application/json"
      )
        return reply(403, {});
      if (running) return reply(409, {});
      running = true;
      try {
        const result = await deviceCheck();
        db.prepare("INSERT OR REPLACE INTO device_check VALUES(1,?)").run(
          JSON.stringify(result),
        );
        return reply(200, result);
      } finally {
        running = false;
      }
    } catch {
      return reply(503, {});
    }
  };
}
