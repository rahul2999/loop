import { useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { Icon, type Glyph } from "../components/Shared.tsx";
import { prefs, options, change, defaults, type Key } from "../settings.ts";
import { canMix } from "../engine/mixer.ts";
import { enter } from "../gestures/motion.ts";
import {
  useUI,
  settings,
  settingsBack,
  closeSettings,
} from "../stores/navigation.ts";
import {
  library,
  engine,
  save,
  useLoop,
  update,
  render,
} from "../stores/playback.ts";
import { files } from "../services/bootstrap.ts";
import { $ } from "../services/dom.ts";

const sections: [string, Glyph, [Key, string][], string?][] = [
  [
    "Appearance",
    "Appearance",
    [
      ["theme", "Theme"],
      ["artwork", "Artwork size"],
      ["tint", "Artwork colours"],
      ["compact", "Compact library"],
    ],
  ],
  [
    "Playback",
    "Play",
    [
      ["remember", "Remember position"],
      ["speed", "Speed"],
      ["preload", "Preload next track"],
      ["fade", "Crossfade"],
    ],
    "Preloading reduces gaps. Exact timing and overlapping playback depend on your device.",
  ],
  [
    "Sound",
    "Sound",
    [
      ["eq", "Equaliser"],
      ["level", "Level loud sounds"],
      ["balance", "Balance"],
    ],
    "Levelling uses dynamic compression. Effects and crossfade use Web Audio and may affect background playback.",
  ],
  [
    "Controls",
    "Controls",
    [
      ["swipe", "Swipe artwork to skip"],
      ["previous", "Previous button"],
      ["interval", "In-app seek interval"],
      ["remote", "Media controls"],
    ],
    "Hold Previous or Next in Loop to seek. Media controls share track details with iOS and request Previous and Next on the Lock Screen and AirPods.",
  ],
  [
    "Library",
    "Library",
    [
      ["sort", "Sort songs by"],
      ["reverse", "Reverse order"],
      ["duplicates", "Skip matching files"],
      ["history", "Listening history"],
    ],
    "Matching files have the same name, size and modification time. History keeps your 20 most recent songs.",
  ],
  ["Storage & backup", "Folder", []],
  ["About Loop", "Mark", []],
];

function display(key: Key, v: string | number) {
  if (key === "speed") return v + "×";
  if (key === "interval" || key === "fade") return v ? v + " s" : "Off";
  if (key === "balance" && typeof v === "number")
    return v ? (v < 0 ? "L " : "R ") + Math.abs(v) + "%" : "Centre";
  return v;
}
function apply(data: Partial<typeof defaults>) {
  if (!change(data))
    $("#feedback").textContent =
      "Preferences apply for this session only. Storage is unavailable.";
  engine.configure();
  render();
  update("playback");
}
function Row({ item: [key, label] }: { item: [Key, string] }) {
  const list = options[key];
  const disabled =
    (!canMix() && ["fade", "eq", "level", "balance"].includes(key)) ||
    (key === "remote" && !navigator.mediaSession);
  return (
    <label>
      <span>{label}</span>
      {list ? (
        <select
          data-key={key}
          disabled={disabled}
          value={list.findIndex((x) => x === prefs[key])}
          onChange={(e) => apply({ [key]: list[Number(e.target.value)] })}
        >
          {list.map((v, i) => (
            <option key={i} value={i}>
              {display(key, v)}
            </option>
          ))}
        </select>
      ) : (
        <input
          type="checkbox"
          role="switch"
          data-key={key}
          disabled={disabled}
          checked={!!prefs[key]}
          onChange={(e) => apply({ [key]: e.target.checked })}
        />
      )}
    </label>
  );
}
function System() {
  useLoop((s) => s.system);
  const status = engine.mediaStatus;
  const labels: Record<string, string> = {
    play: "Play",
    pause: "Pause",
    stop: "Stop",
    nexttrack: "Next",
    previoustrack: "Previous",
    seekto: "Scrub",
  };
  const names = status.actions.map((action) => labels[action]);
  const value = !status.supported
    ? "Unavailable"
    : !status.enabled
      ? "Off"
      : names.join(" · ") || "No commands registered";
  return (
    <>
      <h2>System playback</h2>
      <dl id="system-info">
        <dt>Registered commands</dt>
        <dd id="system-actions">{value}</dd>
        <dt>Last remote command</dt>
        <dd id="last-action">
          {status.lastCommandAt ? (
            <>
              {labels[status.lastCommand]}
              <small>
                {new Date(status.lastCommandAt).toLocaleTimeString()}
              </small>
            </>
          ) : (
            "None yet"
          )}
        </dd>
        <dt>Audio session</dt>
        <dd id="session-state">{status.audioState || "System managed"}</dd>
        <dt>Audio output</dt>
        <dd id="output-state">
          {engine.output.status().wireless
            ? "AirPlay active"
            : "Choose in Control Centre"}
        </dd>
      </dl>
      <p>
        Play a song and try a headset control. iOS decides which commands and
        Now Playing views are available.
      </p>
    </>
  );
}
function appearance() {
  const root = document.documentElement;
  const dark =
    prefs.theme === "Dark" ||
    (prefs.theme === "System" &&
      matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.toggle("dark", dark);
  root.classList.toggle("compact", prefs.compact);
  root.dataset.artwork = prefs.artwork;
  document.querySelector<HTMLMetaElement>("meta[name=theme-color]")!.content =
    dark ? "#101012" : "#ffffff";
}

const body = $("#settings-body");
const title = $("#settings-title");
const behindSettings = [$("header"), $("#stage"), $("#cancel-import")];
$("#return").onclick = settingsBack;
for (const id of ["add", "browse", "export", "restore"])
  $("#" + id).addEventListener("click", closeSettings);
$("#reset").onclick = () => {
  if (
    confirm("Reset settings? Your library, playlists and history will stay.")
  ) {
    apply(defaults);
    $("#feedback").textContent = "Default settings restored.";
  }
};
$("#history").onclick = () => {
  if (confirm("Clear Recently Played on this device?")) {
    library.historyIds = [];
    save();
    update("history");
    $("#feedback").textContent = "Listening history cleared.";
  }
};
$("#remove").onclick = () => {
  if (
    confirm(
      "Remove all imported copies from Loop? Originals, folder tracks, favourites and playlist references will stay.",
    )
  ) {
    closeSettings();
    files.remove();
  }
};
$("#refresh").onclick = () => {
  closeSettings();
  files.refresh();
};
matchMedia("(prefers-color-scheme: dark)").addEventListener(
  "change",
  appearance,
);
const sectionList = createPortal(
  sections.map(([name, icon], index) => (
    <button
      key={name}
      data-section={index}
      onClick={() => useUI.setState({ settings: index })}
    >
      <i className="setting-icon">
        <Icon name={icon} />
      </i>
      <span>{name}</span>
      <Icon name="Right" />
    </button>
  )),
  $("#sections"),
);

export function Settings() {
  const page = useUI((s) => s.settings);
  const section = page === null ? undefined : sections[page];
  useLoop((s) => s.library);
  useLayoutEffect(appearance, [prefs.theme, prefs.compact, prefs.artwork]);
  useLayoutEffect(() => {
    const wasOpen = !settings.hidden;
    const open = page !== null;
    if (open !== wasOpen) {
      // Keep the mini-player and tabs available while the underlying view is idle.
      settings.hidden = !open;
      for (const node of behindSettings) node.inert = open;
    }
    if (!open) return;
    const list = page === -1;
    $("#return").hidden = list;
    $("#sections").hidden = !list;
    $("#pages").hidden = list;
    title.textContent = section?.[0] ?? "Settings";
    $("#storage").hidden = page !== 5;
    $("#about").hidden = page !== 6;
    $("#history").hidden = page !== 4;
    $("#feedback").textContent = "";
    if (page === 5) files.stats();
    body.scrollTop = 0;
    title.focus({ preventScroll: true });
    enter(body, !wasOpen ? "tab" : list ? "back" : "forward");
  }, [page, section]);

  if (page === null) return null;
  if (!section) return sectionList;
  const [, , rows, description] = section;
  return (
    <>
      {createPortal(
        <>
          <Icon name="Back" />
          Settings
        </>,
        $("#return"),
      )}
      {createPortal(
        <>
          {!!rows.length && (
            <div className="group">
              {rows.map((row) => (
                <Row key={row[0]} item={row} />
              ))}
            </div>
          )}
          {description && <p>{description}</p>}
          {page === 3 && <System />}
        </>,
        $("#pages"),
      )}
    </>
  );
}
