import { enter } from "./motion.js";
import { icon } from "./icons.js";
import { prefs, choices, change, defaults } from "../settings.js";
import { canMix } from "../player/mixer.js";

const sections = [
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
      ["interval", "Seek interval"],
      ["remote", "Media controls"],
    ],
    "Hold Previous or Next to seek. Media controls share track information with the system and handle supported AirPods and Lock Screen commands.",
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
const $ = (s) => document.querySelector(s);
function display(key, v) {
  if (key === "speed") return v + "×";
  if (key === "interval" || key === "fade") return v ? v + " s" : "Off";
  if (key === "balance")
    return v ? (v < 0 ? "L " : "R ") + Math.abs(v) + "%" : "Centre";
  return v;
}
function row([key, label]) {
  const options = choices[key];
  const disabled =
    (!canMix() && ["fade", "eq", "level", "balance"].includes(key)) ||
    (key === "remote" && !navigator.mediaSession)
      ? " disabled"
      : "";
  const field = options
    ? '<select data-key="' +
      key +
      '"' +
      disabled +
      ">" +
      options
        .map(
          (v, i) =>
            '<option value="' +
            i +
            '" ' +
            (prefs[key] === v ? "selected" : "") +
            ">" +
            display(key, v) +
            "</option>",
        )
        .join("") +
      "</select>"
    : '<input type="checkbox" role="switch" data-key="' +
      key +
      '" ' +
      (prefs[key] ? "checked" : "") +
      disabled +
      ">";
  return "<label><span>" + label + "</span>" + field + "</label>";
}
export function appearance() {
  const root = document.documentElement;
  const dark =
    prefs.theme === "Dark" ||
    (prefs.theme === "System" &&
      matchMedia("(prefers-color-scheme: dark)").matches);
  root.classList.toggle("dark", dark);
  root.classList.toggle("compact", prefs.compact);
  root.dataset.artwork = prefs.artwork;
  $("meta[name=theme-color]").content = dark ? "#101012" : "#ffffff";
}
export function settings({ engine, apply, stats, clear, remove, refresh }) {
  const dialog = $("#settings"),
    pages = $("#pages"),
    home = $("#sections");
  $("#menu").innerHTML = icon("Settings");
  matchMedia("(prefers-color-scheme: dark)").addEventListener(
    "change",
    appearance,
  );
  appearance();
  let index = -1;
  function updateSystem() {
    if (index !== 3) return;
    const status = engine.mediaStatus;
    const labels = {
      play: "Play",
      pause: "Pause",
      stop: "Stop",
      nexttrack: "Next",
      previoustrack: "Previous",
      seekto: "Scrub",
      seekforward: "Forward",
      seekbackward: "Rewind",
    };
    const names = status.actions.map((action) => labels[action]);
    const value = !status.supported
      ? "Unavailable"
      : !status.enabled
        ? "Off"
        : names.join(" · ") || "No commands registered";
    $("#system-actions").textContent = value;
    $("#last-action").textContent = labels[status.lastCommand] || "None yet";
    $("#session-state").textContent = status.audioState || "System managed";
    $("#output-state").textContent = engine.output.status().wireless
      ? "AirPlay active"
      : "Choose in Control Centre";
  }
  function systemPanel() {
    pages.insertAdjacentHTML(
      "beforeend",
      '<h2>System playback</h2><dl id="system-info"><dt>Registered commands</dt><dd id="system-actions"></dd><dt>Last remote command</dt><dd id="last-action"></dd><dt>Audio session</dt><dd id="session-state"></dd><dt>Audio output</dt><dd id="output-state"></dd></dl><p>Play a song and try a headset control. iOS decides which commands and Now Playing views are available.</p>',
    );
    updateSystem();
  }
  engine.onSystemChange = updateSystem;
  function screen(i) {
    const previous = index;
    index = i;
    $("#settings-title").textContent = i < 0 ? "Settings" : sections[i][0];
    $("#return").hidden = i < 0;
    home.hidden = i >= 0;
    pages.hidden = i < 0;
    $("#storage").hidden = i !== 5;
    $("#about").hidden = i !== 6;
    $("#history").hidden = i !== 4;
    $("#feedback").textContent = "";
    if (i < 0) {
      home.innerHTML = sections
        .map(
          ([title, k], j) =>
            '<button data-section="' +
            j +
            '">' +
            icon(k) +
            "<span>" +
            title +
            "</span>" +
            icon("Right") +
            "</button>",
        )
        .join("");
      if (previous >= 0) home.children[previous].focus();
    } else {
      const [, , rows, hint] = sections[i];
      pages.innerHTML =
        (rows.length
          ? '<div class="group">' + rows.map(row).join("") + "</div>"
          : "") + (hint ? "<p>" + hint + "</p>" : "");
      $("#return").focus();
      if (i === 3) systemPanel();
      if (i === 5) stats();
    }
    const body = $("#settings-body");
    body.scrollTop = 0;
    if (dialog.open) enter(body, i < 0 ? "back" : "forward");
  }
  function back() {
    if (index >= 0) screen(-1);
    else dialog.close();
  }
  $("#menu").onclick = () => {
    screen(-1);
    dialog.showModal();
    enter($("#settings-body"), "sheet");
  };
  home.onclick = (e) => {
    const button = e.target.closest("button");
    if (button) screen(Number(button.dataset.section));
  };
  $("#return").innerHTML = icon("Back") + "Settings";
  $("#return").onclick = back;
  dialog.onclose = () => {
    $("#settings-body").scrollTop = 0;
    $("#menu").focus({ preventScroll: true });
  };
  dialog.oncancel = (e) => {
    if (index >= 0) {
      e.preventDefault();
      screen(-1);
    }
  };
  for (const id of ["add", "browse", "export", "restore"])
    $("#" + id).addEventListener("click", () => dialog.close());
  function update(data) {
    const saved = change(data);
    appearance();
    apply();
    updateSystem();
    if (!saved)
      $("#feedback").textContent =
        "Preferences apply for this session only. Storage is unavailable.";
  }
  pages.onchange = (e) => {
    const key = e.target.dataset.key;
    if (key)
      update({
        [key]: choices[key] ? choices[key][e.target.value] : e.target.checked,
      });
  };
  $("#reset").onclick = () => {
    if (
      confirm("Reset settings? Your library, playlists and history will stay.")
    ) {
      update(defaults);
      $("#feedback").textContent = "Default settings restored.";
    }
  };
  $("#history").onclick = () => {
    if (confirm("Clear Recently Played on this device?")) {
      clear();
      $("#feedback").textContent = "Listening history cleared.";
    }
  };
  $("#remove").onclick = () => {
    if (
      confirm(
        "Remove all imported copies from Loop? Originals, folder tracks, favourites and playlist references will stay.",
      )
    ) {
      dialog.close();
      remove();
    }
  };
  $("#refresh").onclick = () => {
    dialog.close();
    refresh();
  };
  $("#check").onclick = async () => {
    const output = $("#update");
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      await reg.update();
      output.textContent = reg.waiting
        ? "Update ready. Close all Loop windows and reopen."
        : reg.installing
          ? "Downloading update…"
          : "Loop is up to date.";
    } catch {
      output.textContent = "Unable to check. Try again while online.";
    }
  };
  return back;
}
