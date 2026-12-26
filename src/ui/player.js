import { icon, esc, cover, btn } from "./icons.js";
import { desc } from "./library.js";
const $ = (s) => document.querySelector(s);
const audio = $("audio"),
  player = $("#player");
const clock = (s) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const back = () => btn("open", "Back to player", "‹ Now Playing");
export function controls(i, first, last) {
  return (
    btn("up" + i, "Move up", icon("Up"), first ? "disabled" : "") +
    btn("down" + i, "Move down", icon("Down"), last ? "disabled" : "") +
    btn("remove" + i, "Remove", icon("Remove"))
  );
}
function drawQueue(q) {
  const now = q.track;
  const rows = q.items.slice(q.index + 1).map(({ track: t }, offset) => {
    const i = q.index + 1 + offset;
    return (
      '<div class="between editable">' +
      btn(
        "jump" + i,
        "Play " + esc(t.title).replaceAll('"', "&quot;"),
        cover(t) + desc(t),
        'class="row"',
      ) +
      controls(i, !offset, i === q.items.length - 1) +
      "</div>"
    );
  });
  return (
    back() +
    '<h1>Queue</h1><div class="row">' +
    cover(now) +
    desc(now) +
    '</div><div class="between"><h2>Up Next</h2>' +
    (rows.length ? btn("clear", "Clear upcoming songs", "Clear") : "") +
    "</div>" +
    (rows.join("") ||
      "<p>Choose Play Next or Add to Queue from a song’s menu.</p>")
  );
}
function sleepLabel(deadline) {
  if (deadline === -1) return "End of track";
  if (!deadline) return "Sleep";
  return new Date(deadline).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}
function timer(deadline) {
  return (
    back() +
    '<h1>Sleep timer</h1><div class="group">' +
    [
      [0, "Off"],
      [-1, "End of track"],
      ...[15, 30, 45, 60].map((m) => [m, m + " minutes"]),
    ]
      .map(([m, label]) =>
        btn(
          "sleep" + (m === -1 ? "End" : m),
          label,
          "<span>" + label + "</span>" + (m === deadline ? "✓" : ""),
          'class="row"',
        ),
      )
      .join("") +
    "</div>" +
    (deadline > 0 ? "<p>Stops at " + sleepLabel(deadline) + "</p>" : "")
  );
}
export function paint(engine) {
  const q = engine.queue,
    t = q.track;
  if (!t) return;
  const action = audio.paused ? "Play" : "Pause";
  $("#mini").innerHTML =
    btn("open", "Now Playing", cover(t) + desc(t), 'class="row"') +
    btn("toggle", action) +
    btn("next", "Next");
  if (!player.open) return;
  if (player.dataset.mode === "queue") {
    player.innerHTML = drawQueue(q);
    return;
  }
  if (player.dataset.mode === "timer") {
    player.innerHTML = timer(engine.deadline);
    return;
  }
  if (player.dataset.mode !== "playing") return;
  player.innerHTML =
    '<div class="top">' +
    btn("close", "Collapse") +
    "<b>Now Playing</b>" +
    btn("options", "Song options", icon("More")) +
    "</div>" +
    cover(t, "hero") +
    '<div class="between"><div class="info">' +
    desc(t) +
    "</div>" +
    btn(
      "heart",
      "Favourite",
      icon("Favourite", t.liked),
      'aria-pressed="' + !!t.liked + '"',
    ) +
    '</div><input aria-label="Seek" type="range" min="0" step=".1"><div class="between"><small id="elapsed"></small><small id="remaining"></small></div><div class="controls">' +
    btn(
      "shuffle",
      "Shuffle",
      icon("Shuffle"),
      'aria-pressed="' + q.shuffled + '"',
    ) +
    btn("prev", "Previous") +
    btn("toggle", action, icon(action), 'class="primary"') +
    btn("next", "Next") +
    btn(
      "repeat",
      ["Repeat off", "Repeat all", "Repeat one"][q.repeat],
      q.repeat === 2 ? "↻ 1" : icon("Repeat"),
      'aria-pressed="' + !!q.repeat + '"',
    ) +
    '</div><div class="tools">' +
    btn(
      "timer",
      "Sleep timer",
      icon("Timer") + sleepLabel(engine.deadline),
      'class="inline"',
    ) +
    btn("queue", "Queue", icon("Queue") + "Queue", 'class="inline"') +
    "</div>";
  const rail = $("input[type=range]");
  rail.oninput = () => {
    rail.dataset.preview = "1";
    time();
  };
  rail.onchange = () => {
    delete rail.dataset.preview;
    audio.currentTime = Number(rail.value);
  };
  rail.onpointercancel = () => {
    delete rail.dataset.preview;
    time();
  };
  time();
}
function time() {
  const rail = $("input[type=range]");
  if (!rail) return;
  const d = audio.duration,
    pos = rail.dataset.preview ? Number(rail.value) : audio.currentTime;
  rail.disabled = !Number.isFinite(d);
  rail.max = Number.isFinite(d) ? d : 0;
  if (!rail.dataset.preview) rail.value = pos;
  $("#elapsed").textContent = clock(pos);
  $("#remaining").textContent = rail.disabled
    ? "–:––"
    : "−" + clock(Math.max(0, d - pos));
  rail.setAttribute("aria-valuetext", clock(pos));
}
audio.ontimeupdate = audio.ondurationchange = time;
