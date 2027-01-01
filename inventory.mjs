import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const run = promisify(execFile);
const script = readFileSync(
  new URL("./inventory.ps1", import.meta.url),
  "utf8",
);
export function catalog(text) {
  const rows = [];
  for (const m of text.matchAll(
    /^\(\d+\/\d+\) (.+) \[([^\]\r\n]+)\]\r?\n([\s\S]*?)(?=^\(\d+\/\d+\) |(?![\s\S]))/gm,
  )) {
    const [, name, id, info] = m;
    const field = (key) =>
      info.match(new RegExp("^" + key + ": (.+)$", "m"))?.[1]?.trim() || "";
    rows.push({
      name,
      id,
      publisher: field("Publisher"),
      version: field("Version"),
      localId: field("Package Family Name") || field("Local Identifier"),
      update: info.match(/^\s+winget \[([^\]]+)\]/m)?.[1] || "",
      source: "WinGet",
    });
  }
  return rows;
}
const norm = (v) =>
  String(v || "")
    .toLowerCase()
    .trim();
export function merge(rows) {
  const seen = new Set(),
    apps = [];
  for (const r of rows) {
    if (
      !r.name ||
      /^microsoft(?:[.\s]|$)/i.test(r.publisher) ||
      /^microsoft(?:[.\s]|$)/i.test(r.id || r.name) ||
      /^KARMA SOC Desktop$/i.test(r.name)
    )
      continue;
    const keys = [norm(r.name) + "|" + norm(r.version)];
    if (r.localId) keys.push("id:" + norm(r.localId) + "|" + norm(r.version));
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    const { localId, ...app } = r;
    apps.push(app);
  }
  return apps.sort(
    (a, b) =>
      Number(!!b.update) - Number(!!a.update) || a.name.localeCompare(b.name),
  );
}
export async function inventory() {
  const options = { windowsHide: true, timeout: 55000, maxBuffer: 8000000 };
  const [local, packages] = await Promise.allSettled([
    run(
      join(
        process.env.SystemRoot,
        "System32/WindowsPowerShell/v1.0/powershell.exe",
      ),
      [
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        Buffer.from(script, "utf16le").toString("base64"),
      ],
      options,
    ),
    run(
      join(process.env.LOCALAPPDATA, "Microsoft/WindowsApps/winget.exe"),
      [
        "list",
        "--source",
        "winget",
        "--details",
        "--disable-interactivity",
        "--output-locale",
        "en-US",
      ],
      options,
    ),
  ]);
  const native =
    local.status === "fulfilled"
      ? local.value.stdout
          .trim()
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => JSON.parse(line))
      : [];
  const known =
    packages.status === "fulfilled" ? catalog(packages.value.stdout) : [];
  if (!native.length && !known.length) throw Error("No inventory");
  const warnings = native.filter((r) => r.warning).map((r) => r.warning);
  if (!native.length) warnings.push("Windows inventory unavailable.");
  if (!known.length)
    warnings.push("WinGet catalog unavailable. Update status is unknown.");
  return { time: Date.now(), warnings, apps: merge([...known, ...native]) };
}
export function inventoryAPI(db, host) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS app_inventory (id INTEGER PRIMARY KEY, report TEXT)",
  );
  let running = false;
  return async (req, res) => {
    const reply = (code, data) =>
      res
        .writeHead(code, {
          "Cache-Control": "no-store",
          "Content-Type": "application/json",
        })
        .end(JSON.stringify(data));
    if (req.headers.host !== host || req.headers["x-karma-dashboard"] !== "1")
      return reply(403, {});
    if (req.method === "GET")
      return reply(200, {
        running,
        report: JSON.parse(
          db.prepare("SELECT report FROM app_inventory WHERE id=1").get()
            ?.report || "null",
        ),
      });
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "application/json"
    )
      return reply(403, {});
    if (running) return reply(409, {});
    running = true;
    try {
      const report = await inventory();
      db.prepare("INSERT OR REPLACE INTO app_inventory VALUES(1,?)").run(
        JSON.stringify(report),
      );
      return reply(200, { report, running: false });
    } catch {
      return reply(503, {});
    } finally {
      running = false;
    }
  };
}
