import { icon, esc, cover, btn } from "./icons.js";
import { desc } from "./library.js";
const $ = (s) => document.querySelector(s);
let audio = $("audio");
const player = $("#player");
import { prefs } from "../settings.js";
import { clock, transport, connectTransport, seek } from "./transport.js";
connectTransport(player, () => audio);
connectTransport($("#mini"), () => audio);
const back = () =>
  btn("open", "Back to player", icon("Back") + "Now Playing", 'class="inline"');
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
          "<span>" + label + "</span>" + (m === deadline ? icon("Check") : ""),
          'class="row"',
        ),
      )
      .join("") +
    "</div>" +
    (deadline > 0 ? "<p>Stops at " + sleepLabel(deadline) + "</p>" : "")
  );
}
export function paint(engine) {
  audio = engine.audio;
  const q = engine.queue,
    t = q.track;
  if (!t) {
    $("#mini").replaceChildren();
    return;
  }
  const focus = document.activeElement;
  const restoreFocus = focus?.dataset?.do;
  const container = focus?.closest?.("#mini, #player");
  const action = audio.paused ? "Play" : "Pause";
  $("#mini").innerHTML =
    btn("open", "Now Playing", cover(t, "mini-art") + desc(t), 'class="row"') +
    btn("toggle", action) +
    btn("next", "Next");
  time();
  if (container?.id === "mini" && restoreFocus)
    container
      .querySelector('[data-do="' + restoreFocus + '"]')
      ?.focus({ preventScroll: true });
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
  const { visible, wireless } = engine.output.status();
  const route = visible
    ? btn(
        "route",
        wireless ? "AirPlay active. Choose output" : "Choose AirPlay output",
        icon("AirPlay"),
        'class="route" aria-pressed="' + wireless + '"',
      )
    : "";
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
    '</div><div class="timeline"><input aria-label="Playback position" type="range" min="0" step=".1"><div class="between"><small id="elapsed"></small><small id="remaining"></small></div></div>' +
    transport(q, action) +
    '<div class="tools' +
    (visible ? " with-route" : "") +
    '">' +
    btn(
      "timer",
      "Sleep timer",
      icon("Timer") + sleepLabel(engine.deadline),
      'class="inline"',
    ) +
    route +
    btn(
      "queue",
      "Queue",
      icon("Queue") +
        'Queue <span class="count">' +
        (q.items.length - q.index - 1) +
        "</span>",
      'class="inline"',
    ) +
    "</div>";
  tint();
  if (container === player && restoreFocus)
    player
      .querySelector('[data-do="' + restoreFocus + '"]')
      ?.focus({ preventScroll: true });
  const rail = $(".timeline input");
  rail.onkeydown = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    seek(audio, e.key === "ArrowLeft" ? -prefs.interval : prefs.interval);
    time();
  };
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
export function time() {
  const rail = $(".timeline input");
  const d = audio.duration,
    valid = Number.isFinite(d) && d > 0;
  const percent = (t) =>
    valid ? Math.min(100, Math.max(0, (t * 100) / d)) + "%" : "0%";
  $("#mini").style.setProperty("--played", percent(audio.currentTime));
  if (!rail || !player.open) return;
  const pos = rail.dataset.preview ? Number(rail.value) : audio.currentTime;
  rail.style.setProperty("--played", percent(pos));
  rail.disabled = !valid;
  rail.max = valid ? d : 0;
  if (!rail.dataset.preview) rail.value = pos;
  $("#elapsed").textContent = clock(pos);
  $("#remaining").textContent = rail.disabled
    ? "–:––"
    : "−" + clock(Math.max(0, d - pos));
  rail.setAttribute(
    "aria-valuetext",
    clock(pos) + (valid ? " of " + clock(d) : ""),
  );
}

function tint() {
  player.style.removeProperty("--tint");
  const image = player.querySelector(".hero img");
  if (!prefs.tint || !image) return;
  image.onload = () => {
    if (!image.isConnected) return;
    try {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.drawImage(image, 0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      player.style.setProperty(
        "--tint",
        "color-mix(in srgb, rgb(" +
          [r, g, b].join(",") +
          ") 14%, var(--paper))",
      );
    } catch {}
  };
  if (image.complete) image.onload();
}
