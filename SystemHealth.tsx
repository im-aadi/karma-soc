import { AppUpdates } from "./AppUpdates";
import React, { useEffect, useState } from "react";
import { Activity, ShieldCheck, History, RefreshCw } from "./Glyphs";
import "./system-health.css";

type Log = {
  time: string;
  event: string;
  [key: string]: string | number | boolean;
};
type Report = {
  time: number;
  checks: { name: string; status: string; detail: string }[];
};
type Health = {
  time: number;
  lastPoll: number;
  services: Record<string, string>;
  channels: Record<string, boolean>;
  uptime: number;
  tray: boolean;
  watching: boolean;
  boot: boolean;
  heartbeat?: number;
  sample?: number;
  guard: string;
  unavailable?: boolean;
  health?: string;
  feed?: number;
  networkTime?: number;
  geo?: boolean;
  meter?: boolean;
  model: boolean;
  mapFeed?: number;
  running: boolean;
  report: Report | null;
  logs: Log[];
  recoveries: Log[];
  skipped: number;
  unreadable: boolean;
};
const stamp = (t: string | number) => new Date(t).toLocaleString();
const headers = {
  "X-Karma-Dashboard": "1",
  "Content-Type": "application/json",
};
const services: Record<string, string> = {
  WinDefend: "Microsoft Defender",
  MpsSvc: "Windows Firewall",
  BFE: "Base Filtering Engine",
  EventLog: "Windows Event Log",
  Schedule: "Task Scheduler",
  wuauserv: "Windows Update",
};
type Item = [string, string, string?];
function list(title: string, items: Item[]) {
  return (
    <article className="health-list">
      <h2>
        <Activity size={18} />
        {title}
      </h2>
      {items.map(([label, value, detail]) => (
        <div className="health-item" key={label}>
          <div>
            {label}
            {detail && <p>{detail}</p>}
          </div>
          <span data-value={value}>{value}</span>
        </div>
      ))}
    </article>
  );
}
function details(row: Log) {
  return Object.entries(row)
    .filter(([k]) => !["event", "time"].includes(k))
    .map(
      ([k, v]) =>
        k.replace(/([A-Z])/g, " $1").toLowerCase() +
        " " +
        v +
        (["sampleAge", "heartbeatAge", "duration"].includes(k) ? " ms" : ""),
    )
    .join(" · ");
}
export function SystemHealth() {
  const [data, set] = useState<Health>(),
    [offline, stale] = useState(false),
    [scanning, run] = useState(false),
    [error, fail] = useState("");
  const [history, toggle] = useState(false),
    [query, find] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function poll() {
      try {
        const res = await fetch("/system-health", {
          headers,
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(6000),
          ]),
        });
        if (!res.ok) throw Error();
        const next = await res.json();
        set(next);
        stale(false);
      } catch {
        if (!controller.signal.aborted) stale(true);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(poll, 3000);
      }
    }
    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);
  async function scan() {
    run(true);
    fail("");
    try {
      const res = await fetch("/system-health", {
        method: "POST",
        headers,
        body: "{}",
      });
      if (!res.ok) throw Error();
      const report = await res.json();
      set((prev) => (prev ? { ...prev, report, running: false } : prev));
    } catch {
      fail(
        "Check could not finish. Verify that the collector is running and try again.",
      );
    } finally {
      run(false);
    }
  }
  if (!data)
    return (
      <article role="status">
        {offline
          ? "Collector unavailable. Retrying…"
          : "Checking sensors and services…"}
      </article>
    );
  const d = data;
  const age = (t?: number) =>
    t
      ? Math.max(0, Math.round((d.time - t) / 1000)) + " s ago"
      : "No recent sample";
  const recent = (t: number | undefined, limit: number) =>
    !!t && d.time - t < limit;
  const flag = (value?: boolean) =>
    value === undefined ? "Unknown" : value ? "Online" : "Unavailable";
  const polled = recent(d.lastPoll, 40000);
  const net = recent(d.networkTime, 9000);
  const sensors: Item[] = [
    [
      "Boot sensor",
      !d.boot
        ? "Not installed"
        : d.unavailable
          ? d.health === "retrying"
            ? "Retrying"
            : "Unavailable"
          : "Online",
      age(d.sample),
    ],
    ["Network collector", flag(net), age(d.networkTime)],
    ["App bandwidth", flag(d.meter)],
    [
      "Traffic anomaly model",
      !net ? "Unknown" : d.model ? "Online" : "Learning",
    ],
    ["File monitor", flag(d.watching), "KARMA SOC watch folder"],
    ["IP location database", flag(d.geo)],
    ["Map threat feed", !net ? "Unknown" : flag(recent(d.mapFeed, 1800000))],
    ...["Security", "Defender", "Application", "System"].map((k): Item => [
      k + " log",
      polled ? flag(d.channels[k]) : "Unknown",
    ]),
  ];
  const processes: Item[] = [
    ["Desktop collector", "Running", Math.floor(d.uptime / 60) + " min uptime"],
    ["Notification tray", flag(d.tray)],
    [
      "Boot worker",
      !d.boot ? "Not installed" : flag(recent(d.heartbeat, 12000)),
      age(d.heartbeat),
    ],
    [
      "Automatic blocking",
      d.unavailable
        ? "Unavailable"
        : d.guard !== "on"
          ? "Off"
          : recent(d.feed, 600000)
            ? "On"
            : "Feed stale",
    ],
    ["Blocking threat feed", flag(recent(d.feed, 600000))],
    ...Object.entries(services).map(([id, name]): Item => [
      name,
      polled ? d.services[id] || "Unknown" : "Unknown",
      id === "wuauserv" ? "May stop when idle" : undefined,
    ]),
  ];
  const results = d.report?.checks || [];
  const busy = scanning || d.running;
  const logs = (history ? d.recoveries : d.logs).filter((r) =>
    (r.event + " " + details(r))
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="health-grid">
      <div className="health-strip" role="status">
        <b>
          {offline
            ? "Disconnected · Last known status"
            : "Live · " + new Date(d.time).toLocaleTimeString()}
        </b>
        <span>Windows poll · {age(d.lastPoll)}</span>
        <span>Boot heartbeat · {age(d.heartbeat)}</span>
      </div>
      <article className="health-scan">
        <div className="health-bar">
          <h2>
            <ShieldCheck size={20} />
            Device security check
          </h2>
          <button className="rulebtn" disabled={busy || offline} onClick={scan}>
            <RefreshCw size={15} />
            {busy ? "Checking…" : "Run device check"}
          </button>
        </div>
        <p>
          Read-only Windows checks for protection settings and pending security
          updates. Uses cached update data. No exploit testing or third-party
          app coverage.
        </p>
        {error && <p role="alert">{error}</p>}
        {d.report ? (
          <>
            <div className="health-summary">
              <span>{stamp(d.report.time)}</span>
              {["Pass", "Review", "Unknown"].map((status) => (
                <b key={status} data-value={status}>
                  {results.filter((c) => c.status === status).length} {status}
                </b>
              ))}
            </div>
            <div className="health-results">
              {[...results]
                .sort(
                  (a, b) =>
                    Number(a.status === "Pass") - Number(b.status === "Pass"),
                )
                .map((c) => (
                  <details key={c.name} open={c.status !== "Pass"}>
                    <summary>
                      {c.name} <span data-value={c.status}>{c.status}</span>
                    </summary>
                    <p>{c.detail}</p>
                  </details>
                ))}
            </div>
          </>
        ) : (
          <p>No saved result. Run a check to review this PC.</p>
        )}
      </article>
      <AppUpdates />
      <div className="health-pair" data-stale={offline}>
        {list("Sensors and data sources", sensors)}
        {list("Background services", processes)}
      </div>
      <article className="health-log">
        <div className="health-bar">
          <h2>
            <History size={18} />
            Sensor diagnostics
          </h2>
          <input
            type="search"
            aria-label="Filter diagnostic logs"
            value={query}
            onChange={(e) => find(e.target.value)}
            placeholder="Filter events or reasons"
          />
        </div>
        <div className="health-tabs">
          {["Diagnostic logs", "Recovery history"].map((name, i) => (
            <button
              key={name}
              className="rulebtn"
              aria-pressed={history === !!i}
              onClick={() => toggle(!!i)}
            >
              {name}
            </button>
          ))}
        </div>
        <p>
          Latest 200 records per view · Local time{" "}
          {d.unreadable ? "· Log unavailable or incomplete" : ""}
          {d.skipped ? " · " + d.skipped + " invalid records skipped" : ""}
        </p>
        <div className="health-scroll" key={String(history)}>
          {logs.map((row, i) => (
            <div key={row.time + i}>
              <time>{stamp(row.time)}</time>
              <b>{row.event.replaceAll("-", " ")}</b>
              <span>{details(row)}</span>
            </div>
          ))}
          {!logs.length && (
            <p>
              {query
                ? "No matching records"
                : history
                  ? "No recovery events recorded"
                  : "No diagnostic records available"}
            </p>
          )}
        </div>
      </article>
    </div>
  );
}
