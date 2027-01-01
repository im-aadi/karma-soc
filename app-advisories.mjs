// Reconcile existing patch notices and completed assessments locally.
import { open } from "node:fs/promises";
import { join } from "node:path";
import { hostname } from "node:os";

const text = (v) => (typeof v === "string" ? v.trim().slice(0, 500) : "");
const key = (v) =>
  text(v)
    .toLowerCase()
    .replace(/[_\s]+/g, " ");
const vendor = (v) =>
  key(v).replace(/,? (inc|corp|corporation|llc|ltd)\.?$/, "");
const cve = (v) =>
  /^CVE-\d{4}-\d{4,}$/i.test(text(v)) ? text(v).toUpperCase() : "";
const ranks = [
  "Unknown",
  "Low",
  "Moderate",
  "Medium",
  "Important",
  "High",
  "Critical",
];
const severity = (v) => ranks.find((r) => key(r) === key(v)) || "Unknown";

export async function localAssessment(root = process.env.LOCALAPPDATA) {
  let file;
  try {
    file = await open(join(root, "KarmaSOC", "assessment.json"), "r");
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 8_000_000) throw Error();
    const data = JSON.parse(
      (await file.readFile("utf8")).replace(/^\uFEFF/, ""),
    );
    const rows = Array.isArray(data) ? data : data.value;
    if (
      !Array.isArray(rows) ||
      rows.length > 20000 ||
      data["@odata.nextLink"] ||
      rows.some(
        (r) =>
          !r ||
          !text(r.deviceName) ||
          !text(r.softwareName) ||
          (r.cveId !== null && (!text(r.softwareVersion) || !cve(r.cveId))),
      )
    )
      throw Error();
    return { rows, modified: stat.mtimeMs };
  } catch (e) {
    return { rows: [], invalid: e.code !== "ENOENT" };
  } finally {
    await file?.close();
  }
}

export function reconcile(apps, updates, assessment, device = hostname()) {
  const index = new Map();
  const rows = apps.map((app) => ({ ...app, notices: [] }));
  for (const app of rows) {
    for (const name of new Set([key(app.name), key(app.id)].filter(Boolean))) {
      if (!index.has(name)) index.set(name, []);
      index.get(name).push(app);
    }
  }
  const seen = new Set();
  let unmatched = 0,
    reported = 0;
  function add(app, id, level, fix, source) {
    const fingerprint = JSON.stringify([
      app.name,
      app.version,
      id,
      source,
      fix,
      level,
    ]);
    if (seen.has(fingerprint)) return;
    seen.add(fingerprint);
    app.notices.push({ id, level: severity(level), fix, source });
  }
  for (const update of updates) {
    if (!text(update.title)) continue;
    for (const product of update.products) {
      const candidates = index.get(key(product)) || [];
      // The update feed describes a product, not an affected version range.
      if (candidates.length !== 1) continue;
      for (const id of update.cves.map(cve).filter(Boolean))
        add(
          candidates[0],
          id,
          update.severity,
          text(update.title),
          "Windows Update",
        );
    }
  }
  for (const r of assessment.rows) {
    if (
      key(r.deviceName).split(".")[0] !== key(device).split(".")[0] ||
      key(r.status) === "fixed" ||
      !cve(r.cveId)
    )
      continue;
    reported++;
    const product = key(r.softwareName);
    const maker = vendor(r.softwareVendor);
    const keys = [product];
    if (maker) keys.push(maker + " " + product, maker + "." + product);
    const candidates = [
      ...new Set(keys.flatMap((k) => index.get(k) || [])),
    ].filter(
      (a) =>
        text(a.version) &&
        key(a.version) === key(r.softwareVersion) &&
        (!text(r.softwareVendor) ||
          !text(a.publisher) ||
          vendor(a.publisher) === vendor(r.softwareVendor)),
    );
    if (candidates.length !== 1) {
      unmatched++;
      continue;
    }
    add(
      candidates[0],
      cve(r.cveId),
      r.vulnerabilitySeverityLevel,
      text(r.recommendedSecurityUpdate) || text(r.recommendedSecurityUpdateId),
      "Defender report",
    );
  }
  const score = (a) => ranks.indexOf(a.level);
  const order = (a, b) => score(b) - score(a) || a.id.localeCompare(b.id);
  for (const app of rows) app.notices.sort(order);
  rows.sort((a, b) => score(b.notices[0] || {}) - score(a.notices[0] || {}));
  return { apps: rows, unmatched, reported };
}
