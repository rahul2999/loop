// Only cancel our own transition, never a control's press or focus feedback.
const transitions = new WeakMap<Element, Animation>();
const ease = "cubic-bezier(.22,.82,.22,1)";
export const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function cancel(node: Element) {
  transitions.get(node)?.cancel();
  transitions.delete(node);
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
  const animation = node.animate(frames, { duration, easing });
  transitions.set(node, animation);
  animation.onfinish = () => {
    if (transitions.get(node) !== animation) return;
    transitions.delete(node);
    finish?.();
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
  node.style.transform = "translate" + axis + "(" + offset + "px)" + tilt;
  if (axis === "Y" && offset > 0) node.style.borderRadius = "24px";
}
function release(node: HTMLElement) {
  const transform = node.style.transform || "none";
  const borderRadius = node.style.borderRadius;
  node.style.removeProperty("transform");
  node.style.removeProperty("border-radius");
  return { transform, borderRadius: borderRadius || "0px" };
}
export function settle(node: HTMLElement) {
  play(
    node,
    [
      release(node),
      { transform: "none", borderRadius: getComputedStyle(node).borderRadius },
    ],
    180,
  );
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
    110,
    back,
  );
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
