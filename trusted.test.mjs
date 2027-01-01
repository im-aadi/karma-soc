import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { canonical, marker, trustStore, guardedBlock } from "./trusted.mjs";
import { valid } from "./firewall.mjs";
test("trusted IPs match exact addresses, including equivalent IPv6 spellings, across restarts", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "karma-trust-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const ip = "2606:4700:4700:0000:0000:0000:0000:1111";
  const canonicalIP = "2606:4700:4700::1111";
  assert.equal(canonical(ip), canonicalIP);
  assert.equal(marker(ip), marker(canonicalIP));
  assert.notEqual(marker(ip), marker("2606:4700:4700::1112"));
  writeFileSync(join(dir, marker(ip)), "");
  assert.deepEqual(trustStore(null, dir).all(), [canonicalIP]);
  assert.ok(
    guardedBlock(ip, "CREATE_RULES").indexOf(marker(ip)) <
      guardedBlock(ip, "CREATE_RULES").indexOf("CREATE_RULES"),
  );
  const path = join(dir, "test.sqlite");
  let db = new DatabaseSync(path);
  trustStore(db).set(ip, true);
  db.close();
  db = new DatabaseSync(path);
  const rules = trustStore(db);
  assert.deepEqual(rules.all(), [canonicalIP]);
  rules.set(canonicalIP, false);
  assert.deepEqual(rules.all(), []);
  db.close();
});
test("rejects ranges, local peers and invalid marker names", () => {
  for (const input of [
    "*",
    "1.2.3.4/16",
    "..",
    "::1",
    "127.0.0.1",
    "10.1.2.3",
    "::ffff:127.0.0.1",
    "1.1.1.1';exit",
  ]) {
    assert.equal(valid(input), false);
  }
  assert.throws(() => marker("../file"));
});
