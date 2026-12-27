import { useState, useRef, useLayoutEffect, type CSSProperties } from "react";
import { Action, Icon, Cover, Details } from "../components/Shared.tsx";
import {
  engine,
  q,
  notice,
  useLoop,
  useClock,
  like,
  queueChanged,
} from "../stores/playback.ts";
import { show, player, playerBack } from "../stores/navigation.ts";
import { trackMotion, pulse } from "../gestures/motion.ts";
import { clock, repeatLabel, seek } from "../services/transport.ts";
import { prefs } from "../settings.ts";

import { visit } from "../components/Panel.tsx";
import { albumId } from "../library/catalog.ts";
function Timeline() {
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    at: number;
    length: number;
    scale: number;
  } | null>(null);
  function scrub(e: React.PointerEvent<HTMLInputElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const offset = e.clientY - d.y;
    d.scale = offset > 110 ? 0.04 : offset > 46 ? 0.25 : 1;
    d.at = Math.max(
      0,
      Math.min(
        duration,
        d.at + ((e.clientX - d.x) / d.length) * duration * d.scale,
      ),
    );
    d.x = e.clientX;
    setPreview(d.at);
  }
  const { position, duration } = useClock();
  const [preview, setPreview] = useState<number>();
  const at = preview ?? position;
  const style = {
    "--played": (duration ? (100 * at) / duration : 0) + "%",
  } as CSSProperties;
  return (
    <div className="timeline">
      <input
        type="range"
        aria-label="Playback position"
        aria-valuetext={clock(at) + (duration ? " of " + clock(duration) : "")}
        style={style}
        min="0"
        max={duration}
        step=".1"
        value={at}
        disabled={!duration}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          seek(
            engine.audio,
            e.key === "ArrowLeft" ? -prefs.interval : prefs.interval,
          );
        }}
        onChange={(e) => {
          if (!drag.current) engine.audio.currentTime = e.target.valueAsNumber;
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const box = e.currentTarget.getBoundingClientRect();
          drag.current = {
            id: e.pointerId,
            x: box.left,
            y: e.clientY,
            at: 0,
            length: box.width,
            scale: 1,
          };
          scrub(e);
        }}
        onPointerMove={scrub}
        onPointerCancel={() => {
          drag.current = null;
          setPreview(undefined);
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          scrub(e);
          engine.audio.currentTime = d.at;
          drag.current = null;
          setPreview(undefined);
        }}
      />
      <div className="between">
        <small id="elapsed">{clock(at)}</small>
        {drag.current && drag.current.scale < 1 && (
          <small>Fine · {drag.current.scale * 100}%</small>
        )}
        <small id="remaining">
          {duration ? "−" + clock(duration - at) : "–:––"}
        </small>
      </div>
    </div>
  );
}
function Toggle({ primary = false }) {
  const action = engine.audio.paused ? "Play" : "Pause";
  return (
    <Action
      id="toggle"
      icon={action}
      label={action}
      className={primary ? "primary" : undefined}
      onClick={engine.toggle}
    />
  );
}
function Next() {
  return (
    <Action
      id="next"
      label="Next"
      icon="Next"
      aria-description="Hold to fast-forward"
      onClick={() => engine.step(1)}
    />
  );
}
export function Mini() {
  useLoop((s) => s.playback);
  const t = q.track;
  if (!t) return null;
  return (
    <>
      <Action
        id="open"
        label="Now Playing"
        className="row"
        onClick={() => show("playing")}
      >
        <Cover t={t} kind="mini-art" />
        <Details key={t.id} t={t} />
      </Action>
      <Toggle />
      <Next />
    </>
  );
}
function Controls() {
  return (
    <div className="controls">
      <Action
        id="shuffle"
        label="Shuffle"
        className="mode"
        aria-pressed={q.shuffled}
        icon="Shuffle"
        onClick={() => {
          q.toggleShuffle();
          queueChanged();
        }}
      />
      <Action
        id="prev"
        label="Previous"
        icon="Previous"
        aria-description="Hold to rewind"
        onClick={() => engine.step(-1)}
      />
      <Toggle primary />
      <Next />
      <Action
        id="repeat"
        label={repeatLabel(q.repeat)}
        className="mode"
        aria-pressed={!!q.repeat}
        icon="Repeat"
        onClick={() => {
          q.repeat = (q.repeat + 1) % 3;
          queueChanged();
        }}
      >
        {q.repeat === 2 && <span className="one">1</span>}
      </Action>
    </div>
  );
}
function sleepLabel(deadline: number) {
  if (deadline === -1) return "End of track";
  if (!deadline) return "Sleep";
  return new Date(deadline).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}
