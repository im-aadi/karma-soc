import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHistory } from "./history.mjs";
test("automatic history survives event rotation, accepts re-blocks and excludes failed and manual actions", (t) => {
  const root = mkdtempSync(join(tmpdir(), "karma-history-"));
  const db = new DatabaseSync(join(root, "data.sqlite"));
  t.after(() => {
    db.close();
    rmSync(root, { recursive: true, force: true });
  });
  db.exec(
    "CREATE TABLE events(time INTEGER,title TEXT,source TEXT,detail TEXT)",
  );
  const source = "Karma Firewall",
    title = "IP automatically blocked",
    detail = "192.0.2.22 / Feodo Tracker match";
  db.prepare("INSERT INTO events VALUES(?,?,?,?)").run(
    1,
    title,
    source,
    detail,
  );
  const file = join(root, "log.jsonl");
  const h = createHistory(db, file);
  const apps = [
    { name: "Browser", pid: 11, protocols: ["TCP"] },
    { name: "Mail", pid: 22, protocols: ["UDP"] },
  ];
  h.capture("IP block added", source, detail, 2);
  h.capture("Automatic block failed", source, detail, 3);
  h.capture("IP block removed", source, detail, 4);
  h.capture(title, source, detail, 5, apps);
  h.capture(title, source, detail, 5, apps);
  assert.equal(h.all().length, 2);
  writeFileSync(file, JSON.stringify({ time: 6, title, detail, apps }) + "\n");
  db.exec("DELETE FROM events");
  const rows = createHistory(db, file).all();
  assert.deepEqual(
    rows.map((e) => e.time),
    [6, 5, 1],
  );
  assert.deepEqual(rows[0].apps, apps);
  assert.equal(rows[0].ip, "192.0.2.22");
  assert.match(rows[0].reason, /Feodo Tracker/);
  assert.deepEqual(rows[2].apps, []);
});
