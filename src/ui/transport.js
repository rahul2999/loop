import { prefs } from "../settings.js";
import { btn, icon } from "./icons.js";

export function clock(seconds) {
  const s = Math.floor(Math.max(0, seconds));
  const pad = (n) => String(n).padStart(2, "0");
  const minutes = Math.floor(s / 60);
  return (
    (minutes >= 60
      ? Math.floor(minutes / 60) + ":" + pad(minutes % 60)
      : minutes) +
    ":" +
    pad(s % 60)
  );
}

export function transport(queue, action) {
  const mode = (name, label, active, graphic) =>
    btn(name, label, graphic, 'class="mode" aria-pressed="' + active + '"');
  return (
    '<div class="controls">' +
    mode("shuffle", "Shuffle", queue.shuffled, icon("Shuffle")) +
    btn(
      "prev",
      "Previous",
      icon("Previous"),
      'aria-description="Hold to rewind"',
    ) +
    btn("toggle", action, icon(action), 'class="primary"') +
    btn(
      "next",
      "Next",
      icon("Next"),
      'aria-description="Hold to fast-forward"',
    ) +
    mode(
      "repeat",
      ["Repeat off", "Repeat all", "Repeat one"][queue.repeat],
      Boolean(queue.repeat),
      icon("Repeat") + (queue.repeat === 2 ? '<span class="one">1</span>' : ""),
    ) +
    "</div>"
  );
}

export function seek(audio, delta) {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  audio.currentTime = Math.max(
    0,
    Math.min(audio.duration - 0.01, audio.currentTime + delta),
  );
}

// A short press follows the regular click handler. After scanning, consume
// only the click produced by that same gesture.
export function connectTransport(root, getAudio) {
  let hold, interval, suppress, target, pointer, source;
  const stop = () => {
    clearTimeout(hold);
    clearInterval(interval);
    target = null;
  };
  root.addEventListener("pointerdown", (e) => {
    const audio = typeof getAudio === "function" ? getAudio() : getAudio;
    if (e.button !== 0 || !e.isPrimary) return;
    stop();
    suppress = null;
    const button = e.target.closest('[data-do="next"],[data-do="prev"]');
    if (!button || !Number.isFinite(audio.duration)) return;
    pointer = e.pointerId;
    target = button;
    source = audio.src;
    button.setPointerCapture?.(pointer);
    const scan = () => {
      if (!button.isConnected || source !== audio.src) {
        stop();
        return;
      }
      suppress = button;
      seek(
        audio,
        button.dataset.do === "next" ? prefs.interval : -prefs.interval,
      );
    };
    hold = setTimeout(() => {
      scan();
      if (target) interval = setInterval(scan, 300);
    }, 450);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    root.addEventListener(type, (e) => {
      if (pointer === e.pointerId) stop();
    });
  }
  root.addEventListener(
    "click",
    (e) => {
      if (suppress && suppress.contains(e.target) && e.detail > 0) {
        e.preventDefault();
        e.stopPropagation();
      }
      suppress = null;
    },
    true,
  );
  root.addEventListener("contextmenu", (e) => {
    if (e.target.closest('[data-do="next"],[data-do="prev"]'))
      e.preventDefault();
  });
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", stop);
}
