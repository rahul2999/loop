import { useState, useRef, useEffect } from "react";
import { prefs, choices, change } from "../settings.ts";
import {
  catalog,
  engine,
  library,
  render,
  update,
  useLoop,
  q,
} from "../stores/playback.ts";
import {
  modeDefaults,
  modeNames,
  collectionKey,
} from "../library/preferences.ts";
import { fit } from "../library/discovery.ts";
import { duration, persistExtras } from "../services/collection.ts";
import { diagnostics, modes, presets } from "../services/journal.ts";
import {
  RowButton,
  panel,
  leaveMenus,
  closePanel,
} from "../components/Panel.tsx";
import { savePlaylist } from "./CollectionTools.tsx";
import { Details, Cover } from "../components/Shared.tsx";
import { clock } from "../services/transport.ts";
import type { Track } from "../types/index.ts";
function apply(data: Partial<typeof prefs>) {
  change(data);
  engine.configure();
  render();
  update("playback");
}
export function Equaliser() {
  const [bands, set] = useState([prefs.bass, prefs.mid, prefs.treble]),
    [name, edit] = useState(""),
    [saved, refresh] = useState([...presets]);
  const applyBands = (values: number[]) => {
    const [bass, mid, treble] = values;
    set(values);
    apply({ bass, mid, treble, eq: "Custom" });
  };
  return (
    <>
      <p>Adjust each band from −12 to +12 dB. Changes apply as you listen.</p>
      <div className="tool-group">
        {bands.map((n, i) => (
          <label key={i} className="band">
            {["Bass · 180 Hz", "Mid · 1.6 kHz", "Treble · 5.5 kHz"][i]}
            <strong>
              {n > 0 ? "+" : ""}
              {n} dB
            </strong>
            <input
              type="range"
              min="-12"
              max="12"
              value={n}
              onChange={(e) =>
                applyBands(
                  bands.map((v, j) => (j === i ? Number(e.target.value) : v)),
                )
              }
            />
          </label>
        ))}
      </div>
      <button
        className="wide"
        onClick={() => {
          set([0, 0, 0]);
          apply({ eq: "Flat", bass: 0, mid: 0, treble: 0 });
        }}
      >
        Reset to flat
      </button>
      <h2>Presets</h2>
      <input
        className="tool-input"
        value={name}
        maxLength={60}
        onChange={(e) => edit(e.target.value)}
        placeholder="Preset name"
        aria-label="Preset name"
      />
      <button
        className="wide strong"
        disabled={!name.trim()}
        onClick={() => {
          presets.set(name.trim(), bands);
          refresh([...presets]);
          edit("");
          void persistExtras();
        }}
      >
        Save preset
      </button>
      {saved.map(([k, v]) => (
        <div key={k} className="tool-line">
          <button onClick={() => applyBands(v)}>{k}</button>
          <button
            onClick={() => {
              presets.delete(k);
              refresh([...presets]);
              void persistExtras();
            }}
          >
            Remove
          </button>
        </div>
      ))}
    </>
  );
}
function ModeEditor({ name }: { name: string }) {
  const [mode, set] = useState(modes.get(name) || modeDefaults(name)),
    [error, message] = useState("");
  const save = () => {
    modes.set(name, mode);
    void persistExtras();
  };
  function start() {
    const ids = Object.hasOwn(library.lists, mode.playlist)
      ? library.lists[mode.playlist]
      : undefined;
    let tracks = mode.playlist
      ? (ids || []).map(catalog.find).filter((t): t is Track => !!t)
      : q.items.map((e) => e.track);
    if (!mode.playlist && !tracks.length) tracks = catalog.items;
    if (mode.offline) tracks = tracks.filter((t) => !catalog.sources.has(t.id));
    if (!tracks.length) {
      message("No available songs for this mode.");
      return;
    }
    save();
    const { fade, theme, eq, speed, preload, level, balance } = mode;
    apply({
      fade,
      theme,
      eq,
      speed,
      preload,
      level,
      balance,
      ...(name === "Travel" ? { gapless: false, replayGain: false } : {}),
      ...(name === "Album" ? { gapless: true } : {}),
    });
    engine.sleep(mode.timer);
    if (mode.playlist || mode.shuffle || mode.offline || !q.track)
      engine.start(
        tracks,
        0,
        mode.shuffle,
        mode.playlist ? collectionKey("Playlists", mode.playlist) : undefined,
      );
    else if (q.shuffled) {
      q.toggleShuffle();
      engine.save();
    }
    leaveMenus();
  }
  return (
    <>
      <p>
        Personalise this mode. Applying it updates playback preferences until
        you change them.
      </p>
      <div className="tool-group">
        <label className="edit-field">
          Music
          <select
            value={mode.playlist}
            onChange={(e) => set({ ...mode, playlist: e.target.value })}
          >
            <option value="">Current queue</option>
            {Object.keys(library.lists).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {(["theme", "eq", "speed", "fade", "balance", "timer"] as const).map(
          (key, i) => (
            <label key={key} className="edit-field">
              {["Theme", "EQ", "Speed", "Crossfade", "Balance", "Sleep"][i]}
              <select
                value={mode[key]}
                onChange={(e) =>
                  set({
                    ...mode,
                    [key]:
                      typeof mode[key] === "number"
                        ? Number(e.target.value)
                        : e.target.value,
                  })
                }
              >
                {(key === "timer" ? [0, 15, 30, 45, 60] : choices[key]).map(
                  (v) => (
                    <option value={v} key={v}>
                      {v}
                      {key === "timer"
                        ? " min"
                        : key === "fade"
                          ? " s"
                          : key === "speed"
                            ? "×"
                            : ""}
                    </option>
                  ),
                )}
              </select>
            </label>
          ),
        )}
        {(["shuffle", "offline", "preload", "level"] as const).map((k, i) => (
          <label key={k} className="edit-field">
            {
              [
                "Shuffle",
                "Offline copies only",
                "Preload next track",
                "Level loud sounds",
              ][i]
            }
            <input
              type="checkbox"
              checked={mode[k]}
              onChange={(e) => set({ ...mode, [k]: e.target.checked })}
            />
          </label>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="wide strong" onClick={start}>
        Apply {name}
      </button>
      <button
        className="wide"
        onClick={() => {
          save();
          closePanel();
        }}
      >
        Save without applying
      </button>
      <button className="wide" onClick={() => set(modeDefaults(name))}>
        Restore preset
      </button>
    </>
  );
}
export function ListeningModes() {
  return (
    <div className="tool-group">
      {modeNames.map((name, i) => (
        <RowButton
          key={name}
          onClick={() => panel(name, <ModeEditor name={name} />)}
        >
          {name}
          <small>
            {
              [
                "Pick an instrumental playlist and blend tracks",
                "Shuffle your workout playlist",
                "Dark appearance and a sleep timer",
                "Offline copies with effects off by default",
                "Original order without crossfade",
              ][i]
            }
          </small>
        </RowButton>
      ))}
    </div>
  );
}
export function PerfectLength() {
  const [minutes, set] = useState(30),
    [tracks, result] = useState<Track[]>(),
    [progress, status] = useState(""),
    [busy, work] = useState(false);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function build() {
    const token = ++generation.current;
    work(true);
    result(undefined);
    const list = catalog.items.slice();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    let seconds = 0,
      read = 0;
    for (const t of list) {
      if (generation.current !== token) return;
      if (++read % 5 === 1)
        status("Checking lengths · " + read + " / " + list.length);
      seconds += await duration(t).catch(() => 0);
      if (seconds >= minutes * 120 && read >= 15) break;
    }
    if (generation.current === token) {
      result(fit(list.slice(0, read), minutes));
      status("");
      work(false);
    }
  }
  return (
    <>
      <p>
        Build a mix that fits your journey. Durations use original track lengths
        at normal speed.
      </p>
      <label className="edit-field">
        Minutes
        <input
          type="number"
          min="1"
          max="360"
          value={minutes || ""}
          disabled={busy}
          onChange={(e) => set(Number(e.target.value))}
        />
      </label>
      <button
        className="wide strong"
        disabled={minutes < 1 || minutes > 360}
        onClick={() => {
          if (busy) {
            generation.current++;
            work(false);
            status("");
          } else build();
        }}
      >
        {busy ? "Cancel" : tracks ? "Try another mix" : "Create mix"}
      </button>
      <p role="status">{progress}</p>
      {tracks &&
        (tracks.length ? (
          <>
            <div className="metric">
              <strong>
                {clock(tracks.reduce((s, t) => s + (t.duration || 0), 0))}
              </strong>
              {tracks.length} songs
            </div>
            <div className="tool-line">
              <button
                onClick={() => {
                  engine.start(tracks, 0);
                  leaveMenus();
                }}
              >
                Play mix
              </button>
              <button onClick={() => savePlaylist(tracks)}>
                Save as playlist
              </button>
            </div>
            {tracks.map((t) => (
              <div className="row tool-song" key={t.id}>
                <Cover t={t} />
                <Details t={t} />
                <small>{clock(t.duration!)}</small>
              </div>
            ))}
          </>
        ) : (
          <p>No playable songs fit. Try a longer duration.</p>
        ))}
    </>
  );
}
export function Diagnostics() {
  useLoop((s) => s.system);
  useLoop((s) => s.playback);
  const [, refresh] = useState(0);
  return (
    <>
      <p>
        Last 80 playback and system events in this session. No song names or
        file paths are recorded.
      </p>
      <label className="edit-field">
        Record local events
        <input
          type="checkbox"
          checked={prefs.diagnostics}
          onChange={(e) => {
            if (!e.target.checked) diagnostics.length = 0;
            apply({ diagnostics: e.target.checked });
          }}
        />
      </label>
      <dl className="facts">
        {diagnostics.map(({ at, event }, i) => (
          <div key={i}>
            <dt>{new Date(at).toLocaleTimeString()}</dt>
            <dd>{event}</dd>
          </div>
        ))}
      </dl>
      <button
        className="wide"
        onClick={() => {
          diagnostics.length = 0;
          refresh((n) => n + 1);
        }}
      >
        Clear log
      </button>
    </>
  );
}
