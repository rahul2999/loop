import { $ } from "./dom.ts";

const banner = $("#notification");
const message = $("#notice");
const close = $("#dismiss-notice");
let expiry: number | undefined;
let inProgress = false;
function dismiss() {
  clearTimeout(expiry);
  banner.hidden = true;
  message.textContent = "";
  inProgress = false;
}
close.onclick = dismiss;

// Progress stays visible until the operation finishes. A new result always
// replaces the old timer, including when the same folder is opened twice.
export function notice(
  text: string,
  kind: "message" | "progress" | "error" = "message",
) {
  clearTimeout(expiry);
  if (!text) return dismiss();
  inProgress = kind === "progress";
  close.hidden = inProgress;
  banner.hidden = false;
  message.textContent = text;
  if (!inProgress)
    expiry = window.setTimeout(dismiss, kind === "error" ? 10000 : 4500);
}
export function finishProgress() {
  if (inProgress) dismiss();
}

let toastTimer: number;
export function toast(text: string, duration = 2100) {
  const box = document.querySelector<HTMLElement>(
    "#player[open] .player-toast",
  );
  if (!box) return notice(text);
  box.textContent = text;
  box.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(
    () => box.classList.remove("visible"),
    duration,
  );
}
