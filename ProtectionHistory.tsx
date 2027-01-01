import { useFirewall } from "./FirewallPanel";
import React, { useEffect, useState } from "react";
import { Search, Download, ShieldCheck, History } from "./Glyphs";
type Entry = {
  time: number;
  ip: string;
  reason: string;
  apps: { name: string | null; pid: number | null; protocols: string[] }[];
};
export function ProtectionHistory({ revision }: { revision: number }) {
  const firewall = useFirewall(revision);
  const [records, setRecords] = useState<Entry[]>();
  const [error, failed] = useState(false);
  const [search, find] = useState("");
  const [limit, more] = useState(25);
  const [days, range] = useState(0);
  useEffect(() => {
    let disposed = false,
      timer: number;
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/protection-history", {
          headers: { "X-Karma-Dashboard": "1" },
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) throw Error();
        const rows = await res.json();
        if (!disposed) {
          setRecords(rows);
          failed(false);
        }
      } catch {
        if (!disposed) failed(true);
      } finally {
        if (!disposed) timer = window.setTimeout(load, 5000);
      }
    }
    load();
    return () => {
      disposed = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);
  const cutoff = days ? Date.now() - days * 86400000 : 0;
  const rows = (records || []).filter(
    (r) =>
      r.time >= cutoff &&
      [
        r.ip,
        r.reason,
        ...r.apps.flatMap((a) => [a.name, a.pid, ...a.protocols]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  function download() {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            rows.map((r) => ({ ...r, time: new Date(r.time).toISOString() })),
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "karma-protection-history.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return (
    <>
      {firewall.trustPanel}
      <article className="history">
        <section>
          <div>
            <h2>Automatic blocks {records && <span>· {rows.length}</span>}</h2>
            <p>
              Confirmed blocks stay here after an IP is unblocked. Times are
              local.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label>
              <Search size={15} />
              <input
                placeholder="Search IP, app or reason"
                aria-label="Search protection history"
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  more(25);
                }}
              />
            </label>
            <select
              aria-label="History period"
              value={days}
              onChange={(e) => {
                range(+e.target.value);
                more(25);
              }}
            >
              <option value={0}>All time</option>
              <option value={1}>Last 24 hours</option>
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
            </select>
            <button
              className="rulebtn"
              disabled={!rows.length}
              onClick={download}
            >
              <Download size={15} /> Export
            </button>
          </div>
        </section>
        {error && <p role="alert">History could not be refreshed. Retrying…</p>}
        {!records && !error && <p>Loading automatic blocks…</p>}
        {records && rows.length === 0 && !error && (
          <div className="history-empty">
            {records.length ? <History /> : <ShieldCheck />}
            <h2>
              {records.length
                ? "No matching blocks"
                : "No automatic blocks recorded"}
            </h2>
            <p>
              {records.length
                ? "Try a different search or date range."
                : "When KARMA SOC blocks a connection, its IP, app, time and reason will appear here."}
            </p>
          </div>
        )}
        {rows.length > 0 && (
          <table>
            <thead>
              <tr>
                {[
                  "Blocked at",
                  "Remote IP",
                  "Application",
                  "Reason",
                  "Actions",
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((r) => (
                <tr key={r.ip + "-" + r.time}>
                  <td data-label="Blocked at">
                    <time dateTime={new Date(r.time).toISOString()}>
                      {new Date(r.time).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                      <code>
                        {new Date(r.time).toLocaleTimeString("en-GB")}
                      </code>
                    </time>
                  </td>
                  <td data-label="Remote IP">
                    <code>{r.ip}</code>
                  </td>
                  <td data-label="Application">
                    {r.apps.length
                      ? r.apps.map((a, i) => (
                          <div key={i}>
                            <b>{a.name || "App unavailable"}</b>
                            <code>
                              {[
                                a.pid != null ? "PID " + a.pid : "",
                                ...a.protocols,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </code>
                          </div>
                        ))
                      : "App not recorded"}
                  </td>
                  <td data-label="Reason">{r.reason}</td>
                  <td data-label="Actions">{firewall.historyActions(r.ip)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {rows.length > limit && (
          <button className="more" onClick={() => more(limit + 25)}>
            Show more
          </button>
        )}
      </article>
    </>
  );
}
