import React, { useEffect, useRef, useState } from "react";
import { FolderOpen, X } from "./Glyphs";

type Program = {
  id: string;
  name: string;
  path: string;
  restriction: string | null;
};
async function discover(
  action: "installedApps" | "browseApp",
  signal?: AbortSignal,
): Promise<Program[]> {
  const response = await fetch("/firewall", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
    signal,
  });
  const data = await response.json();
  if (!response.ok || !Array.isArray(data.apps))
    throw new Error(data.error || "App selection is unavailable.");
  return data.apps;
}

export function AppPicker({
  blocked,
  onSelect,
  onClose,
}: {
  blocked: ReadonlyMap<string, unknown>;
  onSelect: (app: Program) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [apps, setApps] = useState<Program[]>();
  const [query, setQuery] = useState("");
  const [scanError, setScanError] = useState("");
  const [error, setError] = useState("");
  const [browsing, setBrowsing] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    dialog.current?.showModal();
    discover("installedApps", controller.signal)
      .then(setApps)
      .catch((e) => {
        if (!controller.signal.aborted) {
          setScanError(e.message);
          setApps([]);
        }
      });
    return () => controller.abort();
  }, []);
  async function browse() {
    setBrowsing(true);
    setError("");
    try {
      const [app] = await discover("browseApp");
      if (!dialog.current || !app) return;
      if (app.restriction && !blocked.has(app.id))
        setError(app.name + " · " + app.restriction);
      else onSelect(app);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not open the file picker.",
      );
    } finally {
      setBrowsing(false);
    }
  }
  const search = query.trim().toLowerCase();
  const matches = apps?.filter((app) =>
    (app.name + " " + app.path).toLowerCase().includes(search),
  );
  return (
    <dialog
      ref={dialog}
      className="app-picker"
      aria-labelledby="choose-title"
      onCancel={(e) => {
        if (browsing) e.preventDefault();
        else onClose();
      }}
    >
      <div className="picker-heading">
        <h2 id="choose-title">Choose an app</h2>
        <button
          className="rulebtn"
          aria-label="Close app picker"
          onClick={onClose}
          disabled={browsing}
        >
          <X size={16} />
        </button>
      </div>
      <p>
        Choose an installed app or browse for its executable. The app can stay
        closed.
      </p>
      <div className="picker-tools">
        <input
          autoFocus
          type="search"
          aria-label="Search installed apps"
          placeholder="Search by name or file path"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className="rulebtn" onClick={browse} disabled={browsing}>
          <FolderOpen size={15} />
          {browsing ? "Choosing…" : "Browse for .exe"}
        </button>
      </div>
      <div className="picker-count" role="status">
        {scanError ||
          (!matches
            ? "Finding installed apps…"
            : matches.length === 0
              ? "No matches. Try another name or browse for an .exe file."
              : matches.length + " of " + apps?.length + " apps")}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="picker-results" key={search}>
        {matches?.map((app) => {
          const existing = blocked.has(app.id);
          return (
            <div className="picker-item" key={app.id}>
              <div>
                <b>{app.name}</b>
                <code>{app.path}</code>
                {!existing && app.restriction && (
                  <small>{app.restriction}</small>
                )}
              </div>
              <button
                className="rulebtn"
                disabled={browsing || (!existing && !!app.restriction)}
                onClick={() => onSelect(app)}
              >
                {existing
                  ? "Unblock"
                  : app.restriction
                    ? "Protected"
                    : "Select"}
              </button>
            </div>
          );
        })}
      </div>
    </dialog>
  );
}
