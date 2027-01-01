import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const command = readFileSync("meter.ps1", "utf8").replaceAll(
  "$PSScriptRoot",
  "$PWD",
);
execFileSync(
  process.env.SystemRoot +
    "\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
  ["-NoProfile", "-Command", command],
  { stdio: "inherit" },
);
