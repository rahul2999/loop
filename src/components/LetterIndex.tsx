import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { LetterStop } from "../library/letters.ts";

type Props = { stops: LetterStop[]; jump: (index: number) => void };

export function LetterIndex({ stops, jump }: Props) {
  const [letter, setLetter] = useState("");
  const [preview, setPreview] = useState(false);
  const current = Math.max(
    0,
    stops.findIndex((stop) => stop.letter === letter),
  );
  const dragging = useRef<{ pointer: number; slot: number } | null>(null);
  const hide = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(hide.current), []);

  function finish() {
    dragging.current = null;
    clearTimeout(hide.current);
    hide.current = window.setTimeout(() => setPreview(false), 360);
  }
  function select(slot: number) {
    clearTimeout(hide.current);
    const stop = stops[slot];
    setLetter(stop.letter);
    setPreview(true);
    jump(stop.index);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const drag = dragging.current;
    if (!drag || drag.pointer !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const index = Math.floor(
      ((e.clientY - box.top) * stops.length) / box.height,
    );
    const slot = Math.max(0, Math.min(stops.length - 1, index));
    if (slot === drag.slot) return;
    drag.slot = slot;
    select(slot);
  }
  // Portalling outside the animated screen keeps the strip fixed while scrolling.
  return createPortal(
    <div
      className="letter-index"
      role="slider"
      tabIndex={0}
      aria-label="Jump to letter"
      aria-orientation="vertical"
      aria-valuemin={1}
      aria-valuemax={stops.length}
      aria-valuenow={current + 1}
      aria-valuetext={stops[current].letter}
      style={{ height: stops.length * 21 }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = { pointer: e.pointerId, slot: -1 };
        move(e);
      }}
      onPointerMove={move}
      onLostPointerCapture={(e) => {
        if (e.pointerId === dragging.current?.pointer) finish();
      }}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        const keys: Record<string, number> = {
          Home: 0,
          End: stops.length - 1,
          ArrowDown: current + 1,
          ArrowRight: current + 1,
          ArrowUp: current - 1,
          ArrowLeft: current - 1,
        };
        const slot =
          keys[e.key] ??
          stops.findIndex((s) => s.letter === e.key.toUpperCase());
        if (slot < 0 || slot >= stops.length) return;
        e.preventDefault();
        select(slot);
        finish();
      }}
    >
      {stops.map((stop) => (
        <span aria-hidden="true" key={stop.letter}>
          {stop.letter}
        </span>
      ))}
      {preview && <b aria-hidden="true">{stops[current].letter}</b>}
    </div>,
    document.body,
  );
}
