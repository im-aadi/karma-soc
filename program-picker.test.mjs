import { test } from "node:test";
import assert from "node:assert/strict";
import {
  realpathSync,
  mkdtempSync,
  writeFileSync,
  rmSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discoverApps, selectedProgram } from "./program-picker.mjs";
import { pathId, applicationRequest } from "./app-rules.mjs";

const reply = (status, data) => ({ status, ...data });
const list = (items, action = "installedApps") =>
  discoverApps(
    action,
    async () => ({
      stdout: items.map((item) => JSON.stringify(item)).join("\r\n"),
    }),
    reply,
  );
test("cancel and invalid file selections do not grant access", async () => {
  assert.deepEqual(await list([], "browseApp"), { status: 200, apps: [] });
  assert.equal(
    (await list([{ path: "C:\\example.txt" }], "browseApp")).status,
    400,
  );
  assert.equal(selectedProgram("C:\\fake.exe"), null);
});
test(
  "closed programs require local discovery, revalidation and verified firewall rules",
  { skip: process.platform !== "win32" },
  async (t) => {
    const dir = realpathSync.native(
      mkdtempSync(join(tmpdir(), "karma-picker-")),
    );
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const path = join(dir, "Test's program.exe");
    writeFileSync(path, "Test fixture only");
    const id = pathId(realpathSync.native(path));
    let elevated = 0,
      recorded = 0;
    const request = (params) =>
      applicationRequest(
        params,
        () => ({ apps: [] }),
        () => recorded++,
        async () => ({
          stdout: elevated
            ? ["Inbound", "Outbound"]
                .map((direction) =>
                  JSON.stringify({ id, path, direction, enabled: true }),
                )
                .join("\n")
            : "",
        }),
        async () => {
          elevated++;
        },
        reply,
      );
    const params = { action: "blockInstalled", id };
    assert.equal((await request({ ...params, path })).status, 409);
    const { apps } = await list([
      { path, name: "Test" },
      { path },
      { path: path + "x.exe" },
      { path: process.execPath },
    ]);
    assert.equal(apps.length, 2);
    assert.equal(selectedProgram(pathId(process.execPath)), null);
    assert.equal(selectedProgram(id).name, "Test");
    assert.equal((await request({ action: "blockApp", id })).status, 409);
    assert.equal(elevated, 0);
    const result = await request(params);
    assert.equal(result.status, 200);
    assert.equal(result.rules[0].full, true);
    assert.equal((await request(params)).status, 409);
    assert.equal(elevated, 1);
    assert.equal(recorded, 1);
    const manual = await list([{ path }], "browseApp");
    assert.equal(manual.apps[0].id, id);
    unlinkSync(path);
    assert.equal(selectedProgram(id), null);
  },
);
