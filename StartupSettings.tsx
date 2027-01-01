import React, { useEffect, useRef, useState } from "react";
import { Play, Pause } from "./Glyphs";
type Prefs = { animation: boolean; sound: boolean; volume: number };
async function settings(value?: Prefs): Promise<Prefs> {
  const r = await fetch("/startup-settings", {
    method: value ? "POST" : "GET",
    headers: { "X-Karma-Dashboard": "1", "Content-Type": "application/json" },
    body: value ? JSON.stringify(value) : undefined,
    keepalive: !!value,
  });
  if (!r.ok) throw Error();
  return r.json();
}
export function StartupSettings() {
  const [prefs, set] = useState<Prefs>();
  const [saved, remember] = useState<Prefs>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [playing, play] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  function load() {
    fail("");
    settings()
      .then((p) => {
        set(p);
        remember(p);
      })
      .catch(() => fail("Could not load startup settings."));
  }
  useEffect(load, []);
  async function save() {
    if (!prefs) return;
    wait(true);
    fail("");
    try {
      remember(await settings(prefs));
    } catch {
      fail("Could not save. Try again.");
    } finally {
      wait(false);
    }
  }
  const volume = prefs?.sound ? prefs.volume : 0;
  useEffect(() => {
    const a = player.current;
    if (a) {
      a.volume = volume / 100;
      if (!volume) a.pause();
    }
  }, [volume, prefs?.sound]);
  async function preview() {
    const a = player.current;
    if (!a) return;
    if (playing) {
      a.pause();
      return;
    }
    a.volume = volume / 100;
    a.currentTime = 0;
    try {
      await a.play();
    } catch {
      fail("Preview unavailable.");
    }
  }
  if (!prefs)
    return (
      <article role="status">
        {error || "Loading startup settings…"}{" "}
        {error && (
          <button className="rulebtn" onClick={load}>
            Retry
          </button>
        )}
      </article>
    );
  const dirty = JSON.stringify(prefs) !== JSON.stringify(saved);
  return (
    <article className="startup">
      <div className="launch-heading">
        <img src={new URL("./karma.svg", import.meta.url).href} alt="" />
        <div>
          <h2>Desktop startup</h2>
          <p>Choose what happens when you launch KARMA SOC.</p>
        </div>
      </div>
      {(["animation", "sound"] as const).map((key) => (
        <div className="launch-row" key={key}>
          <div>
            <b id={"launch-" + key}>Startup {key}</b>
            <p>
              {key === "animation"
                ? "Show the owl reveal. Windows reduced motion settings take priority."
                : "Play the two-second chime, even if the animation is off."}
            </p>
          </div>
          <button
            disabled={busy}
            role="switch"
            aria-checked={prefs[key]}
            aria-labelledby={"launch-" + key}
            onClick={() => set({ ...prefs, [key]: !prefs[key] })}
          >
            <span />
          </button>
        </div>
      ))}
      <div className="launch-row">
        <div className="launch-volume">
          <label htmlFor="startup-volume">
            Startup volume <output>{prefs.volume}%</output>
          </label>
          <input
            id="startup-volume"
            type="range"
            min={0}
            max={100}
            value={prefs.volume}
            aria-valuetext={prefs.volume + " percent"}
            disabled={busy || !prefs.sound}
            onChange={(e) => set({ ...prefs, volume: +e.target.value })}
          />
        </div>
        <button className="rulebtn" disabled={!volume} onClick={preview}>
          {playing ? <Pause size={15} /> : <Play size={15} />}
          {playing ? "Stop" : "Preview"}
        </button>
        <audio
          ref={player}
          src="/startup.wav"
          preload="auto"
          onPlaying={() => play(true)}
          onPause={() => play(false)}
          onEnded={() => play(false)}
        />
      </div>
      <div className="launch-row">
        <p role="status">
          {error ||
            (busy
              ? "Saving…"
              : dirty
                ? "Unsaved changes"
                : "Saved for the next desktop launch.")}
        </p>
        <button
          className="rulebtn launch-save"
          disabled={busy || !dirty}
          onClick={save}
        >
          Save changes
        </button>
      </div>
    </article>
  );
}
