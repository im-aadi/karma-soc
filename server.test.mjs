import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { once } from "node:events";
import WebSocket from "ws";
test("file event and resolution", { timeout: 12000 }, async (t) => {
  const cwd = mkdtempSync("test-");
  const child = spawn(process.execPath, [resolve("server.mjs")], {
    cwd,
    env: { ...process.env, KARMA_PORT: "14173" },
  });
  t.after(async () => {
    child.kill();
    if (child.exitCode === null) await once(child, "exit");
    rmSync(cwd, { recursive: true, force: true });
  });
  await once(child.stdout, "data");
  const client = new WebSocket("ws://127.0.0.1:14173", {
    origin: "http://127.0.0.1:14173",
  });
  t.after(() => client.terminate());
  await once(client, "message");
  writeFileSync(cwd + "/watch/example.txt", "test");
  let id;
  for (;;) {
    const { events, status } = JSON.parse((await once(client, "message"))[0]);
    const event = events.find((e) =>
      id ? e.id === id : e.detail === "watch/example.txt",
    );
    if (!event) continue;
    if (event.done) {
      assert.equal(event.id, id);
      console.log(status);
      break;
    }
    id = event.id;
    client.send(String(id));
  }
});