function tint(image: HTMLImageElement) {
  if (!prefs.tint || !image.isConnected) return;
  try {
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.drawImage(image, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    player.style.setProperty(
      "--tint",
      "color-mix(in srgb, rgb(" + [r, g, b].join(",") + ") 14%, var(--paper))",
    );
  } catch {}
}
export function NowPlaying() {
  const t = q.track;
  const last = useRef({ track: t, index: q.index });
  const [immersive, expand] = useState(false);
  const output = engine.output.status();
  useLayoutEffect(() => {
    if (last.current.track !== t)
      trackMotion(
        player.querySelector(".hero"),
        player.querySelector(".info"),
        q.index < last.current.index ? -1 : 1,
      );
    last.current = { track: t, index: q.index };
    player.style.removeProperty("--tint");
    const img = player.querySelector<HTMLImageElement>(".hero img");
    if (img?.complete) tint(img);
    return () => {
      player.style.removeProperty("--tint");
    };
  }, [t, prefs.tint]);
  if (!t) return null;
  return (
    <>
      <div className="player-toast" role="status" />
      <div className="top">
        <Action
          id="close"
          label="Collapse"
          icon="Collapse"
          onClick={() => playerBack()}
        />
        <div className="player-heading">
          <b>Now Playing</b>
          <small>
            {engine.range[0] !== undefined
              ? "A " +
                clock(engine.range[0]) +
                (engine.range[1] !== undefined
                  ? " · B " + clock(engine.range[1])
                  : " · Set B in options")
              : q.once
                ? "Play once"
                : q.index + 1 + " of " + q.items.length}
          </small>
        </div>
        <Action
          id="options"
          label="Song options"
          icon="More"
          onClick={() => show("options", t)}
        />
      </div>
      <button
        className={"hero" + (immersive ? " immersive" : "")}
        aria-label={immersive ? "Show controls" : "Hide controls"}
        onClick={() => expand(!immersive)}
      >
        <Cover t={t} kind="art-face" onLoad={tint} />
      </button>
      <div className="between">
        <div className="info">
          <span>{t.title}</span>
          <small>
            <button onClick={() => visit("Artists", t.artist)}>
              {t.artist}
            </button>
            {t.album && t.album !== "Unknown album" && (
              <button onClick={() => visit("Albums", albumId(t))}>
                {t.album}
              </button>
            )}
          </small>
        </div>
        <Action
          id="heart"
          label="Favourite"
          aria-pressed={!!t.liked}
          onClick={(e) => {
            like(t);
            pulse(e.currentTarget.querySelector("svg"));
          }}
        >
          <Icon name="Favourite" fill={t.liked} />
        </Action>
      </div>
      <Timeline key={t.id} />
      <Controls />
      <div className={"tools" + (output.visible ? " with-route" : "")}>
        <Action
          id="timer"
          icon="Timer"
          label="Sleep timer"
          className="inline"
          onClick={() => show("timer")}
        >
          {sleepLabel(engine.deadline)}
        </Action>
        {output.visible && (
          <Action
            id="route"
            label={
              output.wireless
                ? "AirPlay active. Choose output"
                : "Choose AirPlay output"
            }
            icon="AirPlay"
            className="route"
            aria-pressed={output.wireless}
            onClick={() => {
              if (!engine.output.show()) {
                player.close();
                notice("Choose an audio output in Control Centre.");
              }
            }}
          />
        )}
        <Action
          id="queue"
          label="Queue"
          icon="Queue"
          className="inline"
          onClick={() => show("queue")}
        >
          Queue
        </Action>
      </div>
    </>
  );
}
