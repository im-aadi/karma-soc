import { appendFileSync, readFileSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { execFile } from "node:child_process";

export function diagnosticLog(folder) {
  const path = join(folder, "sensor-health.jsonl");
  return (event, details = {}) => {
    try {
      if ((statSync(path, { throwIfNoEntry: false })?.size || 0) > 512 * 1024)
        renameSync(path, path + ".1");
      appendFileSync(
        path,
        JSON.stringify({ time: new Date().toISOString(), event, ...details }) +
          "\n",
      );
    } catch (err) {
      console.warn("Sensor log unavailable", err.code);
    }
  };
}

// Only ask the scheduler to start an existing stopped task. Never stop a
// healthy worker, change task permissions, or override the auto-block setting.
export function recoverTask(log) {
  const script =
    "$ErrorActionPreference='Stop';$t=Get-ScheduledTask -TaskName 'KARMA SOC - Boot protection' -TaskPath '\\';if($t.State -eq 'Ready'){Start-ScheduledTask -InputObject $t; 'Requested'}else{$t.State.ToString()}";
  execFile(
    join(
      process.env.SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    ),
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, timeout: 10000 },
    (err, out) => {
      const state = out.trim();
      log("scheduler-result", {
        state: err
          ? "unavailable"
          : ["Requested", "Running", "Disabled", "Queued"].includes(state)
            ? state
            : "unknown",
        code: err?.code,
      });
    },
  );
}

export function heartbeat(
  file,
  log,
  read = () => JSON.parse(readFileSync(file, "utf8")),
  now = Date.now,
) {
  let last,
    failed = "",
    checked = -Infinity;
  return () => {
    const time = now();
    // The network meter and status panel consume the same sample.
    if (time - checked >= 250 || time < checked) {
      checked = time;
      let reason = "";
      for (let i = 0; i < 2; i++) {
        try {
          const s = read();
          if (
            !Number.isFinite(s?.time) ||
            !Number.isFinite(s.sample) ||
            typeof s.enabled !== "boolean" ||
            !Array.isArray(s.rates)
          )
            throw Error("schema");
          if (s.time > time + 5000 || s.sample > time + 5000)
            throw Error("clock");
          last = s;
          if (failed || i)
            log("read-recovered", { reason: failed || reason, attempt: i + 1 });
          failed = "";
          break;
        } catch (e) {
          reason =
            e.code ||
            (e instanceof SyntaxError
              ? "invalid-json"
              : e.message === "clock"
                ? "clock"
                : "invalid-state");
          if (i === 1 && reason !== failed) {
            failed = reason;
            log("read-error", { reason });
          }
        }
      }
    }
    const heartbeatAge = last ? Math.max(0, time - last.time) : null;
    const sampleAge = last?.sample ? Math.max(0, time - last.sample) : null;
    const current =
      last && heartbeatAge < 12000 && last.time <= time + 5000
        ? last
        : undefined;
    const reason = !current
      ? failed || "heartbeat-stale"
      : sampleAge === null
        ? "waiting-for-sample"
        : sampleAge > 16000
          ? "sample-stale"
          : "";
    return { current, reason, heartbeatAge, sampleAge };
  };
}

export function healthMonitor(
  db,
  record,
  log,
  recover = recoverTask,
  now = Date.now,
) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS sensor_incident(id INTEGER PRIMARY KEY, since INTEGER, alerted INTEGER, retry INTEGER)",
  );
  const put = db.prepare(
    "INSERT OR REPLACE INTO sensor_incident VALUES(1,?,?,?)",
  );
  const close = db.prepare(
    "UPDATE events SET done=1 WHERE source='Karma Firewall' AND title='Boot sensor unavailable' AND done=0",
  );
  const old = db.prepare("SELECT * FROM sensor_incident WHERE id=1").get();
  let since = old?.since ?? null,
    alerted = !!old?.alerted,
    retry = old?.retry || 0;
  let good = null,
    lastReason = "",
    lastLog = 0,
    settled = false;
  log("monitor-start", { openIncident: alerted });
  return ({ reason, heartbeatAge, sampleAge }) => {
    const time = now();
    if (reason) {
      good = null;
      settled = false;
      if (since === null || since > time) {
        since = time;
        put.run(since, +alerted, retry);
      }
      const duration = time - since;
      if (reason !== lastReason || time - lastLog >= 60000) {
        log("sensor-unavailable", {
          reason,
          heartbeatAge,
          sampleAge,
          duration,
        });
        lastLog = time;
        lastReason = reason;
      }
      if (
        duration >= 6000 &&
        reason !== "sample-stale" &&
        reason !== "waiting-for-sample" &&
        time >= retry
      ) {
        retry = time + 60000;
        put.run(since, +alerted, retry);
        log("checking-boot-task", { reason });
        recover(log);
      }
      if (!alerted && duration >= 16000) {
        record(
          "Boot sensor unavailable",
          "Karma Firewall",
          "High",
          "No fresh boot sensor data after automatic retries (" +
            reason +
            "). Auto-block may be interrupted. Check KARMA SOC - Boot protection and sensor-health.jsonl.",
        );
        alerted = true;
        put.run(since, 1, retry);
      }
      return alerted ? "unavailable" : "retrying";
    }
    if (good === null) {
      good = time;
      log("sensor-online", {
        heartbeatAge,
        sampleAge,
        interruptionMs: since === null ? 0 : Math.max(0, time - since),
      });
      lastReason = "";
    }
    // A brief read glitch must not count towards a later, unrelated outage.
    if (!alerted && since !== null) {
      since = null;
      put.run(null, 0, retry);
    }
    if (!settled && time - good >= 60000) {
      const closed = close.run().changes;
      if (alerted || closed)
        record(
          "Boot sensor recovered",
          "Karma Firewall",
          "Info",
          "Fresh samples for 60 seconds. Resolved " +
            closed +
            " sensor warnings.",
        );
      if (alerted || closed) log("incident-resolved", { closed });
      db.exec("DELETE FROM sensor_incident WHERE id=1");
      settled = true;
      since = null;
      alerted = false;
      retry = 0;
    }
    return "online";
  };
}
