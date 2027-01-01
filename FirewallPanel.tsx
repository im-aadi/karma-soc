import ipaddr from "ipaddr.js";
import React, { useState, useEffect, useRef } from "react";
import { ShieldCheck, ShieldBan, RefreshCw } from "./Glyphs";
type Rule = { ip: string; full: boolean; manual?: boolean };
type Action = "blacklist" | "block" | "unblock" | "trust" | "untrust";
type Change = { ip: string; action: Action; app?: string };
function key(ip: string) {
  try {
    return ip.includes(":")
      ? new URL("http://[" + ip + "]/").hostname.slice(1, -1)
      : ip;
  } catch {
    return ip;
  }
}
const labels = {
  blacklist: "Block permanently",
  block: "Block IP",
  unblock: "Unblock",
  trust: "Trust IP",
  untrust: "Remove trust",
};
const messages = {
  blacklist: "Permanent block added",
  block: "Block added",
  unblock: "Block removed",
  trust: "Trusted and excluded from auto-blocking",
  untrust: "Trust removed",
};
export function useFirewall(revision: number) {
  const [rules, setRules] = useState<Rule[]>();
  const [trusted, allow] = useState<string[]>([]);
  const [address, enter] = useState("");
  const [input, type] = useState("");
  const [change, ask] = useState<Change>();
  const [busy, setBusy] = useState(false);
  const [notice, message] = useState("");
  const locked = useRef(false);
  const trustedIP = (ip: string) => trusted.includes(key(ip));
  const rule = (ip: string) => rules?.find((r) => key(r.ip) === key(ip));
  async function request(target?: Change) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    message(
      target
        ? "Waiting for approval and verification…"
        : "Checking Windows Firewall…",
    );
    try {
      const res = await fetch("/firewall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          target
            ? { action: target.action, ip: target.ip }
            : { action: "list" },
        ),
      });
      const data = await res.json();
      if (data.rules) setRules(data.rules);
      if (data.trusted) allow(data.trusted);
      if (!res.ok) throw Error(data.error);
      if (target?.action === "trust") type("");
      if (target?.action === "blacklist") enter("");
      message(target ? messages[target.action] + " · " + target.ip : "");
    } catch (e) {
      message(
        e instanceof Error ? e.message : "Could not check firewall rules.",
      );
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }
  useEffect(() => {
    void request();
  }, [revision]);
  function button(action: Action, ip: string, app?: string) {
    const title =
      action === "trust" && rule(ip) ? "Trust & unblock" : labels[action];
    return (
      <button
        className="rulebtn"
        type="button"
        disabled={!rules || busy}
        onClick={() => ask({ ip, action, app })}
      >
        {title}
      </button>
    );
  }
  function control(ip: string, app?: string) {
    const found = rule(ip);
    if (found) return button("unblock", found.ip, app);
    return trustedIP(ip) ? (
      <span className="trusted-tag">Trusted</span>
    ) : (
      button("block", ip, app)
    );
  }
  function historyActions(ip: string) {
    const found = rule(ip);
    if (!rules) return <span>Rules unavailable</span>;
    return (
      <div className="rule-actions">
        {found ? (
          button("unblock", found.ip)
        ) : (
          <span className={trustedIP(ip) ? "trusted-tag" : ""}>
            {trustedIP(ip) ? "Trusted" : "Not blocked"}
          </span>
        )}
        {!found && !trustedIP(ip) && button("blacklist", ip)}
        {button(trustedIP(ip) ? "untrust" : "trust", ip)}
      </div>
    );
  }
  const refresh = (
    <button
      className="rulebtn"
      type="button"
      disabled={busy}
      onClick={() => request()}
    >
      <RefreshCw size={13} /> Refresh rules
    </button>
  );
  const feedback = (
    <>
      <div role="status" className="rule-status">
        {notice}
      </div>
      {change && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => ask(undefined)}
        >
          <h2>
            {labels[change.action]} · {change.ip}?
          </h2>
          {(change.action === "block" || change.action === "blacklist") && (
            <p>
              Block inbound and outbound traffic to this address for all apps
              and network profiles. This block survives restarts and stays in
              effect until removed. Other services using this IP may stop
              working.
            </p>
          )}
          {change.action === "unblock" && (
            <p>
              Remove only KARMA SOC’s rules for this IP. The address can be
              automatically blocked again. Choose Trust &amp; unblock to keep it
              exempt.
            </p>
          )}
          {change.action === "trust" && (
            <p>
              Remove any KARMA SOC block for this address and exclude it from
              automatic blocking for every app, even after a restart. Alerts
              continue. Only trust IPs you know, since other services can share
              the address.
            </p>
          )}
          {change.action === "untrust" && (
            <p>
              Make this IP eligible for automatic blocking again. Removing trust
              does not create a firewall rule.
            </p>
          )}
          {change.app && <p>Observed app · {change.app}</p>}
          <p>
            Other Windows Firewall policies still apply. Windows may ask for
            administrator approval.
          </p>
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
              {change.action === "trust" && rule(change.ip)
                ? "Trust & unblock"
                : labels[change.action]}
            </button>
          </section>
        </dialog>
      )}
    </>
  );
  const blockedRows = rules?.map((r) => (
    <div className="blockedrow" key={r.ip}>
      <code>{r.ip}</code>
      <span>
        {r.manual ? "Manual / " : ""}
        {r.full ? "Inbound + outbound" : "Incomplete rule pair"}
      </span>
      {control(r.ip)}
    </div>
  ));
  function submitBlock(e: React.FormEvent) {
    e.preventDefault();
    const ip = address.trim();
    if (
      !/^[a-f0-9:.]+$/i.test(ip) ||
      !(ipaddr.IPv4.isValidFourPartDecimal(ip) || ipaddr.IPv6.isValid(ip)) ||
      ipaddr.parse(ip).range() !== "unicast"
    ) {
      message(
        "Enter one public IPv4 or IPv6 address. Local addresses, ranges and hostnames are excluded.",
      );
      return;
    }
    if (trustedIP(ip)) {
      message("Remove this address from Trusted IPs before blocking it.");
      return;
    }
    if (rule(ip)) {
      message("This address is already in Blocked IPs.");
      return;
    }
    message("");
    ask({ action: "blacklist", ip: key(ip) });
  }
  const trustPanel = (
    <div className="ip-controls">
      <article className="firewall trusts blacklist">
        <section>
          <div>
            <h2>
              <ShieldBan size={20} /> Blocked IPs{" "}
              {rules && <span>· {rules.length}</span>}
            </h2>
            <p>
              Block an address even when disconnected. Rules apply to all apps
              until removed.
            </p>
          </div>
          {refresh}
        </section>
        <form onSubmit={submitBlock}>
          <label>
            <input
              aria-label="IP address to block"
              placeholder="Public IPv4 or IPv6 address"
              maxLength={45}
              autoComplete="off"
              required
              value={address}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          <button
            className="rulebtn"
            disabled={!rules || busy || !address.trim()}
          >
            Block permanently
          </button>
        </form>
        {blockedRows}
      </article>
      <article className="firewall trusts">
        <section>
          <div>
            <h2>
              <ShieldCheck size={20} /> Trusted IPs{" "}
              {rules && <span>· {trusted.length}</span>}
            </h2>
            <p>
              These addresses are exempt from auto-blocking across restarts.
              Alerts stay on.
            </p>
          </div>
        </section>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const ip = input.trim();
            if (!/^[a-f0-9:.]+$/i.test(ip) || !/[.:]/.test(ip)) {
              message("Enter one public IPv4 or IPv6 address.");
              return;
            }
            if (trustedIP(ip)) {
              message("This address is already trusted.");
              return;
            }
            ask({ ip, action: "trust" });
          }}
        >
          <label>
            <input
              aria-label="Trusted IP address"
              required
              maxLength={45}
              value={input}
              onChange={(e) => type(e.target.value)}
              placeholder="Public IPv4 or IPv6 address"
            />
          </label>
          <button
            className="rulebtn"
            disabled={!rules || busy || !input.trim()}
          >
            Add trusted IP
          </button>
        </form>
        {trusted.map((ip) => (
          <div key={ip} className="blockedrow">
            <code>{ip}</code>
            {button("untrust", ip)}
          </div>
        ))}
      </article>
      <div className="firewall rule-notice">{feedback}</div>
    </div>
  );
  const panel = (
    <div className="firewall">
      <section>
        <h2>Blocked IPs · {rules?.length ?? "—"}</h2>
        {refresh}
      </section>
      {feedback}
      {blockedRows}
      {rules?.length === 0 && !busy && <small>No KARMA SOC blocks</small>}
    </div>
  );
  return { control, panel, trustPanel, historyActions };
}
