import {
  useLayoutEffect,
  useRef,
  type ReactNode,
  type PointerEvent as Pointer,
} from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { Icon } from "./Shared.tsx";
import { enter } from "../gestures/motion.ts";
import { closeSettings, player, push, useUI } from "../stores/navigation.ts";

type View = { title: string; node: ReactNode };
const useTools = create<{
  views: View[];
  undo?: { text: string; run: () => void };
}>(() => ({ views: [] }));
export function panel(title: string, node: ReactNode) {
  useTools.setState((s) => ({ views: [...s.views, { title, node }] }));
}
export function closePanel() {
  useTools.setState({ views: [] });
}
function previous() {
  useTools.setState((s) => ({ views: s.views.slice(0, -1) }));
}
export function leaveMenus() {
  closePanel();
  if (player.open) player.close();
  if (useUI.getState().settings !== null) closeSettings();
}
export function visit(section: string, group = "") {
  leaveMenus();
  push(section, group);
}
let expiry: number;
export function undo(text: string, run: () => void) {
  clearTimeout(expiry);
  useTools.setState({ undo: { text, run } });
  expiry = window.setTimeout(
    () => useTools.setState({ undo: undefined }),
    6000,
  );
}
function Undo() {
  const u = useTools((s) => s.undo),
    sheet = useUI((s) => s.sheet);
  const visible = useTools((s) => s.views.length > 0);
  if (!u || visible) return null;
  return createPortal(
    <div className="undo" role="status">
      <span>{u.text}</span>
      <button
        onClick={() => {
          clearTimeout(expiry);
          useTools.setState({ undo: undefined });
          u.run();
        }}
      >
        Undo
      </button>
    </div>,
    sheet && player.open ? player : document.body,
  );
}
function ToolPanel() {
  const views = useTools((s) => s.views),
    view = views.at(-1);
  const dialog = useRef<HTMLDialogElement>(null);
  const origin = useRef<[number, number] | null>(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node || !view) return;
    if (!node.open) node.showModal();
    node.scrollTop = 0;
    node.querySelector("h1")?.focus({ preventScroll: true });
    enter(node, views.length > 1 ? "forward" : "sheet");
  }, [view]);
  if (!view) return null;
  return (
    <dialog
      className="tool"
      aria-labelledby="tool-title"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        previous();
      }}
      onTouchStart={(e) => {
        const p = e.touches[0];
        origin.current =
          e.touches.length === 1 &&
          !(e.target as Element).closest(
            "select,input,textarea,button,.calendar,.horizontal",
          )
            ? [p.clientX, p.clientY]
            : null;
      }}
      onTouchEnd={(e) => {
        const o = origin.current,
          p = e.changedTouches[0];
        if (o && p.clientX - o[0] > 95 && Math.abs(p.clientY - o[1]) < 42)
          previous();
        origin.current = null;
      }}
    >
      <div className="tool-top">
        <button
          aria-label={views.length > 1 ? "Back" : "Close"}
          onClick={previous}
        >
          <Icon name={views.length > 1 ? "Back" : "Remove"} />
        </button>
        <h1 id="tool-title" tabIndex={-1}>
          {view.title}
        </h1>
      </div>
      <div className="tool-content" key={views.length}>
        {view.node}
      </div>
    </dialog>
  );
}
export function Panels() {
  return createPortal(
    <>
      <ToolPanel />
      <Undo />
    </>,
    document.body,
  );
}
export function RowButton({
  children,
  onClick,
  disabled = false,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button className="tool-row" disabled={disabled} onClick={onClick}>
      <span>{children}</span>
      <Icon name="Right" />
    </button>
  );
}
export function hold(action: () => void) {
  let timer: number,
    x = 0,
    y = 0,
    held = false;
  const stop = () => clearTimeout(timer);
  return {
    onPointerDown: (e: Pointer) => {
      if (e.button !== 0) return;
      stop();
      held = false;
      x = e.clientX;
      y = e.clientY;
      const node = e.currentTarget;
      timer = window.setTimeout(() => {
        if (node.isConnected) {
          held = true;
          action();
        }
      }, 480);
    },
    onPointerMove: (e: Pointer) => {
      if (Math.abs(x - e.clientX) + Math.abs(y - e.clientY) > 12) stop();
    },
    onPointerLeave: stop,
    onPointerUp: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      stop();
      if (!held) {
        held = true;
        action();
      }
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (held) {
        held = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };
}
export function DragHandle({
  index,
  move,
}: {
  index: number;
  move: (i: number, j: number) => void;
}) {
  const target = useRef<HTMLElement | null>(null);
  const reset = () => {
    target.current?.classList.remove("drop");
    target.current = null;
  };
  return (
    <button
      className="drag"
      aria-label="Drag to reorder"
      tabIndex={-1}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const dialog = e.currentTarget.closest("dialog")!;
        if (e.clientY > innerHeight - 52) dialog.scrollTop += 12;
        if (e.clientY < 80) dialog.scrollTop -= 12;
        const row = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest<HTMLElement>("[data-move]");
        reset();
        if (row && dialog.contains(row)) {
          row.classList.add("drop");
          target.current = row;
        }
      }}
      onPointerCancel={reset}
      onLostPointerCapture={reset}
      onPointerUp={() => {
        const i = Number(target.current?.dataset.move);
        reset();
        if (Number.isInteger(i) && i !== index) move(index, i);
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path
          d="M4 7h16M4 12h16M4 17h16"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="2"
        />
      </svg>
    </button>
  );
}
