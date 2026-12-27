import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { clock } from "../services/transport.ts";
import { prefs } from "../settings.ts";
import { engine, seekTo, useClock } from "../stores/playback.ts";

type Drag = {
  id: number;
  x: number;
  y: number;
  secondsPerPixel: number;
  position: number;
  source: string;
};
const thumbRadius = 7; // Half of the unscaled 14px native range thumb.

export function Timeline() {
  const { position, duration } = useClock();
  const rail = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  useEffect(() => {
    // The native touch slider can keep dragging underneath the pointer
    // preview and fire a second change on release. React touch listeners
    // are passive, so cancel this default only on the active range input.
    const input = rail.current!;
    const preventDrag = (e: TouchEvent) => {
      if (drag.current && e.cancelable) e.preventDefault();
    };
    input.addEventListener("touchstart", preventDrag, { passive: false });
    return () => input.removeEventListener("touchstart", preventDrag);
  }, []);
  const [preview, setPreview] = useState<{ at: number; scale: number }>();
  const at = preview?.at ?? position;
  const fraction = duration ? at / duration : 0;
  const style = {
    "--played": `calc(${thumbRadius}px + (100% - ${2 * thumbRadius}px) * ${fraction})`,
  } as CSSProperties;

  function move(event: PointerEvent<HTMLInputElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const offset = event.clientY - d.y;
    const scale = offset > 110 ? 0.04 : offset > 46 ? 0.25 : 1;
    d.position = Math.max(
      0,
      Math.min(
        duration,
        d.position + (event.clientX - d.x) * d.secondsPerPixel * scale,
      ),
    );
    d.x = event.clientX;
    return { at: Math.round(d.position * 100) / 100, scale };
  }
  function start(event: PointerEvent<HTMLInputElement>) {
    if (!event.isPrimary || event.button !== 0 || !duration) return;
    event.preventDefault();
    const input = event.currentTarget;
    input.setPointerCapture(event.pointerId);
    const rect = input.getBoundingClientRect();
    const width = Math.max(1, rect.width - 2 * thumbRadius);
    const left = rect.left + thumbRadius;
    // Preserve the grab point on the thumb. A tap elsewhere jumps to that time.
    const grabbed =
      Math.abs(event.clientX - (left + width * fraction)) <= thumbRadius;
    drag.current = {
      id: event.pointerId,
      x: grabbed ? event.clientX : left,
      y: event.clientY,
      position: grabbed ? at : 0,
      secondsPerPixel: duration / width,
      source: engine.audio.src,
    };
    setPreview(move(event));
  }
  function end(event: PointerEvent<HTMLInputElement>) {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (event.type === "pointerup" && engine.audio.src === d.source) {
      const target = move(event);
      if (target) seekTo(target.at);
    }
    drag.current = null;
    setPreview(undefined);
  }
  return (
    <div className="timeline">
      <input
        ref={rail}
        type="range"
        aria-label="Playback position"
        aria-valuetext={clock(at) + (duration ? " of " + clock(duration) : "")}
        style={style}
        min="0"
        max={duration}
        step=".01"
        value={at}
        disabled={!duration}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          const step = e.key === "ArrowLeft" ? -prefs.interval : prefs.interval;
          seekTo(Math.min(duration - 0.01, position + step));
        }}
        onChange={(e) => {
          const value = e.currentTarget.valueAsNumber;
          if (!drag.current && Math.abs(value - position) > 0.005)
            seekTo(value);
        }}
        onPointerDown={start}
        onPointerMove={(e) => {
          const value = move(e);
          if (value) setPreview(value);
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      />
      <div className="between">
        <small id="elapsed">{clock(at)}</small>
        {preview && preview.scale < 1 && (
          <small>Fine · {preview.scale * 100}%</small>
        )}
        <small id="remaining">
          {duration ? "−" + clock(duration - at) : "–:––"}
        </small>
      </div>
    </div>
  );
}
