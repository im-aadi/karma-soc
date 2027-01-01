import React, { useEffect, useState } from "react";
import { Layers, RefreshCw } from "./Glyphs";
import "./inventory.css";
type Notice = { id: string; level: string; fix: string; source: string };
type App = {
  notices?: Notice[];
  name: string;
  publisher: string;
  version: string;
  source: string;
  update?: string;
  id?: string;
};
type Report = {
  schema?: number;
  assessmentTime?: number;
  reported?: number;
  time: number;
  warnings: string[];
  apps: App[];
};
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
    [risk, setRisk] = useState(""),
    [only, filter] = useState(false),
    [findings, show] = useState<Finding[]>(),
    [problem, warn] = useState("");
  async function refresh(method: string, signal?: AbortSignal) {
    wait(true);
    fail("");
    try {
      const request = (method: string) =>
        fetch("/app-inventory", { method, headers, signal });
      let response = await request(method);
      for (let attempt = 0; attempt < 40; attempt++) {
        if (!response.ok && response.status !== 409) throw Error();
        const data = await response.json();
        if (signal?.aborted) return;
        if (data.running || response.status === 409) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          if (signal?.aborted) return;
          response = await request("GET");
          continue;
        }
        if (data.report) set(data.report);
        if (
          method === "GET" &&
          (data.report?.schema !== 2 ||
            Date.now() - data.report.time > 6 * 3600000)
        ) {
          method = "POST";
          response = await request(method);
          continue;
        }
        return;
      }
      throw Error();
    } catch {
      if (!signal?.aborted) fail("Inventory could not be loaded. Try again.");
    } finally {
      if (!signal?.aborted) wait(false);
    }
  }
  useEffect(() => {
    const c = new AbortController();
    void refresh("GET", c.signal);
    const timer = window.setInterval(
      () => void refresh("POST", c.signal),
      6 * 3600000,
    );
    return () => {
      c.abort();
      window.clearInterval(timer);
    };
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
  const notices = apps.flatMap((a) => a.notices ?? []);
  const ids = new Set(notices.map((n) => n.id));
  const levels = [
    "Critical",
    "High",
    "Important",
    "Medium",
    "Moderate",
    "Low",
    "Unknown",
  ];
  const matches = apps
    .map((a) =>
      risk && risk !== "all"
        ? { ...a, notices: a.notices?.filter((n) => n.level === risk) }
        : a,
    )
    .filter(
      (a) =>
        (!only || a.update) &&
        (!risk || a.notices?.some((n) => risk === "all" || n.level === risk)) &&
        [
          a.name,
          a.publisher,
          a.id,
          a.version,
          ...(a.notices ?? []).flatMap((n) => [n.id, n.fix, n.level]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  return (
    <article className="inventory">
      <div className="health-bar">
        <h2>
          <Layers size={19} />
          Third-party app security
        </h2>
        <button
          className="rulebtn"
          disabled={busy}
          onClick={() => refresh("POST")}
        >
          <RefreshCw size={15} />
          {busy ? "Checking…" : "Refresh apps"}
        </button>
      </div>
      <p>
        Refreshes every six hours while System Health is open. Windows Update
        provides patch-level CVEs and severity where available. Defender reports
        list findings by installed version. WinGet upgrades are separate.
        Missing notices do not establish that an app is safe.
      </p>
      {error && <p role="alert">{error}</p>}
      {report && (
        <>
          <div className="inv-summary">
            <span>
              <strong>{ids.size}</strong> distinct CVEs
            </span>
            <span>
              <strong>{apps.filter((a) => a.notices?.length).length}</strong>{" "}
              apps with notices
            </span>
            <span>
              <strong>{apps.filter((a) => !a.notices?.length).length}</strong>{" "}
              unassessed
            </span>
          </div>
          <div className="inv-tools">
            <b>{apps.length} apps</b>
            <span>{new Date(report.time).toLocaleString()}</span>
            <input
              type="search"
              aria-label="Search installed apps"
              placeholder="App, CVE or update"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Filter advisories"
              value={risk}
              onChange={(e) => setRisk(e.target.value)}
            >
              <option value="">All apps</option>
              <option value="all">With CVEs</option>
              {levels.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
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
          <details className="inv-coverage">
            <summary>
              {report.assessmentTime
                ? "Defender report modified " +
                  new Date(report.assessmentTime).toLocaleString() +
                  " · " +
                  report.reported +
                  " local records"
                : "No Defender report · How to extend coverage"}
            </summary>
            <p>
              Windows Update covers only products in its local cache. For
              additional coverage, save a full Defender for Endpoint JSON
              assessment to{" "}
              <code>{String.raw`%LOCALAPPDATA%\KarmaSOC\assessment.json`}</code>{" "}
              and refresh. Replace old reports regularly. Portable apps may be
              absent.
            </p>
          </details>
          {report.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          <div className="inv-scroll">
            <table>
              <thead>
                <tr>
                  <th>Application</th>
                  <th>Installed</th>
                  <th>WinGet</th>
                  <th>CVEs and security updates</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((a, i) => (
                  <tr key={[a.name, a.version, a.id, i].join("|")}>
                    <td>
                      <b>{a.name}</b>
                      <div>
                        {a.publisher || a.id} · {a.source}
                      </div>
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
                    <td>
                      {a.notices?.length ? (
                        <details className="inv-notices">
                          <summary>
                            <strong
                              data-risk={a.notices[0].level.toLowerCase()}
                            >
                              {a.notices[0].level}
                            </strong>{" "}
                            · {a.notices[0].id}
                            {a.notices.length > 1
                              ? " +" + (a.notices.length - 1)
                              : ""}
                          </summary>
                          {a.notices.map((n, j) => (
                            <div key={j}>
                              <b>{n.id}</b>{" "}
                              <strong data-risk={n.level.toLowerCase()}>
                                {n.level}
                              </strong>
                              <div>
                                {n.source}
                                {n.source === "Windows Update"
                                  ? " · patch severity"
                                  : ""}
                              </div>
                              <div className="inv-new">
                                {n.fix || "No security update specified"}
                              </div>
                            </div>
                          ))}
                        </details>
                      ) : (
                        "Unassessed"
                      )}
                    </td>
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
