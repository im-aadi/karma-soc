import test from "node:test";
import assert from "node:assert/strict";
import { rates, classify } from "./network.mjs";
test("deltas ignore added adapters and counter resets", () => {
  assert.deepEqual(
    rates({ a: [100, 200] }, { a: [300, 600], b: [400, 700] }, 2),
    { down: 100, up: 200 },
  );
  assert.equal(rates({ a: [100, 100] }, { a: [0, 1] }, 2), null);
});
test("baseline and sustained outbound burst", () => {
  const normal = { down: 2000, up: 4000, connections: 25, peers: 15 };
  const history = Array(30).fill(normal);
  assert.equal(classify(history, normal).unusual, false);
  for (let i = 0; i < 3; i++) {
    const spike = { ...normal, up: 2000000 };
    const result = classify(history, spike);
    assert.equal(result.unusual, true);
    assert.equal(result.reason, "Upload");
    history.push(spike);
  }
});
