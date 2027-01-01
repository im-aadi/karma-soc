import test from "node:test";
import assert from "node:assert/strict";
import { catalog, merge } from "./inventory.mjs";
test("WinGet details keep versions and updates separate", () => {
  const a = catalog(
    "(1/2) Example [Vendor.App]\r\nVersion: 1.0\r\nAvailable Upgrades:\r\n  winget [1.1]\r\n(2/2) Other [Vendor.Other]\r\nVersion: 2.0\r\n",
  );
  assert.equal(a.length, 2);
  assert.equal(a[0].update, "1.1");
  assert.equal(a[1].update, "");
});
test("inventory removes duplicates, Windows publisher and private registration IDs", () => {
  const rows = merge([
    { name: "Example", version: "1", localId: "private", source: "WinGet" },
    { name: "Example", version: "1", localId: "private" },
    { name: "OS", publisher: "Microsoft Corporation" },
  ]);
  assert.deepEqual(rows, [{ name: "Example", version: "1", source: "WinGet" }]);
});
