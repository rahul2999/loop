import { prefs } from "../settings.ts";

export function clock(seconds: number) {
  const s = Math.floor(Math.max(0, seconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor(s / 60);
  return (
    (minutes >= 60
      ? Math.floor(minutes / 60) + ":" + pad(minutes % 60)
      : minutes) +
    ":" +
    pad(s % 60)
  );
}

export const repeatLabel = (repeat: number) =>
  ["Repeat off", "Repeat all", "Repeat one"][repeat];
export function seek(audio: HTMLAudioElement, delta: number) {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
  audio.currentTime = Math.max(
    0,
    Math.min(audio.duration - 0.01, audio.currentTime + delta),
  );
}

// A short press follows the regular click handler. After scanning, consume
// only the click produced by that same gesture.
export function connectTransport(
  root: HTMLElement,
  getAudio: () => HTMLAudioElement,
) {
  let hold: number | undefined,
    interval: number | undefined,
    suppress: HTMLElement | null,
    target: HTMLElement | null,
    pointer: number,
    source: string;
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
    const button = (e.target as Element).closest<HTMLElement>(
      '[data-do="next"],[data-do="prev"]',
    );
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
  for (const type of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const) {
    root.addEventListener(type, (e) => {
      if (pointer === e.pointerId) stop();
    });
  }
  root.addEventListener(
    "click",
    (e) => {
      if (suppress && suppress.contains(e.target as Node) && e.detail > 0) {
        e.preventDefault();
        e.stopPropagation();
      }
      suppress = null;
    },
    true,
  );
  root.addEventListener("contextmenu", (e) => {
    if (
      (e.target as Element).closest<HTMLElement>(
        '[data-do="next"],[data-do="prev"]',
      )
    )
      e.preventDefault();
  });
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", stop);
}
