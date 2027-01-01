import test from "node:test";
import assert from "node:assert/strict";
import { reconcile, localAssessment } from "./app-advisories.mjs";
import { mkdtemp, writeFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const app = {
  name: "Example Editor",
  publisher: "Example Inc.",
  version: "1.2",
  update: "1.5",
};
const record = {
  deviceName: "workstation.example",
  softwareName: "example_editor",
  softwareVendor: "Example",
  softwareVersion: "1.2",
  cveId: "CVE-2099-0001",
  vulnerabilitySeverityLevel: "High",
  recommendedSecurityUpdate: "Example Patch",
};
const check = (rows, updates = [], apps = [app]) =>
  reconcile(apps, updates, { rows }, "WORKSTATION");
test("only existing notices from this device and version are attached", () => {
  const result = check([
    record,
    record,
    { ...record, deviceName: "other" },
    { ...record, status: "Fixed" },
    { ...record, softwareVersion: "1.1" },
    { ...record, softwareVendor: "Other" },
  ]);
  assert.equal(result.unmatched, 2);
  assert.deepEqual(result.apps[0].notices, [
    {
      id: record.cveId,
      level: "High",
      source: "Defender report",
      fix: "Example Patch",
    },
  ]);
});
test("vendor-qualified package names reconcile without substring matches", () => {
  const rows = check(
    [record, { ...record, cveId: null }],
    [],
    [
      { ...app, name: "Example Example Editor" },
      { ...app, name: "Example Editor Pro" },
    ],
  );
  assert.equal(rows.apps[0].notices.length, 1);
  assert.equal(rows.apps[1].notices.length, 0);
  assert.equal(rows.reported, 1);
});
test("WinGet upgrades alone are not security evidence", () => {
  assert.deepEqual(check([]).apps[0].notices, []);
  assert.equal(
    check([{ ...record, recommendedSecurityUpdate: null }]).apps[0].notices[0]
      .fix,
    "",
  );
});
test("pending product notices retain patch scope and skip ambiguous products", () => {
  const patch = {
    products: [app.name],
    cves: ["bad", "CVE-2099-0002"],
    title: "Update A",
    severity: "Critical",
  };
  const result = check([record], [patch, patch]);
  assert.deepEqual(
    result.apps[0].notices.map((n) => n.source),
    ["Windows Update", "Defender report"],
  );
  assert.ok(
    check([], [patch], [app, { ...app, version: "2" }]).apps.every(
      (a) => !a.notices.length,
    ),
  );
});
test("incomplete exports and malformed files are not treated as successful reports", async () => {
  const dir = await mkdtemp(join(tmpdir(), "karma-report-"));
  try {
    const p = join(dir, "KarmaSOC", "assessment.json");
    await mkdir(join(dir, "KarmaSOC"));
    assert.equal((await localAssessment(dir)).invalid, false);
    for (const value of [
      "{",
      '{"value":[],"@odata.nextLink":"more"}',
      "[{}]",
    ]) {
      await writeFile(p, value);
      assert.equal((await localAssessment(dir)).invalid, true);
    }
    await writeFile(
      p,
      "\uFEFF" +
        JSON.stringify({ value: [record, { ...record, cveId: null }] }),
    );
    assert.deepEqual((await localAssessment(dir)).rows, [
      record,
      { ...record, cveId: null },
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
