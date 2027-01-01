import { SystemHealth } from "./SystemHealth";
import { ProtectionHistory } from "./ProtectionHistory";
import { StartupSettings } from "./StartupSettings";
import { History, Settings } from "./Glyphs";
import { Protection, type Guard } from "./Protection";
import { useOrigin } from "./MapRoutes";
import { WorldMap, project } from "./WorldMap";
import { Apps } from "./AppPanel";
import { Network, type Traffic } from "./TrafficPanel";
import { SignalField } from "./SignalField";
import { Pause, Play } from "./Glyphs";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { animate, stagger } from "animejs";
import {
  LayoutGrid,
  Layers,
  Radio,
  Database,
  Clock3,
  Activity,
  TriangleAlert,
  ShieldAlert,
  CheckCircle2,
  Download,
  Search,
  ChevronRight,
  X,
} from "./Glyphs";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { NumberTicker } from "./ticker";
const owl = new URL("./karma.svg", import.meta.url).href;
const favicon = document.querySelector<HTMLLinkElement>("#karma-icon");
if (favicon) favicon.href = owl;
import "./style.css";
import "./layout.css";
type Row = {
  id: number;
  time: number;
  title: string;
  detail: string;
  source: string;
  level: string;
  done: number;
};
const colors: Record<string, string> = {
  Critical: "#ffffff",
  High: "#d2d9e2",
  Medium: "#97a4b6",
  Info: "#50e3cc",
};
const clock = (t: number) => new Date(t).toLocaleTimeString("en-GB");
function Counter({ still, value }: { still: boolean; value: number }) {
  return still ? (
    <span>{value.toLocaleString()}</span>
  ) : (
    <NumberTicker value={value} />
  );
}
function App() {
  const mapSource = useOrigin(project);
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    media.addEventListener("change", sync);
    sync();
    return () => media.removeEventListener("change", sync);
  }, []);
  const [paused, pause] = useState(localStorage.getItem("karma-still") === "1");
  const still = paused || !!reduced;
  const [channels, sources] = useState<Record<string, boolean>>({}),
    [poll, checked] = useState(0),
    [pulse, update] = useState<{
      network?: Traffic;
      guard?: Guard;
      cpu: number;
      ram: number;
      time: number;
    }>(),
    [live, receive] = useState<Row[]>([]),
    [ws, connect] = useState<WebSocket>(),
    [status, info] = useState("Connecting…");
  const [tab, nav] = useState("Overview"),
    [level, filter] = useState("All severities"),
    [query, search] = useState(""),
    [selected, open] = useState<Row>(),
    [hours, range] = useState(24),
    [limit, more] = useState(8);
  useEffect(() => {
    let retry: number;
    function start() {
      const socket = new WebSocket("ws://" + location.host);
      socket.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (!data.events) {
          update(data);
          return;
        }
        sources(data.channels || {});
        checked(data.lastPoll);
        receive(data.events);
        info(data.device + " · " + data.status);
        connect(socket);
      };
      socket.onclose = () => {
        update(undefined);
        connect(undefined);
        info("Collector disconnected");
        retry = window.setTimeout(start, 3000);
      };
    }
    start();
    return () => clearTimeout(retry);
  }, []);
  useEffect(() => {
    if (still) return;
    const entrance = animate("main>.hero,main>.feeds,main article", {
      opacity: [0, 1],
      y: [15, 0],
      delay: stagger(55),
      duration: 420,
    });
    return () => {
      entrance.revert();
    };
  }, [tab, still]);
  const historyTab = tab === "Protection History";
  const now = Date.now(),
    step = hours * 150000;
  const data = live.filter((r) => r.time > now - step * 24);
  const active = data.filter((r) => !r.done && r.level !== "Info");
  const shown = (tab === "Open alerts" ? active : data).filter(
    (r) =>
      (level === "All severities" || r.level === level) &&
      [r.title, r.detail, r.source, r.level]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const graph = Array.from({ length: 24 }, (_, i) => {
    const t = now - (24 - i) * step;
    const bucket = data.filter((r) => r.time > t && r.time <= t + step);
    return {
      time: clock(t).slice(0, 5),
      Events: bucket.length,
      metrics: [
        bucket.length,
        bucket.filter((r) => !r.done && r.level !== "Info").length,
        bucket.filter((r) => !r.done && r.level === "Critical").length,
        bucket.filter((r) => r.done && r.level !== "Info").length,
      ],
      Alerts: bucket.filter((r) => r.level !== "Info").length,
    };
  });
  let offset = 0;
  const slices = Object.entries(colors).map(([key, c]) => {
    const count = data.filter((r) => r.level === key).length;
    const start = offset;
    offset += (100 * count) / (data.length || 1);
    return { key, c, count, arc: c + " " + start + "% " + offset + "%" };
  });
  return (
    <>
      <header>
        <div className="brand" role="img" aria-label="KARMA SOC">
          <img src={owl} alt="" />
          <svg className="wordmark" viewBox="0 0 108 18" aria-hidden="true">
            <path
              fill="currentColor"
              fillRule="evenodd"
              d="M0 0H4V7L12 0H18L8 9L18 18H12L4 11V18H0ZM18 18L26 0H31L39 18H34L32 14H25L23 18ZM26 10H31L28.5 4ZM42 0H55L59 4V9L55 12L60 18H54L48 10H46V18H42ZM46 4V8H54V4ZM63 18V0H67L74 9L81 0H85V18H81V7L74 16L67 7V18ZM87 18L95 0H100L108 18H103L101 14H94L92 18ZM95 10H100L97.5 4Z"
            />
          </svg>
          <b>SOC</b>
        </div>
        <nav>
          {[
            "Overview",
            "Open alerts",
            "Event log",
            "Protection History",
            "System Health",
            "Settings",
          ].map((t, i) => {
            const Symbol = [
              LayoutGrid,
              ShieldAlert,
              Layers,
              History,
              Activity,
              Settings,
            ][i];
            return (
              <button
                key={t}
                className={tab === t ? "on" : ""}
                onClick={() => {
                  nav(t);
                  filter("All severities");
                  search("");
                  more(8);
                }}
              >
                <Symbol size={16} />
                {t}
              </button>
            );
          })}
        </nav>
        <div className="telemetry">
          <Database size={15} />
          {ws ? "Local agent" : "Offline"}{" "}
          {pulse && (
            <>
              {" "}
              <span>CPU {pulse.cpu}%</span>
              <span>RAM {pulse.ram}%</span>
            </>
          )}
        </div>
      </header>
      <main className={still ? "still" : ""}>
        <section className={tab === "Overview" ? "hero" : "compact"}>
          {tab === "Overview" && (
            <>
              <SignalField still={still} />
              {!reduced && (
                <button
                  className="motion-toggle"
                  aria-label={paused ? "Enable motion" : "Pause motion"}
                  onClick={() => {
                    localStorage.setItem("karma-still", paused ? "0" : "1");
                    pause(!paused);
                  }}
                >
                  {paused ? <Play size={14} /> : <Pause size={14} />}
                </button>
              )}
            </>
          )}
          <div>
            <h1>{tab === "Overview" ? "Security overview" : tab}</h1>
            <small>
              <Radio size={15} />
              {status}
            </small>
          </div>
          {!historyTab && tab !== "System Health" && tab !== "Settings" && (
            <div className="flex gap-3">
              <div className="source">
                <Clock3 size={15} />
                <select
                  aria-label="Time range"
                  value={hours}
                  onChange={(e) => range(+e.target.value)}
                >
                  {[1, 6, 24].map((h) => (
                    <option key={h} value={h}>
                      Last {h}h
                    </option>
                  ))}
                </select>
              </div>
              <a
                download="karma-events.json"
                href={
                  "data:application/json;charset=utf-8," +
                  encodeURIComponent(
                    JSON.stringify(
                      { generatedAt: new Date(), events: shown },
                      null,
                      2,
                    ),
                  )
                }
              >
                <Download size={16} /> Export
              </a>
            </div>
          )}
        </section>
        <Protection
          guard={pulse?.guard}
          updated={pulse?.network?.world?.updated}
          events={live}
          review={() => {
            nav("Open alerts");
            filter("All severities");
            search("");
            more(8);
            window.scrollTo(0, 0);
          }}
        />
        {tab === "System Health" ? (
          <SystemHealth />
        ) : tab === "Settings" ? (
          <StartupSettings />
        ) : historyTab ? (
          <ProtectionHistory revision={pulse?.guard?.revision ?? 0} />
        ) : (
          <>
            <div className="feeds">
              {ws && (
                <>
                  <span>File monitor</span>
                  {Object.entries(channels).map(([name, ok]) => (
                    <span key={name} className={ok ? "" : "unavailable"}>
                      {name}
                      {!ok ? " unavailable" : ""}
                    </span>
                  ))}
                </>
              )}
              <code>
                {!ws
                  ? "Waiting for connection"
                  : poll
                    ? "Last poll " + clock(poll)
                    : "Waiting for Windows logs"}{" "}
                / Latest 1,000 events
              </code>
            </div>
            {tab === "Overview" && (
              <>
                <div className="stats">
                  {[Activity, TriangleAlert, ShieldAlert, CheckCircle2].map(
                    (Icon, i) => {
                      const accent = colors.Info;
                      const values = graph.map((b) => b.metrics[i]);
                      const d = values
                        .map(
                          (v, j) =>
                            (j ? "L" : "M") +
                            j * 5 +
                            " " +
                            (38 - (34 * v) / Math.max(1, ...values)),
                        )
                        .join(" ");
                      return (
                        <article
                          key={i}
                          style={{ "--accent": accent } as React.CSSProperties}
                        >
                          <div className="flex justify-between items-center">
                            {
                              [
                                "Total events",
                                "Open alerts",
                                "Critical open",
                                "Resolved alerts",
                              ][i]
                            }
                            <Icon size={21} color={accent} />
                          </div>
                          <strong>
                            <Counter
                              still={still}
                              value={
                                [
                                  data.length,
                                  active.length,
                                  active.filter((r) => r.level === "Critical")
                                    .length,
                                  data.filter(
                                    (r) => r.done && r.level !== "Info",
                                  ).length,
                                ][i]
                              }
                            />
                          </strong>
                          <svg
                            className="spark"
                            viewBox="0 0 115 44"
                            aria-hidden="true"
                          >
                            <defs>
                              <linearGradient id={"g" + i} x2="0" y2="1">
                                <stop stopColor={accent} stopOpacity=".35" />
                                <stop
                                  offset="1"
                                  stopColor={accent}
                                  stopOpacity="0"
                                />
                              </linearGradient>
                            </defs>
                            <path
                              d={d + " L115 44 H0 Z"}
                              fill={"url(#g" + i + ")"}
                            />
                            <path
                              d={d}
                              fill="none"
                              stroke={accent}
                              strokeWidth="1.7"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </article>
                      );
                    },
                  )}
                </div>
                <Network
                  traffic={pulse?.network}
                  review={() => {
                    nav("Event log");
                    search("Network AI");
                    filter("All severities");
                    more(8);
                    window.scrollTo(0, 0);
                  }}
                />
                <WorldMap
                  source={mapSource}
                  revision={pulse?.guard?.revision ?? 0}
                  world={pulse?.network?.world}
                  sampled={pulse?.network?.time}
                  connected={!!ws}
                />
                <Apps traffic={pulse?.network} />
                <div className="charts">
                  <article>
                    <section>
                      <h2>Event activity</h2>
                      <span style={{ color: colors.Info }}>
                        ● Events　
                        <span style={{ color: colors.Medium }}>● Alerts</span>
                      </span>
                    </section>
                    <ResponsiveContainer width="100%" height={230}>
                      <AreaChart data={graph} margin={{ top: 15, right: 15 }}>
                        <defs>
                          <linearGradient id="fill" x2="0" y2="1">
                            <stop stopColor={colors.Info} stopOpacity=".35" />
                            <stop
                              offset="1"
                              stopColor={colors.Info}
                              stopOpacity="0"
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          vertical={false}
                          stroke="#243044"
                          strokeDasharray="3 6"
                        />
                        <XAxis
                          dataKey="time"
                          interval={3}
                          fontSize={11}
                          stroke="#8494ab"
                          tickLine={false}
                        />
                        <YAxis
                          width={33}
                          fontSize={11}
                          stroke="#8494ab"
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip
                          contentStyle={{
                            background: "#101928",
                            borderColor: "#293549",
                          }}
                        />
                        <Area
                          isAnimationActive={!still}
                          type="monotone"
                          dataKey="Events"
                          stroke={colors.Info}
                          strokeWidth={2}
                          fill="url(#fill)"
                        />
                        <Area
                          isAnimationActive={!still}
                          type="monotone"
                          dataKey="Alerts"
                          stroke={colors.Medium}
                          strokeWidth={2}
                          fill="none"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </article>
                  <article>
                    <h2>Events by severity</h2>
                    <div className="ringbox">
                      <div
                        className="ring"
                        style={{
                          background: data.length
                            ? "conic-gradient(" +
                              slices.map((s) => s.arc).join(",") +
                              ")"
                            : "#283243",
                        }}
                      >
                        <div>
                          {data.length}
                          <small>EVENTS</small>
                        </div>
                      </div>
                      <div className="grow">
                        {slices.map((s) => (
                          <section key={s.key}>
                            <span>
                              <span style={{ color: s.c }}>● </span>
                              {s.key}
                            </span>
                            <b>{s.count}</b>
                          </section>
                        ))}
                      </div>
                    </div>
                  </article>
                </div>
              </>
            )}
            <article>
              <section>
                <h2>
                  {tab === "Overview"
                    ? "Recent events"
                    : shown.length + " results"}
                </h2>
                <div className="flex gap-2 flex-wrap">
                  <label>
                    <Search size={16} />
                    <input
                      placeholder="Search events"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <select
                    aria-label="Severity"
                    value={level}
                    onChange={(e) => filter(e.target.value)}
                  >
                    {["All severities", ...Object.keys(colors)].map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                </div>
              </section>
              <div className="overflow-auto">
                <div className="line heading">
                  <span>TIME</span>
                  <span>SEVERITY</span>
                  <span>EVENT</span>
                  <span>SOURCE</span>
                  <span>STATUS</span>
                </div>
                {shown.slice(0, limit).map((r) => (
                  <button key={r.id} className="line" onClick={() => open(r)}>
                    <code>{clock(r.time)}</code>
                    <em
                      style={{
                        color: colors[r.level],
                        background: colors[r.level] + "16",
                      }}
                    >
                      {r.level}
                    </em>
                    <b>{r.title}</b>
                    <span>{r.source}</span>
                    <span
                      className={
                        r.done
                          ? "closed"
                          : r.level === "Info"
                            ? "logged"
                            : "pending"
                      }
                    >
                      {r.done
                        ? "Resolved"
                        : r.level === "Info"
                          ? "Logged"
                          : "Open"}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                ))}
              </div>
              {!shown.length && <p>No matching events in this window.</p>}
              {shown.length > limit && (
                <button className="more" onClick={() => more(limit + 30)}>
                  Show more
                </button>
              )}
            </article>
          </>
        )}{" "}
        {selected && (
          <dialog
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            onClose={() => open(undefined)}
          >
            <section>
              <small>LOCAL / {selected.level}</small>
              <button aria-label="Close" onClick={() => open(undefined)}>
                <X />
              </button>
            </section>
            <h2>{selected.title}</h2>
            <p>
              {new Date(selected.time).toLocaleString()} · {selected.source}
            </p>
            <p>{selected.detail}</p>
            {!selected.done && selected.level !== "Info" && (
              <button
                className="resolve"
                disabled={!ws}
                onClick={() => {
                  ws?.send(String(selected.id));
                  open(undefined);
                }}
              >
                Mark resolved
              </button>
            )}
          </dialog>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
