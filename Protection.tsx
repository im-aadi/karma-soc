import React, { useState, useEffect, useRef } from "react";
import { Bell, ShieldCheck, X } from "./Glyphs";
export type Guard = {
  state: "off" | "starting" | "on";
  revision: number;
  boot?: boolean;
  updated?: number;
  unavailable?: boolean;
  health?: string;
  pending?: string;
};
type Alert = {
  id: number;
  title: string;
  source: string;
  time: number;
  level: string;
  done: number;
};
export function Protection({
  guard,
  updated,
  events,
  review,
}: {
  guard?: Guard;
  updated?: number;
  events: Alert[];
  review: () => void;
}) {
  const [confirm, show] = useState(false);
  const [busy, wait] = useState(false);
  const [error, report] = useState("");
  const [desktop, setDesktop] = useState(
    () =>
      localStorage.getItem("karma-notify") === "yes" &&
      "Notification" in window &&
      Notification.permission === "granted",
  );
  const [banner, notify] = useState<Alert[]>([]);
  const cursor = useRef(0);
  const since = useRef(Date.now());
  const active = guard?.state === "on";
  if (guard?.boot) updated = guard.updated;
  const fresh = updated && Date.now() - updated < 600000;
  useEffect(() => {
    const next = events.filter(
      (e) =>
        e.id > cursor.current &&
        e.time >= since.current &&
        !e.done &&
        e.level !== "Info",
    );
    cursor.current = Math.max(cursor.current, ...events.map((e) => e.id));
    if (!next.length) return;
    notify((prev) => [...next, ...prev].slice(0, 1000));
    if (desktop && "Notification" in window) {
      try {
        const lead = next[0];
        const n = new Notification("KARMA SOC / " + lead.level, {
          body:
            lead.title +
            " · " +
            lead.source +
            (next.length > 1 ? " + " + (next.length - 1) + " more" : ""),
          tag: "karma-" + lead.id,
        });
        n.onclick = () => {
          window.focus();
          review();
          n.close();
        };
      } catch {
        report("Desktop delivery unavailable. Dashboard alerts remain active.");
      }
    }
  }, [events]);
  useEffect(() => {
    if (guard?.boot && !guard.unavailable)
      notify((prev) =>
        prev.filter((e) => e.title !== "Boot sensor unavailable"),
      );
  }, [guard?.boot, guard?.unavailable]);
  async function toggleDesktop() {
    report("");
    if (!desktop) {
      try {
        if (
          !("Notification" in window) ||
          (await Notification.requestPermission()) !== "granted"
        )
          throw Error();
        new Notification("KARMA SOC", {
          body: "Browser alerts enabled while this dashboard is open.",
        });
      } catch {
        report(
          "Allow notifications in your browser and Windows settings. Dashboard alerts remain active.",
        );
        return;
      }
    }
    localStorage.setItem("karma-notify", desktop ? "no" : "yes");
    setDesktop(!desktop);
  }
  async function change(enable: boolean) {
    show(false);
    wait(true);
    report("");
    try {
      const res = await fetch("/firewall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: enable ? "enable" : "disable" }),
      });
      const data = await res.json();
      if (!res.ok) report(data.error);
    } catch {
      report("Cannot reach the local agent.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <section className="protection">
        <div>
          <b>
            <ShieldCheck size={17} /> Auto-block ·{" "}
            {!guard
              ? "Connecting"
              : guard.unavailable
                ? guard.health === "retrying"
                  ? "Sensor reconnecting"
                  : "Sensor unavailable"
                : guard.state === "starting"
                  ? "Waiting for Windows"
                  : active
                    ? fresh
                      ? "On"
                      : "Paused · feed unavailable"
                    : "Off"}
          </b>
          <small>
            {guard?.pending
              ? "Blocking " + guard.pending
              : guard?.boot
                ? "Boot protection / Windows tray alerts"
                : "Feodo Tracker matches only"}
          </small>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            className="rulebtn"
            disabled={busy || !guard || guard.unavailable}
            onClick={() =>
              guard?.state === "off" ? show(true) : change(false)
            }
          >
            {guard?.state === "starting"
              ? "Cancel"
              : active
                ? "Disable auto-block"
                : "Enable auto-block"}
          </button>
          <button
            className="rulebtn"
            aria-pressed={desktop}
            onClick={toggleDesktop}
          >
            <Bell size={14} /> Browser alerts · {desktop ? "On" : "Off"}
          </button>
        </div>
        {error && <div role="status">{error}</div>}
      </section>
      {confirm && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => show(false)}
        >
          <h2>Enable automatic blocking?</h2>
          <p>
            {guard?.boot
              ? "Windows approval enables protection across restarts."
              : "Approve Windows once for this server session."}{" "}
            A live public IP on the Feodo Tracker botnet list will be blocked
            for every app, inbound and outbound. Shared services may be
            affected.
          </p>
          <p>
            Port warnings and AI anomalies stay review-only. Blocks survive
            restart. Remove them under Blocked IPs. Disabling stops new blocks
            and leaves existing rules in place.
          </p>
          <section>
            <button className="rulebtn" onClick={() => show(false)}>
              Cancel
            </button>
            <button className="resolve" onClick={() => change(true)}>
              {guard?.boot ? "Enable at startup" : "Enable for session"}
            </button>
          </section>
        </dialog>
      )}
      {banner.length > 0 && (
        <aside className="alarm" role="alert">
          <button
            onClick={() => {
              notify([]);
              review();
            }}
          >
            <b>
              {banner[0].level} · {banner[0].title}
            </b>
            <br />
            {banner[0].source} · Review {banner.length} new alert
            {banner.length === 1 ? "" : "s"}
          </button>
          <button aria-label="Dismiss alerts" onClick={() => notify([])}>
            <X size={17} />
          </button>
        </aside>
      )}
    </>
  );
}
