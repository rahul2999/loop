// Only cancel our own transition, never a control's press or focus feedback.
const transitions = new WeakMap<Element, Animation>();
const ease = "cubic-bezier(.22,.82,.22,1)";
export const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function cancel(node: Element) {
  const active = transitions.get(node);
  if (!active) return;
  active.cancel();
  transitions.delete(node);
  node.removeAttribute?.("data-exiting");
}
function play(
  node: Element | null,
  frames: Keyframe[],
  duration: number,
  finish?: () => void,
  easing = ease,
) {
  if (!node) return;
  cancel(node);
  if (reduced() || !node.animate) {
    finish?.();
    return;
  }
  const animation = node.animate(frames, {
    duration,
    easing,
    fill: finish ? "forwards" : "none",
  });
  transitions.set(node, animation);
  animation.onfinish = () => {
    if (transitions.get(node) !== animation) return;
    transitions.delete(node);
    if (finish) {
      finish();
      animation.cancel();
    }
  };
}

export function enter(
  node: Element,
  kind: "forward" | "back" | "tab" | "tabBack" | "sheet" | "expand" = "forward",
) {
  const from = {
    forward: "translate3d(44px,0,0)",
    back: "translate3d(-30px,0,0)",
    tab: "translate3d(16px,0,0)",
    tabBack: "translate3d(-16px,0,0)",
    sheet: "translate3d(0,18%,0) scale(.97)",
    expand: "translate3d(0,45%,0) scale(.88)",
  }[kind];
  play(
    node,
    [
      { transform: from, opacity: 0.12 },
      { opacity: 1, offset: 0.65 },
      { transform: "none", opacity: 1 },
    ],
    kind === "expand" ? 340 : kind.startsWith("tab") ? 190 : 255,
  );
}

export function artworkZoom(node: HTMLElement, from: DOMRect) {
  cancel(node);
  const to = node.getBoundingClientRect();
  if (!to.width || !from.width) return;
  const dx = from.left + from.width / 2 - to.left - to.width / 2;
  const dy = from.top + from.height / 2 - to.top - to.height / 2;
  play(
    node,
    [
      {
        transform:
          "translate3d(" +
          dx +
          "px," +
          dy +
          "px,0) scale(" +
          from.width / to.width +
          ")",
      },
      { transform: "none" },
    ],
    340,
  );
}
export function trackMotion(
  art: Element | null,
  info: Element | null,
  direction: number,
) {
  const x = direction * 42;
  play(
    art,
    [
      { transform: "translate3d(" + x + "px,0,0) scale(.95)", opacity: 0.4 },
      { transform: "none", opacity: 1 },
    ],
    255,
  );
  play(
    info,
    [
      { transform: "translate3d(" + x / 2 + "px,0,0)", opacity: 0 },
      { transform: "none", opacity: 1 },
    ],
    235,
  );
}
export function pulse(node: Element | null) {
  play(
    node,
    [
      { transform: "scale(.78)" },
      { transform: "scale(1.18)" },
      { transform: "none" },
    ],
    255,
  );
}
export function drag(node: HTMLElement, axis: string, offset: number) {
  cancel(node);
  if (reduced()) return;
  const tilt =
    axis === "X" && node.dataset.interactive
      ? " perspective(900px) rotateY(" +
        Math.max(-8, Math.min(8, offset / 9)) +
        "deg)"
      : "";
  node.style.transform =
    (axis === "X"
      ? `translate3d(${offset}px,0,0)`
      : `translate3d(0,${offset}px,0)`) + tilt;
  if (axis === "Y" && offset > 0) node.style.borderRadius = "24px";
}
function release(node: HTMLElement) {
  const transform = node.style.transform || "none";
  const borderRadius = node.style.borderRadius;
  node.style.removeProperty("transform");
  node.style.removeProperty("border-radius");
  return borderRadius ? { transform, borderRadius } : { transform };
}
export function settle(node: HTMLElement) {
  play(node, [release(node), { transform: "none" }], 180);
}
export function finishBack(node: HTMLElement, back: () => void) {
  const start = release(node);
  play(
    node,
    [
      start,
      {
        opacity: 0,
        transform:
          start.transform === "none"
            ? "none"
            : start.transform + " translateX(54px)",
      },
    ],
    160,
    back,
  );
}
// Modal sheets already have their destination behind them. Continue the
// drag off the right edge, keeping the underlying player or library still.
export function slideOut(
  dialog: HTMLDialogElement,
  close: () => void,
  distance: number,
  elapsed: number,
) {
  const mode = dialog.dataset.mode;
  const end = (window.innerWidth + dialog.offsetWidth) / 2 + 20;
  const speed = distance / Math.max(elapsed, 1);
  const duration = Math.min(
    280,
    Math.max(135, (end - distance) / Math.max(1.05, speed)),
  );
  play(
    dialog,
    [release(dialog), { transform: `translate3d(${end}px,0,0)` }],
    duration,
    () => {
      if (dialog.open && dialog.dataset.mode === mode) close();
      delete dialog.dataset.exiting;
    },
    "cubic-bezier(.18,.63,.32,1)",
  );
  if (transitions.has(dialog)) dialog.dataset.exiting = "";
}

export function dismiss(
  dialog: HTMLDialogElement,
  close = () => dialog.close(),
) {
  const mode = dialog.dataset.mode;
  const end = {
    transform: "translate3d(0,85%,0) scale(.92)",
    borderRadius: "32px",
    opacity: 0,
  };
  play(
    dialog,
    [release(dialog), end],
    225,
    () => {
      if (dialog.open && dialog.dataset.mode === mode) close();
    },
    "cubic-bezier(.35,0,.28,1)",
  );
}
