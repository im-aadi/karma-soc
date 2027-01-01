import React, { useEffect, useState, useRef } from "react";
import { type Traffic, rate } from "./TrafficPanel";
import { AppPicker } from "./AppPicker";
import { AppWindow, Ban, RefreshCw, ShieldCheck } from "./Glyphs";
type Rule = { id: string; name: string; path: string; full: boolean };
type App = Traffic["apps"][number];
type Change = {
  id: string;
  name: string;
  path: string;
  action: "blockApp" | "restoreApp" | "blockInstalled";
};
export function Apps({ traffic }: { traffic?: Traffic }) {
  const [picking, setPicking] = useState(false);
  const [q, find] = useState("");
  const [only, filter] = useState(false);
  const [rules, setRules] = useState<Rule[]>();
  const [change, ask] = useState<Change>();
  const [notice, show] = useState("");
  const [busy, wait] = useState(false);
  const locked = useRef(false);
  async function request(target?: Change) {
    if (locked.current) return;
    locked.current = true;
    wait(true);
    show(
      target
        ? "Waiting for Windows approval and verification…"
        : "Checking app rules…",
    );
    try {
      const response = await fetch("/firewall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          target
            ? { action: target.action, id: target.id }
            : { action: "listApps" },
        ),
      });
      const data = await response.json();
      if (data.rules) setRules(data.rules);
      if (!response.ok) throw Error(data.error);
      if (target?.action === "blockInstalled") find("");
      show(
        target
          ? target.name +
              (target.action !== "restoreApp"
                ? " · Internet blocked"
                : " · KARMA SOC block removed")
          : "",
      );
    } catch (e) {
      show(e instanceof Error ? e.message : "Could not verify app rules.");
    } finally {
      locked.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    void request();
  }, []);
  const live = traffic?.apps || [];
  const blocked = new Map((rules || []).map((r) => [r.id, r]));
  const rows: App[] = [
    ...(rules || []).map(
      (r) =>
        live.find((a) => a.id === r.id) || {
          id: r.id,
          key: r.id,
          name: r.name,
          path: r.path,
          restriction: null,
          ips: [],
          pids: [],
          up: 0,
          down: 0,
        },
    ),
    ...(only ? [] : live.filter((a) => !a.id || !blocked.has(a.id))),
  ];
  const shown = rows.filter((a) =>
    [a.name, a.path, ...a.ips, ...a.pids]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <article className="apps">
      <section>
        <div>
          <h2>Network by app</h2>
          <small>
            {traffic?.active
              ? "Live TCP and UDP · Blocked apps first"
              : "Waiting for bandwidth data"}
          </small>
        </div>
        <div className="app-tools">
          <button
            className="rulebtn choose-app"
            disabled={busy || !rules}
            onClick={() => setPicking(true)}
          >
            <AppWindow size={16} />
            Choose app
          </button>
          <button
            className="rulebtn"
            aria-pressed={only}
            onClick={() => filter(!only)}
          >
            {only ? "Show all" : "Blocked"} · {rules?.length ?? "—"}
          </button>
          <button
            className="rulebtn"
            title="Refresh app rules"
            aria-label="Refresh app rules"
            disabled={busy}
            onClick={() => request()}
          >
            <RefreshCw size={15} />
          </button>
          <label>
            <input
              aria-label="Search app connections"
              placeholder="App, PID or IP"
              value={q}
              onChange={(e) => find(e.target.value)}
            />
          </label>
        </div>
      </section>
      <div className="app-notice" role="status">
        {notice}
      </div>
      <div className="appgrid heading">
        <span>APPLICATION</span>
        <span>DOWNLOAD</span>
        <span>UPLOAD</span>
        <span>REMOTE IP ADDRESSES</span>
        <span>INTERNET ACCESS</span>
      </div>
      <div className="applist">
        {shown.map((a) => {
          const rule = a.id ? blocked.get(a.id) : undefined;
          const online = a.pids.length > 0;
          const allowed = !!(a.id && a.path && (rule || !a.restriction));
          return (
            <div key={a.key} className="appgrid" data-blocked={!!rule}>
              <div>
                <b title={a.path || a.name}>{a.name}</b>
                <code>
                  {online
                    ? "PID " + a.pids.join(", ")
                    : "No current connection"}
                </code>
                {a.path && (
                  <details>
                    <summary>File path</summary>
                    <code>{a.path}</code>
                  </details>
                )}
              </div>
              <span>{online && traffic?.active ? rate(a.down) : "—"}</span>
              <span>{online && traffic?.active ? rate(a.up) : "—"}</span>
              <div>
                <code>{a.ips[0] || "—"}</code>
                {a.ips.length > 1 && (
                  <details>
                    <summary>+{a.ips.length - 1} more</summary>
                    {a.ips.slice(1).map((ip) => (
                      <code key={ip}>{ip}</code>
                    ))}
                  </details>
                )}
              </div>
              <div className="access">
                {rule && <code>{rule.full ? "Blocked" : "Partial rule"}</code>}
                {allowed ? (
                  <button
                    type="button"
                    className="rulebtn"
                    disabled={busy || !rules}
                    onClick={() =>
                      ask({
                        id: a.id!,
                        name: a.name,
                        path: a.path!,
                        action: rule ? "restoreApp" : "blockApp",
                      })
                    }
                  >
                    {rule ? <ShieldCheck size={14} /> : <Ban size={14} />}
                    {rule ? "Unblock" : "Block internet"}
                  </button>
                ) : (
                  <small>{a.restriction || "Path unavailable"}</small>
                )}
              </div>
            </div>
          );
        })}
        {!shown.length && (
          <p>
            {q
              ? "No matching apps"
              : only
                ? "No app blocks to show"
                : traffic
                  ? "No connections"
                  : "Waiting for connections"}
          </p>
        )}
      </div>
      <p>
        Windows Firewall applies each block to all processes using that exact
        file path. Local network connections may still appear.
      </p>
      {picking && (
        <AppPicker
          blocked={blocked}
          onClose={() => setPicking(false)}
          onSelect={({ id, name, path }) => {
            setPicking(false);
            ask({
              id,
              name,
              path,
              action: blocked.has(id) ? "restoreApp" : "blockInstalled",
            });
          }}
        />
      )}
      {change && (
        <dialog
          className="app-confirm"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => ask(undefined)}
        >
          <h2>
            {change.action !== "restoreApp" ? "Block internet for" : "Unblock"}{" "}
            {change.name}?
          </h2>
          <code>{change.path}</code>
          <p>
            {change.action !== "restoreApp"
              ? "This blocks inbound and outbound internet traffic on all network profiles until you unblock this executable. Other programs that use the same executable will also be affected."
              : "Remove only KARMA SOC’s app rules for this executable. IP blocks and other Windows Firewall rules still apply."}
          </p>
          <p>Windows will request administrator approval.</p>
          <section>
            <button className="rulebtn" onClick={() => ask(undefined)}>
              Cancel
            </button>
            <button
              className="resolve"
              onClick={() => {
                ask(undefined);
                void request(change);
              }}
            >
              {change.action !== "restoreApp" ? "Block internet" : "Unblock"}
            </button>
          </section>
        </dialog>
      )}
    </article>
  );
}
