import test from "node:test";
import assert from "node:assert/strict";
import {
  pathId,
  appIdentity,
  parseRules,
  selectApp,
  appScript,
  applicationRequest,
} from "./app-rules.mjs";
const path = "C:\\Users\\O'Brien\\Sample.exe";
const target = { name: "Sample", ...appIdentity(path) };
const { id } = target;
const inventory = ["Outbound", "Inbound"]
  .map((direction) => JSON.stringify({ id, path, direction, enabled: true }))
  .join("\n");
test("app control resolves observed executables, not client paths or duplicate names", () => {
  assert.equal(pathId(path.toUpperCase()), id);
  assert.notEqual(pathId("C:\\Other\\Sample.exe"), id);
  for (const bad of [
    "bare.exe",
    "C:\\folder\\*",
    "%PATH%",
    "C:\\dir\\..\\Sample.exe",
    "C:\\bad.exe;bad",
    undefined,
  ])
    assert.equal(pathId(bad), null);
  assert.equal(selectApp("blockApp", id, [target], []), target);
  assert.equal(selectApp("blockApp", id, [], []), null);
  assert.equal(selectApp("blockApp", path, [target], []), null);
  assert.equal(
    selectApp("blockApp", id, [target], parseRules(inventory)),
    null,
  );
  assert.ok(appIdentity(process.execPath).restriction);
  assert.ok(appIdentity("C:\\Windows\\System32\\svchost.exe").restriction);
});
test("internet rules are scoped to one executable and remain removable when offline", () => {
  const cmd = appScript("blockApp", path);
  assert.ok(!cmd.includes(path));
  assert.match(cmd, /-Program \$path .*?-RemoteAddress Internet/);
  assert.match(cmd, /-PolicyStore PersistentStore/);
  assert.equal(parseRules(inventory.split("\n")[0])[0].full, false);
  const rules = parseRules(inventory);
  assert.equal(rules[0].full, true);
  assert.equal(selectApp("restoreApp", id, [], rules).path, path);
  assert.equal(selectApp("restoreApp", id, [], []), null);
  assert.equal(parseRules(inventory.replaceAll(id, "f".repeat(64))).length, 0);
});
test("cancellation leaves a blocked program listed, and only verified changes are recorded", async () => {
  const events = [];
  let result;
  const reply = (status, data) => {
    result = { status, ...data };
  };
  let stdout = inventory;
  const args = [
    { action: "restoreApp", id },
    () => null,
    (...e) => events.push(e),
    async () => ({ stdout }),
  ];
  await applicationRequest(
    ...args,
    async () => {
      throw Error();
    },
    reply,
  );
  assert.equal(result.status, 409);
  assert.equal(result.rules.length, 1);
  assert.equal(events.length, 0);
  await applicationRequest(
    ...args,
    async () => {
      stdout = "";
    },
    reply,
  );
  assert.equal(result.status, 200);
  assert.equal(result.rules.length, 0);
  assert.equal(events[0][3], path);
});
