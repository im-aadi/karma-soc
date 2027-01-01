import { readFileSync, statSync } from "node:fs";
import { isIP } from "node:net";

export function createHistory(db, archive) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS automatic_blocks(time INTEGER NOT NULL,ip TEXT NOT NULL,reason TEXT NOT NULL,apps TEXT NOT NULL,PRIMARY KEY(time,ip))",
  );
  const save = db.prepare(
    "INSERT INTO automatic_blocks(time,ip,reason,apps) VALUES(?,?,?,?) ON CONFLICT(time,ip) DO UPDATE SET apps=excluded.apps,reason=excluded.reason WHERE automatic_blocks.apps='[]' AND excluded.apps!='[]'",
  );
  function capture(title, source, detail, time, apps = []) {
    if (title !== "IP automatically blocked" || source !== "Karma Firewall")
      return;
    const [ip, ...why] = detail.split(" / ");
    if (!isIP(ip) || !Number.isSafeInteger(time)) return;
    const reason =
      why.join(" / ") === "Feodo Tracker match"
        ? "Remote IP matched the Feodo Tracker botnet list"
        : why.join(" / ") || "Reason unavailable";
    save.run(time, ip, reason, JSON.stringify(apps));
  }
  for (const e of db
    .prepare(
      "SELECT time,title,source,detail FROM events WHERE title='IP automatically blocked' AND source='Karma Firewall'",
    )
    .all())
    capture(e.title, e.source, e.detail, e.time);
  let bytes = -1;
  function sync() {
    if (!archive) return;
    const size = statSync(archive, { throwIfNoEntry: false })?.size;
    if (!size || size === bytes) return;
    const records = readFileSync(archive, "utf8")
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line));
    db.exec("BEGIN");
    try {
      for (const e of records)
        capture(e.title, "Karma Firewall", e.detail, e.time, e.apps);
      db.exec("COMMIT");
      bytes = size;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function all() {
    sync();
    return db
      .prepare(
        "SELECT time,ip,reason,apps FROM automatic_blocks ORDER BY time DESC,ip",
      )
      .all()
      .map((e) => ({ ...e, apps: JSON.parse(e.apps) }));
  }
  return { capture, all };
}
