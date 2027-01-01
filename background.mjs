import { diagnosticLog, heartbeat, healthMonitor } from "./sensor-health.mjs";
import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { elevate } from "./firewall.mjs";
const dir = "C:/Program Files/Karma SOC/";
export const installed =
  !process.env.KARMA_PORT && existsSync(dir + "boot.mjs");
function read(file) {
  try {
    return JSON.parse(readFileSync(dir + file + ".json", "utf8"));
  } catch {
    return null;
  }
}
const log = diagnosticLog(process.env.KARMA_DESKTOP_DATA || ".");
const snapshot = heartbeat(dir + "live.json", log);
export function sensor() {
  return installed ? snapshot().current : undefined;
}
export function service(db, record) {
  db.exec("CREATE TABLE IF NOT EXISTS bootjournal (stamp TEXT PRIMARY KEY)");
  const seen = db.prepare("INSERT OR IGNORE INTO bootjournal VALUES(?)");
  let revision = 0,
    lastCheck = 0,
    health = "checking";
  const monitor = healthMonitor(db, record, log);
  async function set(enabled) {
    await elevate(
      enabled
        ? "Remove-Item -LiteralPath 'C:\\Program Files\\Karma SOC\\paused' -Force -ErrorAction Stop"
        : "[IO.File]::WriteAllText('C:\\Program Files\\Karma SOC\\paused','Disabled from dashboard')",
    );
    record(
      enabled ? "Auto-block enabled" : "Auto-block disabled",
      "Karma Firewall",
      "Info",
      "Applies across restarts. Existing rules remain in place.",
    );
  }
  return {
    enable: () => set(true),
    stop: () => set(false),
    except() {},
    check() {
      health = monitor(snapshot());
      if (Date.now() - lastCheck < 3000) return;
      lastCheck = Date.now();
      for (const e of read("journal") || []) {
        if (seen.run(e.time + " " + e.detail).changes) {
          revision++;
          record(e.title, "Karma Firewall", e.level, e.detail, e.time, e.apps);
        }
      }
    },
    status() {
      const { current: s, reason } = snapshot();
      return {
        boot: true,
        state: s?.enabled ? "on" : "off",
        revision,
        pending: s?.pending,
        updated: s?.updated,
        unavailable: !!reason,
        health,
      };
    },
  };
}
let trayLive = false;
export function trayStatus() {
  return trayLive;
}
export function startTray(db) {
  const query = db.prepare(
    "SELECT * FROM events WHERE id>? AND level!='Info' AND done=0 AND (time>=? OR source='Karma Firewall' OR (level IN ('High','Critical') AND source IN ('Security','Defender'))) ORDER BY CASE level WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 ELSE 3 END,id DESC",
  );
  const head = db.prepare("SELECT COALESCE(MAX(id),0) AS id FROM events");
  let cursor = head.get().id,
    from = Date.now(),
    tray,
    queued = [];
  function connect() {
    const proc = spawn(
      fileURLToPath(new URL("./KarmaTray.exe", import.meta.url)),
      [],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    );
    proc.once("spawn", () => {
      trayLive = true;
    });
    proc.stdin.on("error", () => {});
    proc.stdout.resume();
    proc.on("error", () => {});
    proc.once("close", () => {
      trayLive = false;
      tray = null;
      setTimeout(connect, 10000);
    });
    tray = proc;
  }
  connect();
  setInterval(() => {
    const rows = query.all(cursor, from);
    cursor = head.get().id;
    queued.push(...rows);
    if (!tray?.stdin.writable || !queued.length) return;
    const e =
      queued.find((e) => e.level === "Critical") ||
      queued.find((e) => e.level === "High") ||
      queued[0];
    const text =
      e.level +
      " / " +
      e.title +
      " - " +
      e.source +
      (queued.length > 1 ? " + " + (queued.length - 1) + " other alerts" : "");
    tray.stdin.write(text.replace(/[\r\n]/g, " ").slice(0, 165) + "\n");
    queued = [];
  }, 1800);
}
