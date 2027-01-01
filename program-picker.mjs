import { readFileSync, realpathSync, statSync } from "node:fs";
import { win32 } from "node:path";
import { appIdentity, pathId } from "./app-rules.mjs";
const scan = readFileSync(
  new URL("./installed-apps.ps1", import.meta.url),
  "utf8",
);
const browse = String.raw`
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
[Windows.Forms.Application]::EnableVisualStyles()
$picker=New-Object Windows.Forms.OpenFileDialog
$picker.Title='KARMA SOC - Choose an application'
$picker.Filter='Windows applications (*.exe)|*.exe'
$picker.CheckFileExists=$true
$picker.Multiselect=$false
$picker.InitialDirectory=$env:ProgramFiles
try{
 if($picker.ShowDialog() -eq [Windows.Forms.DialogResult]::OK){
  @{path=$picker.FileName;name=[IO.Path]::GetFileNameWithoutExtension($picker.FileName)}|ConvertTo-Json -Compress
 }
}finally{$picker.Dispose()}
`;
export function executable(candidate) {
  try {
    if (!pathId(candidate.path)) return null;
    const path = realpathSync.native(candidate.path);
    const { id, restriction } = appIdentity(path);
    if (!id || !statSync(path).isFile()) return null;
    return {
      id,
      path,
      restriction,
      name: String(candidate.name || win32.basename(path, ".exe")).slice(
        0,
        200,
      ),
    };
  } catch {
    return null;
  }
}
const known = new Map();
let scanning,
  choosing = false;
export function selectedProgram(id) {
  const selected = known.get(id);
  if (!selected || Date.now() - selected.time > 900000) return null;
  const current = executable(selected.app);
  return current?.id === id && !current.restriction ? current : null;
}
export async function discoverApps(action, shell, reply) {
  const manual = action === "browseApp";
  if (manual && choosing)
    return reply(409, { error: "The file picker is already open." });
  if (manual) choosing = true;
  try {
    let result;
    if (manual) result = await shell(browse);
    else {
      scanning ??= shell(scan).finally(() => {
        scanning = null;
      });
      result = await scanning;
    }
    const apps = new Map();
    for (const line of result.stdout.trim().split(/\r?\n/).filter(Boolean)) {
      const app = executable(JSON.parse(line));
      if (app && !apps.has(app.id)) apps.set(app.id, app);
    }
    if (manual && result.stdout.trim() && !apps.size)
      return reply(400, { error: "Select an accessible local .exe file." });
    for (const [id, entry] of known)
      if (Date.now() - entry.time > 900000) known.delete(id);
    for (const [id, app] of apps) known.set(id, { app, time: Date.now() });
    return reply(200, {
      apps: [...apps.values()].sort((a, b) => a.name.localeCompare(b.name)),
    });
  } catch {
    return reply(500, {
      error: manual
        ? "Windows could not open the executable picker."
        : "Unable to list installed apps. You can still browse for an executable.",
    });
  } finally {
    if (manual) choosing = false;
  }
}
