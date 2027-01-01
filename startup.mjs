import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const directory = join(
  process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local"),
  "KarmaSOC",
);
const file = join(directory, "startup.cfg");
export function readSettings() {
  try {
    const [animation, sound, volume] = readFileSync(file, "utf8")
      .trim()
      .split("\n");
    if (
      !/^[01]$/.test(animation) ||
      !/^[01]$/.test(sound) ||
      !/^(100|[1-9]?\d)$/.test(volume)
    )
      throw Error("Invalid settings");
    return {
      animation: animation === "1",
      sound: sound === "1",
      volume: Number(volume),
    };
  } catch (e) {
    if (e.code === "ENOENT")
      return { animation: true, sound: true, volume: 100 };
    throw e;
  }
}
export async function startup(req, res, host) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  const send = (status, data) =>
    res.writeHead(status).end(JSON.stringify(data));
  if (req.headers.host !== host) return send(403, {});
  try {
    if (req.url === "/startup.wav" && req.method === "GET") {
      const clip = readFileSync(
        new URL("./packaging/sound/Karma-Startup.wav", import.meta.url),
      );
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader("Content-Type", "audio/wav");
      return res.end(clip);
    }
    if (req.headers["x-karma-dashboard"] !== "1") return send(403, {});
    if (req.method === "GET") return send(200, readSettings());
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + host ||
      req.headers["content-type"] !== "application/json"
    )
      return send(403, {});
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 256) return send(400, {});
    }
    let value;
    try {
      value = JSON.parse(body);
    } catch {
      return send(400, {});
    }
    const { animation, sound, volume } = value || {};
    if (
      typeof animation !== "boolean" ||
      typeof sound !== "boolean" ||
      !Number.isInteger(volume) ||
      volume < 0 ||
      volume > 100
    )
      return send(400, {});
    mkdirSync(directory, { recursive: true });
    writeFileSync(file + ".tmp", [+animation, +sound, volume].join("\n"));
    renameSync(file + ".tmp", file);
    return send(200, { animation, sound, volume });
  } catch {
    return send(500, {});
  }
}
