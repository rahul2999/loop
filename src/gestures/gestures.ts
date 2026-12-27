type Kind = "skip" | "back" | "down" | "up";
type Back = (swiped?: boolean) => void;
type Area = {
  node: HTMLElement;
  art?: HTMLElement | null;
  back?: Back;
  dismiss?: boolean;
  slideOut?: boolean;
  expand?: boolean;
};
type Drag = Area & {
  id: number;
  x: number;
  y: number;
  time: number;
  kind: Kind | null;
  vertical: boolean;
  sign: number;
  extent: number;
};
type Actions = {
  player: HTMLDialogElement;
  settings: HTMLElement;
  libraryBack: Back;
  toolBack: Back;
  playerBack: Back;
  settingsBack: Back;
  expand: () => void;
  skip: (direction: number) => void;
};
import { prefs } from "../settings.ts";
import { drag, settle, dismiss, finishBack, slideOut } from "./motion.ts";

// Decide once per touch. A vertical scroll cannot turn into a skip halfway
// through the gesture, even if the finger later crosses the cover.
export function direction(x: number, y: number) {
  const ax = Math.abs(x),
    ay = Math.abs(y);
  if (Math.max(ax, ay) < 8) return null;
  if (ax > ay * 1.35) return x > 0 ? "right" : "left";
  if (ay > ax * 1.35) return y > 0 ? "down" : "up";
  return "diagonal";
}
export function completes(
  kind: Kind,
  distance: number,
  elapsed: number,
  extent: number,
) {
  const threshold =
    kind === "down"
      ? Math.min(144, extent * 0.18)
      : kind === "back"
        ? Math.min(114, extent * 0.28)
        : 55;
  return (
    distance >= threshold ||
    (distance >= 36 && elapsed > 0 && distance / elapsed >= 0.65)
  );
}
function select(start: Area, dir: string): Kind | null {
  if (start.art && (dir === "left" || dir === "right"))
    return prefs.swipe ? "skip" : null;
  if (dir === "right" && start.back) return "back";
  if (dir === "down" && start.dismiss) return "down";
  if (dir === "up" && start.expand) return "up";
  return null;
}

export function gestures({
  player,
  settings,
  libraryBack,
  toolBack,
  playerBack,
  settingsBack,
  expand,
  skip,
}: Actions) {
  const main = document.querySelector("main")!,
    mini = document.querySelector<HTMLElement>("#mini")!;
  let start: Drag | null = null;
  function context(target: Element): Area | undefined {
    if (
      target.closest(
        'input,select,textarea,a,[contenteditable],.letter-index,.calendar,.horizontal,.drag,.file-pick,.timeline,.controls,.tools,.shelf,[data-do="heart"],[data-do="toggle"],[data-do="next"],[data-do="prev"]',
      )
    )
      return;
    if (document.querySelector("#playlist-prompt[open], #folder-choice[open]"))
      return;
    const tool = document.querySelector<HTMLDialogElement>("dialog.tool[open]");
    if (tool) {
      if (!tool.contains(target)) return;
      return {
        node: tool,
        back: toolBack,
        slideOut: tool.dataset.mode === "tool",
      };
    }
    if (!settings.hidden && !player.open && !target.closest("footer")) {
      if (!settings.contains(target)) return;
      const root = document.getElementById("return")!.hidden;
      return {
        node: root ? settings : document.getElementById("settings-body")!,
        back: settingsBack,
      };
    }
    if (player.open) {
      if (!player.contains(target)) return;
      const panel = target.closest<HTMLDialogElement>("dialog.quick") || player;
      const playing = panel.dataset.mode === "playing";
      const short = ["options", "timer", "addMusic"].includes(
        panel.dataset.mode || "",
      );
      return {
        node: panel,
        back: playerBack,
        slideOut: panel.dataset.mode !== "queue",
        art: playing ? target.closest<HTMLElement>(".hero") : null,
        dismiss: (playing || short) && panel.scrollTop <= 0,
      };
    }
    if (target.closest('#mini [data-do="open"]'))
      return { node: mini, expand: true };
    if (
      !target.closest("footer,dialog,header") &&
      document.querySelector('header [data-do="back"]')
    )
      return { node: main, back: libraryBack };
  }
  function abort() {
    if (start?.kind) settle(start.node);
    start = null;
  }
  function begin(e: TouchEvent) {
    abort();
    if (e.touches.length !== 1) return;
    const area = context(e.target as Element);
    if (!area) return;
    const touch = e.touches[0];
    start = {
      ...area,
      id: touch.identifier,
      x: touch.clientX,
      y: touch.clientY,
      time: e.timeStamp,
      kind: null,
      vertical: false,
      sign: 1,
      extent: 0,
    };
  }
  function move(e: TouchEvent) {
    if (!start) return;
    const touch = e.touches[0];
    if (
      e.touches.length !== 1 ||
      touch.identifier !== start.id ||
      !e.cancelable
    )
      return abort();
    const x = touch.clientX - start.x,
      y = touch.clientY - start.y;
    if (!start.kind) {
      const dir = direction(x, y);
      if (!dir) return;
      start.kind = select(start, dir);
      if (!start.kind) return abort();
      if (start.kind === "skip") start.node = start.art!;
      start.vertical = start.kind === "up" || start.kind === "down";
      start.sign = dir === "up" || dir === "left" ? -1 : 1;
      start.extent = start.vertical
        ? window.innerHeight
        : start.node.clientWidth;
    }
    e.preventDefault();
    const distance = Math.max(0, (start.vertical ? y : x) * start.sign);
    const scale = {
      skip: 0.36,
      up: 0.32,
      back: start.slideOut ? 1 : 0.69,
      down: 0.92,
    }[start.kind];
    drag(
      start.node,
      start.vertical ? "Y" : "X",
      start.sign * scale * Math.min(distance, start.extent),
    );
  }
  function end(e: TouchEvent) {
    const s = start;
    if (!s?.kind) {
      start = null;
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch || touch.identifier !== s.id || e.touches.length) return abort();
    if (e.cancelable) e.preventDefault();
    const distance =
      s.sign * (s.vertical ? touch.clientY - s.y : touch.clientX - s.x);
    if (!completes(s.kind, distance, e.timeStamp - s.time, s.extent))
      return abort();
    start = null;
    if (s.kind === "down" && s.node instanceof HTMLDialogElement)
      return dismiss(s.node, () => playerBack(true));
    if (s.kind === "back") {
      const back = () => s.back!(true);
      if (s.slideOut && s.node instanceof HTMLDialogElement)
        return slideOut(s.node, back, distance, e.timeStamp - s.time);
      return finishBack(s.node, back);
    }
    settle(s.node);
    if (s.kind === "skip") skip(-s.sign);
    else if (s.kind === "up") expand();
  }
  document.addEventListener("touchstart", begin, {
    capture: true,
    passive: true,
  });
  document.addEventListener("touchmove", move, {
    capture: true,
    passive: false,
  });
  document.addEventListener("touchend", end, { capture: true, passive: false });
  document.addEventListener("touchcancel", abort, {
    capture: true,
    passive: true,
  });
  document.addEventListener("visibilitychange", abort);
  window.addEventListener("blur", abort);
  window.addEventListener("resize", abort);
}
