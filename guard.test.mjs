import test from "node:test";
import assert from "node:assert/strict";
import { candidates, worker } from "./guard.mjs";
test("automatic protection requires a fresh exact public match and respects exclusions", () => {
  const peer = { ip: "1.1.1.1", listed: true };
  const world = {
    updated: 1000,
    peers: [
      peer,
      peer,
      { ip: "8.8.8.8", listed: false, ports: [445] },
      { ip: "127.0.0.1", listed: true },
    ],
  };
  assert.deepEqual(candidates(world, new Set(), 2000), [peer.ip]);
  assert.deepEqual(candidates(world, new Set([peer.ip]), 2000), []);
  assert.deepEqual(candidates(world, new Set(), 700000), []);
  assert.throws(() => worker("test'"));
});
