import test from "node:test";
import assert from "node:assert/strict";
import { assess } from "./geo.mjs";
test("peer flags distinguish local, ordinary, sensitive and listed addresses", () => {
  const listed = new Set(["8.8.8.8"]);
  assert.equal(assess("192.168.1.1", [445], listed), null);
  assert.equal(assess("::1", [445], listed), null);
  assert.deepEqual(assess("1.1.1.1", [443], listed), []);
  assert.equal(assess("2606:4700:4700::1111", [445], listed).length, 1);
  assert.equal(assess("8.8.8.8", [443], listed).length, 1);
});
