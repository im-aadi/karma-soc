import React, { useEffect, useRef, useState } from "react";
import { geoPath, type GeoProjection } from "d3-geo";

type Point = [number, number];
type Group = Map<
  string,
  { coordinates: Point | null; flags: string[]; listed?: boolean }[]
>;
const autoKey = "karma.map.auto.v1";
const storage = "karma.map.origin.v1";
function saved(): Point | null {
  try {
    const p = JSON.parse(localStorage.getItem(storage) || "null");
    if (
      Array.isArray(p) &&
      p.length === 2 &&
      p.every(Number.isFinite) &&
      Math.abs(p[0]) <= 180 &&
      Math.abs(p[1]) <= 90
    )
      return [p[0], p[1]];
  } catch {}
  return null;
}
export function useOrigin(project: GeoProjection) {
  const [origin, set] = useState(saved),
    [pin, picking] = useState(false),
    [waiting, wait] = useState(false),
    [note, tell] = useState("");
  const [auto, changeAuto] = useState(
    () => localStorage.getItem(autoKey) !== "off",
  );
  const attempt = useRef(0);
  const running = useRef(false);
  function setAuto(value: boolean) {
    changeAuto(value);
    try {
      localStorage.setItem(autoKey, value ? "on" : "off");
    } catch {
      tell("Could not save automatic location preference.");
    }
    if (!value) {
      attempt.current++;
      running.current = false;
      wait(false);
      tell("");
    }
  }
  useEffect(() => {
    if (!auto) return;
    function refresh() {
      if (!running.current) locate();
    }
    function whenReady() {
      if (!document.hidden) {
        document.removeEventListener("visibilitychange", whenReady);
        refresh();
      }
    }
    document.addEventListener("visibilitychange", whenReady);
    whenReady();
    window.addEventListener("karma-open", refresh);
    return () => {
      document.removeEventListener("visibilitychange", whenReady);
      window.removeEventListener("karma-open", refresh);
    };
  }, [auto]);
  useEffect(
    () => () => {
      attempt.current++;
    },
    [],
  );
  function save(p: Point | null) {
    running.current = false;
    attempt.current++;
    const rounded: Point | null = p
      ? [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]
      : null;
    set(rounded);
    picking(false);
    wait(false);
    tell("");
    try {
      if (rounded) localStorage.setItem(storage, JSON.stringify(rounded));
      else localStorage.removeItem(storage);
    } catch {
      tell("Could not update local storage.");
    }
  }
  function locate() {
    running.current = true;
    const id = ++attempt.current;
    picking(false);
    function fail(error?: GeolocationPositionError) {
      if (attempt.current === id) {
        wait(false);
        running.current = false;
        const reason =
          error?.code === 1
            ? "Location access denied. Check Windows and app permissions."
            : "Device location unavailable.";
        tell(
          reason +
            (saved()
              ? " Using the last saved pin."
              : " You can set a pin manually."),
        );
      }
    }
    if (!navigator.geolocation) return fail();
    wait(true);
    tell("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (attempt.current === id) save([coords.longitude, coords.latitude]);
      },
      fail,
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 0 },
    );
  }
  function place(e: React.MouseEvent<SVGSVGElement>) {
    if (!pin) return;
    e.stopPropagation();
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix.inverse(),
    );
    const coords = project.invert?.([point.x, point.y]);
    if (
      !coords ||
      !coords.every(Number.isFinite) ||
      Math.abs(coords[0]) > 180 ||
      Math.abs(coords[1]) > 90
    ) {
      tell("Choose a point inside the world outline.");
      return;
    }
    const check = project(coords);
    if (!check || Math.hypot(check[0] - point.x, check[1] - point.y) > 1) {
      tell("Choose a point inside the world outline.");
      return;
    }
    setAuto(false);
    save(coords);
  }
  const controls = (
    <div className="origin-controls">
      <span>
        <i /> {origin ? "My location" : "Set your starting point"}
      </span>
      <button
        className="rulebtn"
        aria-pressed={pin}
        onClick={() => {
          running.current = false;
          attempt.current++;
          wait(false);
          tell("");
          picking(!pin);
        }}
      >
        {pin ? "Cancel pin" : origin ? "Move pin" : "Set pin"}
      </button>
      <label className="auto-origin">
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => setAuto(e.target.checked)}
        />
        Auto-locate on open
      </label>
      <button className="rulebtn" disabled={waiting} onClick={locate}>
        {waiting ? "Locating…" : "Use device location"}
      </button>
      {origin && (
        <button
          className="clear-origin"
          onClick={() => {
            setAuto(false);
            save(null);
          }}
        >
          Clear location
        </button>
      )}
      <span role="status">
        {note ||
          (pin
            ? "Click your area to set a fixed pin and turn off auto-location."
            : waiting
              ? "Checking device location…"
              : origin
                ? auto
                  ? "Approximate location saved on this device."
                  : "Using a fixed pin."
                : "Choose a pin to draw routes. Only rounded coordinates are saved locally.")}
      </span>
    </div>
  );
  return { origin, pin, place, controls };
}
export function Routes({
  project,
  origin,
  groups,
  zoom,
  focus,
  paused,
}: {
  project: GeoProjection;
  origin: Point;
  groups: Group;
  zoom: number;
  focus: string;
  paused: boolean;
}) {
  const [x, y] = project(origin)!;
  const path = geoPath(project);
  const routes = [...groups]
    .map(([key, list]) => {
      const end = list[0].coordinates!,
        [u, v] = project(end)!;
      const danger = list.some((p) => p.listed || p.flags.length);
      const d =
        Math.hypot(x - u, y - v) * zoom < 18
          ? "M" +
            x +
            " " +
            y +
            " c" +
            [-48 / zoom, -66 / zoom, 48 / zoom, -66 / zoom, u - x, v - y].join(
              " ",
            )
          : path({ type: "LineString", coordinates: [origin, end] });
      return { d, danger, key };
    })
    .sort((a, b) => Number(a.danger) - Number(b.danger));
  return (
    <g
      className="map-routes"
      data-paused={paused}
      pointerEvents="none"
      aria-hidden="true"
    >
      {routes.map(
        ({ d, danger, key }, i) =>
          d && (
            <g
              key={key}
              className={danger ? "route danger" : "route"}
              opacity={focus && focus !== key && !danger ? 0.28 : 1}
            >
              <path
                d={d}
                fill="none"
                stroke="currentColor"
                strokeWidth={(danger || focus === key ? 2 : 1.25) / zoom}
                opacity={danger ? 0.9 : 0.54}
              />
              <path
                d={d}
                className="travel"
                fill="none"
                stroke={danger ? "#ffbac0" : "#bcfff6"}
                strokeWidth={2.4 / zoom}
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray="4 96"
                style={{ animationDelay: -(i % 13) * 0.23 + "s" }}
              />
            </g>
          ),
      )}
    </g>
  );
}
export function OriginMark({
  project,
  origin,
  zoom,
}: {
  project: GeoProjection;
  origin: Point;
  zoom: number;
}) {
  const [x, y] = project(origin)!;
  return (
    <g
      className="origin-mark"
      pointerEvents="none"
      transform={"translate(" + x + " " + y + ") scale(" + 1 / zoom + ")"}
    >
      <circle r="15" fill="#89bfff" fillOpacity=".17" stroke="#b9deff" />
      <path
        d="M0 -10 9 0 0 10 -9 0Z"
        fill="#92caff"
        stroke="#071627"
        strokeWidth="2"
      />
      <circle r="3" fill="#fff" />
    </g>
  );
}
