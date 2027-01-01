import { Routes, OriginMark, useOrigin } from "./MapRoutes";
import React, { useState, useRef, useEffect } from "react";
import { geoNaturalEarth1 } from "d3-geo";
import { land, grid } from "./land";
import { borders } from "./borders";
import { useFirewall } from "./FirewallPanel";
import { Download, Play, Pause, TriangleAlert, X } from "./Glyphs";
import "./map.css";
type Peer = {
  app: string;
  ip: string;
  place: string;
  coordinates: [number, number] | null;
  flags: string[];
  ports: number[];
  listed?: boolean;
};
export type World = { peers: Peer[]; updated: number; geo: boolean };
export const project = geoNaturalEarth1().fitExtent(
  [
    [5, 5],
    [895, 455],
  ],
  { type: "Sphere" },
);
const home = { x: 450, y: 230, z: 1 };
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
function frame(x: number, y: number, z: number) {
  const w = 450 / z,
    h = 230 / z;
  return { x: clamp(x, w, 900 - w), y: clamp(y, h, 460 - h), z };
}
function position(p: Peer) {
  return p.coordinates?.join(",") || "";
}
function uniqueIps(peers: Peer[]) {
  return new Set(peers.map((p) => p.ip)).size;
}
const clock = (n?: number) => (n ? new Date(n).toLocaleTimeString() : "—");
const rank = (p: Peer) => (p.listed ? 2 : p.flags.length ? 1 : 0);
export function WorldMap({
  source,
  world,
  revision,
  sampled,
  connected,
}: {
  source: ReturnType<typeof useOrigin>;
  world?: World;
  revision: number;
  sampled?: number;
  connected: boolean;
}) {
  const firewall = useFirewall(revision);
  const [held, hold] = useState<{ world: World; sampled?: number }>();
  const [query, search] = useState(""),
    [app, setApp] = useState(""),
    [risk, setRisk] = useState("all");
  const [selected, pick] = useState(""),
    [hover, highlight] = useState("");
  const [view, setView] = useState(home),
    [large, expand] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<
    { x: number; y: number; start: typeof home; scale: number } | undefined
  >(undefined);
  const data = held?.world ?? world,
    time = held ? held.sampled : sampled;
  const peers = data?.peers ?? [];
  const apps = [...new Set(peers.map((p) => p.app))].sort();
  const stale = !connected || !time || Date.now() - time > 15000;
  const filtered = peers.filter(
    (p) =>
      (!app || p.app === app) &&
      [p.ip, p.app, p.place, ...p.ports, ...p.flags]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const visible = filtered
    .filter(
      (p) =>
        risk === "all" ||
        (risk === "flagged"
          ? rank(p) > 0
          : risk === "listed"
            ? p.listed
            : risk === "port"
              ? rank(p) === 1
              : !p.coordinates),
    )
    .sort(
      (a, b) =>
        rank(b) - rank(a) ||
        a.place.localeCompare(b.place) ||
        a.app.localeCompare(b.app) ||
        a.ip.localeCompare(b.ip),
    );
  const groups = new Map<string, Peer[]>();
  for (const p of visible) {
    const key = position(p);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(p);
  }
  const chosen = groups.get(selected),
    rows = chosen || visible;
  const focus = groups.get(hover) || chosen;
  useEffect(() => {
    if (selected && !chosen) pick("");
  }, [selected, chosen]);
  useEffect(() => {
    if (large) dialog.current?.showModal();
  }, [large]);
  function reset() {
    pick("");
    highlight("");
    setView(home);
  }
  function clear() {
    reset();
    search("");
    setApp("");
    setRisk("all");
  }
  function locate(key: string) {
    if (!key || key === selected) {
      reset();
      return;
    }
    const [x, y] = project(groups.get(key)![0].coordinates!)!;
    pick(key);
    setView(frame(x, y, Math.max(2, view.z)));
  }
  function zoom(f: number) {
    setView((v) => frame(v.x, v.y, clamp(v.z * f, 1, 16)));
  }
  function download() {
    const link = document.createElement("a");
    const file = new Blob(
      [
        JSON.stringify(
          {
            sampledAt: time ? new Date(time).toISOString() : null,
            feedUpdated: data?.updated || null,
            connections: rows,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    link.href = URL.createObjectURL(file);
    link.download = "karma-connections-" + (time || Date.now()) + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  }
  const content = (
    <>
      <div className="geohead">
        <div>
          <h2>Live connection map</h2>
          <div className="geostatus">
            <span data-live={!held && !stale}>
              {held ? "Frozen" : !data ? "Waiting" : stale ? "Stale" : "Live"}
            </span>{" "}
            {clock(time)} · {uniqueIps(visible)} public IPs · {groups.size}{" "}
            locations
          </div>
        </div>
        <div className="geotools">
          <button
            disabled={!data}
            aria-pressed={!!held}
            onClick={() =>
              hold(held ? undefined : world ? { world, sampled } : undefined)
            }
          >
            {held ? <Play size={14} /> : <Pause size={14} />}
            {held ? "Resume" : "Freeze"}
          </button>
          <button disabled={!rows.length} onClick={download}>
            <Download size={14} />
            Export JSON
          </button>
          <button
            onClick={() => {
              highlight("");
              expand(!large);
            }}
          >
            {large ? (
              <X size={14} />
            ) : (
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M1 6V1H6M10 1H15V6M1 10V15H6M10 15H15V10" />
              </svg>
            )}
            {large ? "Exit expanded" : "Expand"}
          </button>
        </div>
      </div>
      <div className="geofilters">
        <input
          aria-label="Search map"
          type="search"
          placeholder="Search IP, port, city or app"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            reset();
          }}
        />
        <select
          aria-label="Filter map by app"
          value={app}
          onChange={(e) => {
            setApp(e.target.value);
            reset();
          }}
        >
          <option value="">All apps</option>
          {app && !apps.includes(app) && <option>{app}</option>}
          {apps.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select
          aria-label="Connection category"
          value={risk}
          onChange={(e) => {
            setRisk(e.target.value);
            reset();
          }}
        >
          <option value="all">All connections</option>
          <option value="flagged">All flagged</option>
          <option value="listed">Threat list match</option>
          <option value="port">Sensitive port only</option>
          <option value="unknown">Unmapped</option>
        </select>
        <button
          className="flagbtn"
          aria-pressed={risk === "flagged"}
          onClick={() => {
            setRisk(risk === "flagged" ? "all" : "flagged");
            reset();
          }}
        >
          <TriangleAlert size={14} />
          {filtered.filter((p) => rank(p)).length} flagged
        </button>
        {(app || query || risk !== "all" || chosen) && (
          <button className="clear-map" onClick={clear}>
            Clear filters
          </button>
        )}
      </div>
      {held && (
        <p className="geo-note">
          Viewing a frozen sample. Monitoring and firewall rules remain live.
        </p>
      )}
      {source.controls}
      <div className="geolayout">
        <div className="geo-left">
          <div className="atlas">
            <svg
              className="earth"
              data-pinning={source.pin}
              onClickCapture={source.place}
              data-paused={!!held || stale}
              viewBox={[
                view.x - 450 / view.z,
                view.y - 230 / view.z,
                900 / view.z,
                460 / view.z,
              ].join(" ")}
              aria-label="Approximate public IP locations"
              onPointerDown={(e) => {
                if (
                  source.pin ||
                  view.z === 1 ||
                  e.button !== 0 ||
                  (e.target as Element).closest('[role="button"]')
                )
                  return;
                const el = e.currentTarget;
                el.setPointerCapture(e.pointerId);
                drag.current = {
                  x: e.clientX,
                  y: e.clientY,
                  start: view,
                  scale: el.getScreenCTM()?.a || 1,
                };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (d && e.currentTarget.hasPointerCapture(e.pointerId))
                  setView(
                    frame(
                      d.start.x - (e.clientX - d.x) / d.scale,
                      d.start.y - (e.clientY - d.y) / d.scale,
                      d.start.z,
                    ),
                  );
              }}
              onLostPointerCapture={() => {
                drag.current = undefined;
              }}
              style={{
                touchAction: view.z > 1 ? "none" : "pan-y",
                cursor: source.pin
                  ? "crosshair"
                  : view.z > 1
                    ? "grab"
                    : "default",
              }}
            >
              <defs>
                <linearGradient id="geo-land" x2="0" y2="1">
                  <stop stopColor="#315363" />
                  <stop offset="1" stopColor="#1b303e" />
                </linearGradient>
              </defs>
              <path
                d={grid}
                stroke="#233540"
                strokeWidth={0.75 / view.z}
                fill="none"
              />
              <path
                d={land}
                stroke="#527483"
                strokeWidth={0.6 / view.z}
                fill="url(#geo-land)"
              />
              <path
                d={borders}
                stroke="#10242f"
                strokeWidth={0.85 / view.z}
                fill="none"
              />
              {source.origin && (
                <Routes
                  project={project}
                  origin={source.origin}
                  groups={groups}
                  zoom={view.z}
                  focus={hover || selected}
                  paused={!!held || stale}
                />
              )}
              {[...groups]
                .sort(
                  ([a, l], [b, r]) =>
                    Number(a === selected) - Number(b === selected) ||
                    rank(l[0]) - rank(r[0]),
                )
                .map(([key, list]) => {
                  const p = list[0],
                    [x, y] = project(p.coordinates!)!,
                    active = key === selected || key === hover;
                  const color = rank(p) ? "#ff415b" : "#50e3cc";
                  const count = uniqueIps(list),
                    radius = count > 1 ? 10 : 6;
                  return (
                    <g
                      key={key}
                      role="button"
                      className={rank(p) ? "risk-dot" : ""}
                      tabIndex={0}
                      aria-pressed={selected === key}
                      aria-label={p.place + " · " + count + " public IPs"}
                      transform={
                        "translate(" +
                        x +
                        " " +
                        y +
                        ") scale(" +
                        1 / view.z +
                        ")"
                      }
                      onClick={() => locate(key)}
                      onMouseEnter={() => highlight(key)}
                      onMouseLeave={() => highlight("")}
                      onFocus={() => highlight(key)}
                      onBlur={() => highlight("")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          locate(key);
                        }
                      }}
                    >
                      <circle
                        className="marker-halo"
                        r={radius + 6}
                        fill={color}
                        fillOpacity=".19"
                        stroke={active ? "white" : color}
                        strokeOpacity={active ? 1 : 0.48}
                      />
                      <circle
                        r={radius}
                        fill={color}
                        stroke="#0a151e"
                        strokeWidth={1.6}
                      />
                      {(count > 1 || rank(p) > 0) && (
                        <text
                          fontSize="11"
                          fontWeight="800"
                          y="4"
                          textAnchor="middle"
                          fill="#09121b"
                        >
                          {count > 1 ? (count > 99 ? "99+" : count) : "!"}
                        </text>
                      )}
                    </g>
                  );
                })}
              {source.origin && (
                <OriginMark
                  project={project}
                  origin={source.origin}
                  zoom={view.z}
                />
              )}
            </svg>
            <div className="zoom-bar">
              <button
                aria-label="Zoom in"
                disabled={view.z >= 16}
                onClick={() => zoom(2)}
              >
                +
              </button>
              <button
                aria-label="Zoom out"
                disabled={view.z <= 1}
                onClick={() => zoom(0.5)}
              >
                −
              </button>
              <button
                aria-label="Reset map view"
                title="Reset map view"
                onClick={reset}
              >
                {view.z}×
              </button>
            </div>
            {focus && (
              <div className="location-tip">
                <b>{focus[0].place}</b> · {uniqueIps(focus)} IPs ·{" "}
                {new Set(focus.map((p) => p.app)).size} apps
              </div>
            )}
            {!groups.size && (
              <span className="empty-map">
                {!data
                  ? "Waiting for samples"
                  : visible.length
                    ? "Location unavailable"
                    : "No matching connections"}
              </span>
            )}
          </div>
          <div className="geo-key">
            <span>Unflagged</span>
            <span>Flagged</span>
            <span>My location</span>
            <em>Shared locations use one line · Counts show IPs</em>
          </div>
        </div>
        <div className="geo-right">
          <div className="peer-title">
            <b>
              {chosen ? chosen[0].place : "Connections"} · {rows.length}
            </b>
            {chosen && <button onClick={reset}>Show all</button>}
          </div>
          <div className="peerpanel" key={selected + query + app + risk}>
            {rows.map((p, i) => (
              <div
                className="peer"
                key={p.app + p.ip + i}
                data-alert={rank(p)}
                onMouseEnter={() => highlight(position(p))}
                onMouseLeave={() => highlight("")}
              >
                <div className="peer-line">
                  <b>{p.app}</b>
                  {firewall.control(p.ip, p.app)}
                </div>
                <code>{p.ip}</code>
                <div className="peer-line">
                  <button
                    className="geo-place"
                    disabled={!p.coordinates}
                    onClick={() => locate(position(p))}
                  >
                    {p.place}
                  </button>
                  <span>
                    {p.ports.length ? "TCP " + p.ports.join(", ") : ""}
                  </span>
                </div>
                {p.flags.map((f) => (
                  <strong key={f}>{f}</strong>
                ))}
              </div>
            ))}
            {!rows.length && (
              <p>{data ? "No matching connections" : "Waiting for samples"}</p>
            )}
          </div>
        </div>
      </div>
      {firewall.panel}
      <footer>
        {data && !data.geo ? "Location database missing. " : ""}Approximate
        locations for public IPs only.{" "}
        <a href="https://db-ip.com/" target="_blank" rel="noreferrer">
          DB-IP
        </a>{" "}
        · Natural Earth · Feodo Tracker{" "}
        {data?.updated ? "updated " + clock(data.updated) : "unavailable"}.
        Review flags before blocking.
      </footer>
    </>
  );
  return (
    <article className="world">
      {large ? (
        <dialog
          className="geo-dialog"
          ref={dialog}
          aria-label="Expanded connection map"
          onCancel={() => expand(false)}
        >
          {content}
        </dialog>
      ) : (
        content
      )}
    </article>
  );
}
