import React, { useEffect, useState } from "react";
import { Layers, RefreshCw } from "./Glyphs";
import "./inventory.css";
type App = {
  name: string;
  publisher: string;
  version: string;
  source: string;
  update?: string;
  id?: string;
};
type Report = { time: number; warnings: string[]; apps: App[] };
type Finding = {
  app: string;
  advisory: string;
  severity: string;
  securityUpdate?: string;
};
const headers = {
  "X-Karma-Dashboard": "1",
  "Content-Type": "application/json",
};
export function AppUpdates() {
  const [report, set] = useState<Report>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [query, search] = useState(""),
    [only, filter] = useState(false),
    [findings, show] = useState<Finding[]>(),
    [problem, warn] = useState("");
  async function refresh(method: string, signal?: AbortSignal) {
    wait(true);
    fail("");
    try {
      const r = await fetch("/app-inventory", { method, headers, signal });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (data.running) {
        fail("An inventory is running. Refresh after it finishes.");
        return;
      }
      set(data.report);
    } catch {
      if (!signal?.aborted) fail("Inventory could not be loaded. Try again.");
    } finally {
      if (!signal?.aborted) wait(false);
    }
  }
  useEffect(() => {
    const c = new AbortController();
    void refresh("GET", c.signal);
    return () => c.abort();
  }, []);
  async function open(file: File) {
    warn("");
    show(undefined);
    try {
      if (file.size > 2000000) throw Error();
      const list = JSON.parse(await file.text());
      if (
        !Array.isArray(list) ||
        list.length > 2000 ||
        !list.every(
          (f) =>
            f &&
            typeof f.app === "string" &&
            typeof f.advisory === "string" &&
            typeof f.severity === "string" &&
            (!f.securityUpdate || typeof f.securityUpdate === "string"),
        )
      )
        throw Error();
      show(list);
    } catch {
      warn(
        "Choose a JSON array with app, advisory, severity and optional securityUpdate fields. Limit 2 MB and 2,000 entries.",
      );
    }
  }
  const apps = report?.apps || [];
  const matches = apps.filter(
    (a) =>
      (!only || a.update) &&
      [a.name, a.publisher, a.id]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <article className="inventory">
      <div className="health-bar">
        <h2>
          <Layers size={19} />
          Third-party apps
        </h2>
        <button
          className="rulebtn"
          disabled={busy}
          onClick={() => refresh("POST")}
        >
          <RefreshCw size={15} />
          {busy ? "Checking…" : "Check app updates"}
        </button>
      </div>
      <p>
        Windows and Store registrations with WinGet update data. Portable and
        unregistered apps may be missing. An available upgrade may include
        security fixes.
      </p>
      {error && <p role="alert">{error}</p>}
      {report && (
        <>
          <div className="inv-tools">
            <b>{apps.length} apps</b>
            <span>{new Date(report.time).toLocaleString()}</span>
            <input
              type="search"
              aria-label="Search installed apps"
              placeholder="App or publisher"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <button
              className="rulebtn"
              aria-pressed={only}
              onClick={() => filter(!only)}
            >
              {only
                ? "Show all"
                : apps.filter((a) => a.update).length + " upgrades"}
            </button>
          </div>
          {report.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          <div className="inv-scroll">
            <table>
              <thead>
                <tr>
                  <th>Application</th>
                  <th>Installed</th>
                  <th>Available</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((a, i) => (
                  <tr key={i}>
                    <td>
                      <b>{a.name}</b>
                      <div>{a.publisher || a.id}</div>
                    </td>
                    <td>{a.version || "Unknown"}</td>
                    <td>
                      {a.update ? (
                        <b className="inv-new">{a.update}</b>
                      ) : a.id ? (
                        "None listed"
                      ) : (
                        "Unknown"
                      )}
                    </td>
                    <td>{a.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!matches.length && <p>No matches</p>}
          </div>
        </>
      )}
      <div className="health-bar inv-import">
        <h3>Existing security advisories</h3>
        <label className="rulebtn">
          Open JSON report
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              if (f) void open(f);
              e.currentTarget.value = "";
            }}
          />
        </label>
      </div>
      <p>
        View a report you already have. Severity and security fixes come from
        the file. Reports stay in this tab and are never uploaded.
      </p>
      {problem && <p role="alert">{problem}</p>}
      {findings && (
        <>
          <button className="rulebtn" onClick={() => show(undefined)}>
            Close report
          </button>
          <div className="inv-scroll">
            <table>
              <thead>
                <tr>
                  <th>Application</th>
                  <th>Advisory</th>
                  <th>Severity</th>
                  <th>Security update</th>
                </tr>
              </thead>
              <tbody>
                {findings.map((f, i) => (
                  <tr key={i}>
                    <td>{f.app}</td>
                    <td>{f.advisory}</td>
                    <td data-risk={f.severity.toLowerCase()}>{f.severity}</td>
                    <td>{f.securityUpdate || "Not supplied"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </article>
  );
}
