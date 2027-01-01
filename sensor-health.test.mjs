import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { heartbeat, healthMonitor, diagnosticLog } from "./sensor-health.mjs";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("temporary read failures retry, never extend stale sample lifetime", () => {
  let t = 100000,
    fail = 1;
  const log = [];
  const snap = heartbeat(
    "",
    (event, detail) => log.push([event, detail]),
    () => {
      if (fail-- > 0) throw Object.assign(Error(), { code: "EBUSY" });
      return { time: t, sample: t, enabled: true, rates: [] };
    },
    () => t,
  );
  assert.equal(snap().reason, "");
  assert.equal(log[0][0], "read-recovered");
  fail = 100;
  t += 2000;
  assert.equal(snap().reason, "");
  t += 10000;
  assert.equal(snap().current, undefined);
  assert.equal(snap().reason, "EBUSY");
  fail = 0;
  t += 500;
  assert.equal(snap().reason, "");
});
test("stale samples are not healthy when the heartbeat file keeps updating", () => {
  const read = heartbeat(
    "",
    () => {},
    () => ({ time: 20000, sample: 1000, rates: [], enabled: false }),
    () => 20000,
  );
  assert.equal(read().reason, "sample-stale");
});
test("one warning survives restart and flapping, unrelated alerts stay open", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    "CREATE TABLE events(title TEXT,source TEXT,level TEXT,done INTEGER DEFAULT 0);INSERT INTO events(title,source) VALUES('Blocked peer','Karma Firewall')",
  );
  let t = 100000,
    starts = 0;
  const notify = (title, source, level) =>
    db
      .prepare("INSERT INTO events(title,source,level) VALUES(?,?,?)")
      .run(title, source, level);
  const create = () =>
    healthMonitor(
      db,
      notify,
      () => {},
      () => {
        starts++;
      },
      () => t,
    );
  let monitor = create();
  const check = (sec, reason = "heartbeat-stale") => {
    t = 100000 + sec * 1000;
    return monitor({ reason });
  };
  const count = () =>
    db.prepare("SELECT COUNT(*) n FROM events WHERE level='High'").get().n;
  check(0);
  check(4);
  check(6, "");
  assert.equal(starts, 0);
  assert.equal(count(), 0);
  check(10);
  check(16);
  check(24);
  assert.equal(starts, 1);
  assert.equal(check(26), "unavailable");
  monitor = create();
  check(40);
  check(42, "");
  check(65);
  check(90);
  assert.equal(count(), 1);
  assert.equal(starts, 2);
  check(100, "");
  check(160, "");
  assert.equal(
    db.prepare("SELECT done FROM events WHERE level='High'").get().done,
    1,
  );
  assert.equal(
    db.prepare("SELECT done FROM events WHERE title='Blocked peer'").get().done,
    0,
  );
  check(170);
  check(186);
  assert.equal(count(), 2);
  db.close();
});
test("diagnostic file rotates and keeps a readable record", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "karma-log-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "sensor-health.jsonl");
  writeFileSync(file, "x".repeat(525000));
  diagnosticLog(dir)("sensor-online", { sampleAge: 100 });
  assert.equal(statSync(file + ".1").size, 525000);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).sampleAge, 100);
});
