import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { diagnostics, healthAPI } from "./system-health.mjs";
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "karma-health-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("recovery history includes only recovery activity, across log rotation", (t) => {
  const dir = setup(t);
  const path = join(dir, "sensor-health.jsonl");
  const event = (event, interruptionMs = 0) =>
    JSON.stringify({ time: new Date().toISOString(), event, interruptionMs });
  writeFileSync(
    path + ".1",
    [
      event("monitor-start"),
      event("sensor-online"),
      event("checking-boot-task"),
    ].join("\n"),
  );
  writeFileSync(
    path,
    ["invalid", event("sensor-online", 5000), event("incident-resolved")].join(
      "\n",
    ),
  );
  const result = diagnostics(dir);
  assert.equal(result.skipped, 1);
  assert.equal(result.logs.length, 5);
  assert.deepEqual(
    result.recoveries.map((e) => e.event),
    ["incident-resolved", "sensor-online", "checking-boot-task"],
  );
});
test("health API requires local dashboard and blocks cross-origin checks", async (t) => {
  const dir = setup(t);
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const api = healthAPI(db, dir, "local", () => ({ tray: true }));
  const res = {
    setHeader() {},
    writeHead(code) {
      this.code = code;
      return this;
    },
    end(data) {
      this.data = JSON.parse(data);
    },
  };
  const req = { method: "GET", headers: { host: "local" } };
  await api(req, res);
  assert.equal(res.code, 403);
  req.headers["x-karma-dashboard"] = "1";
  await api(req, res);
  assert.equal(res.code, 200);
  assert.equal(res.data.tray, true);
  assert.equal(res.data.unreadable, true);
  assert.equal(res.data.report, null);
  req.method = "POST";
  req.headers.origin = "http://other";
  req.headers["content-type"] = "application/json";
  await api(req, res);
  assert.equal(res.code, 403);
});
test("diagnostics limit output and keep newest entries first", (t) => {
  const dir = setup(t);
  writeFileSync(
    join(dir, "sensor-health.jsonl"),
    Array.from({ length: 220 }, (_, i) =>
      JSON.stringify({
        time: new Date().toISOString(),
        event: "read-recovered",
        i,
      }),
    ).join("\n"),
  );
  const result = diagnostics(dir);
  assert.equal(result.logs.length, 200);
  assert.equal(result.recoveries.length, 200);
  assert.equal(result.logs[0].i, 219);
});
