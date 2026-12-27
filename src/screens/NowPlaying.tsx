import { useRef, useLayoutEffect } from "react";
import { Action, Icon, Cover, Details } from "../components/Shared.tsx";
import { engine, q, useLoop, like, queueChanged } from "../stores/playback.ts";
import { show, player, playerBack } from "../stores/navigation.ts";
import { trackMotion, pulse } from "../gestures/motion.ts";
import { clock, repeatLabel } from "../services/transport.ts";
import {
  PlayerArtwork,
  usePlayerColours,
} from "../components/PlayerArtwork.tsx";
import { visit } from "../components/Panel.tsx";
import { albumId } from "../library/catalog.ts";
import { Timeline } from "../components/Timeline.tsx";
import { toast } from "../services/notices.ts";

// Some iPhone and iPad web apps only expose output selection in Control Centre.
const appleMobile =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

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
  usePlayerColours(t);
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
export function NowPlaying() {
  const t = q.track;
  const last = useRef({ track: t, index: q.index });
  const output = engine.output.status();
  const showRoute = output.supported || output.wireless || appleMobile;
  useLayoutEffect(() => {
    if (last.current.track !== t)
      trackMotion(
        player.querySelector(".hero"),
        player.querySelector(".info"),
        q.index < last.current.index ? -1 : 1,
      );
    last.current = { track: t, index: q.index };
  }, [t]);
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
      <PlayerArtwork track={t} />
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
      <div className="tools">
        <Action
          id="timer"
          icon="Timer"
          label="Sleep timer"
          className="inline"
          onClick={() => show("timer")}
        >
          {sleepLabel(engine.deadline)}
        </Action>
        {showRoute && (
          <Action
            id="route"
            label={
              output.wireless
                ? "AirPlay active. Choose output"
                : output.supported
                  ? "Choose AirPlay output"
                  : "AirPlay in Control Centre"
            }
            icon="AirPlay"
            className="route"
            aria-pressed={output.wireless}
            onClick={() => {
              if (!engine.output.show()) {
                toast(
                  "Open Control Centre and tap AirPlay in Now Playing to choose a speaker.",
                  5000,
                );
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
