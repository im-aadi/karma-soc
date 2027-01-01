import type { World } from "./WorldMap";
import React from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { BrainCircuit, ArrowDown, ArrowUp } from "./Glyphs";

type Point = {
  time: number;
  down: number;
  up: number;
  connections: number;
  peers: number;
};
export type Traffic = {
  world?: World;
  active: boolean;
  apps: {
    id: string | null;
    key: string;
    path: string | null;
    restriction: string | null;
    name: string;
    ips: string[];
    pids: string[];
    down: number;
    up: number;
  }[];
  time: number;
  points: Point[];
  count: number;
  streak: number;
  model: null | { reason: string; distance: number; unusual: boolean };
};
export const rate = (v: number) =>
  v >= 1000000
    ? (v / 1000000).toFixed(2) + " MB/s"
    : v >= 1000
      ? (v / 1000).toFixed(1) + " kB/s"
      : Math.round(v) + " B/s";
const stamp = (t: number) => new Date(t).toLocaleTimeString("en-GB");
export function Network({
  traffic,
  review,
}: {
  traffic?: Traffic;
  review: () => void;
}) {
  const last = traffic?.points.at(-1);
  const model = traffic?.model;
  return (
    <div className="charts network">
      <article>
        <section>
          <h2>Network traffic</h2>
          <code>
            {last ? "Sampled " + stamp(last.time) : "Waiting for network data"}
          </code>
        </section>
        {last && traffic && (
          <>
            <div className="rates">
              <span>
                <ArrowDown size={16} /> {rate(last.down)}
              </span>
              <span>
                <ArrowUp size={16} /> {rate(last.up)}
              </span>
              <code>
                {last.connections} TCP / {last.peers} peers
              </code>
            </div>
            <ResponsiveContainer width="100%" height={155}>
              <AreaChart data={traffic.points} margin={{ right: 18, top: 12 }}>
                <CartesianGrid
                  vertical={false}
                  stroke="#28323b"
                  strokeDasharray="3 5"
                />
                <XAxis
                  dataKey="time"
                  tickFormatter={stamp}
                  minTickGap={34}
                  stroke="#94a3b8"
                  fontSize={10}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={rate}
                  width={73}
                  fontSize={10}
                  stroke="#94a3b8"
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  labelFormatter={(v) => stamp(Number(v))}
                  formatter={(v) => rate(Number(v))}
                  contentStyle={{
                    background: "#11161f",
                    borderColor: "#394251",
                  }}
                />
                <Area
                  name="Download"
                  dataKey="down"
                  stroke="#50e3cc"
                  fill="#50e3cc"
                  fillOpacity={0.12}
                  isAnimationActive={false}
                />
                <Area
                  name="Upload"
                  dataKey="up"
                  stroke="#d2d9e2"
                  strokeDasharray="4 3"
                  fill="none"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </>
        )}
      </article>
      <article>
        <section>
          <h2>Network AI</h2>
          <BrainCircuit color="#50e3cc" size={22} />
        </section>
        <div className="verdict">
          {!traffic
            ? "Awaiting samples"
            : !model
              ? "Learning baseline"
              : model.unusual
                ? "Unusual increase"
                : "Within baseline"}
        </div>
        <p>
          {!traffic
            ? "Checking active network interfaces."
            : !model
              ? traffic.count + " / 30 samples collected."
              : model.unusual
                ? model.reason +
                  " stands out. " +
                  traffic.streak +
                  " consecutive unusual samples."
                : "No unusual increase in the latest sample."}
        </p>
        <details>
          <summary>How detection works</summary>
          <p>
            Local nearest-neighbor analysis compares traffic and connection
            counts with up to 30 minutes of history. Three consecutive outliers
            trigger a review alert, with five minutes between alerts. Normal
            downloads can also trigger it.
          </p>
        </details>
        <button className="more" onClick={review}>
          Review network alerts &rarr;
        </button>
      </article>
    </div>
  );
}
