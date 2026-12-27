// Only cancel our own transition, never a control's press or focus feedback.
const transitions = new WeakMap<Element, Animation>();
const ease = "cubic-bezier(.2,.78,.25,1)";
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
) {
  if (!node) return;
  cancel(node);
  if (reduced() || !node.animate) {
    finish?.();
    return;
  }
  const animation = node.animate(frames, { duration, easing: ease });
  transitions.set(node, animation);
  animation.onfinish = () => {
    if (transitions.get(node) !== animation) return;
    transitions.delete(node);
    finish?.();
  };
}

export function enter(
  node: Element,
  kind: "forward" | "back" | "tab" | "sheet" | "expand" = "forward",
) {
  const from = {
    forward: "translate3d(44px,0,0)",
    back: "translate3d(-30px,0,0)",
    tab: "translate3d(0,7px,0)",
    sheet: "translate3d(0,15%,0) scale(.975)",
    expand: "translate3d(0,48%,0) scale(.9)",
  }[kind];
  play(
    node,
    [
      { transform: from, opacity: 0.2 },
      { transform: "none", opacity: 1 },
    ],
    kind === "expand" ? 300 : kind === "tab" ? 160 : 220,
  );
}

export function trackMotion(
  art: Element | null,
  info: Element | null,
  direction: number,
) {
  const x = direction * 32;
  play(
    art,
    [
      { transform: "translate3d(" + x + "px,0,0) scale(.96)", opacity: 0.4 },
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
    210,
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
  node.style.transform = "translate" + axis + "(" + offset + "px)";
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
  const end = { transform: "translate3d(0,100%,0)", borderRadius: "24px" };
  play(dialog, [release(dialog), end], 215, () => {
    if (dialog.open && dialog.dataset.mode === mode) close();
  });
}
