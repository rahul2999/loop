import type { Track } from "../types/index.ts";
interface MediaOptions {
  element: () => HTMLAudioElement;
  track: () => Track | null;
  commands: {
    play: () => void;
    pause: () => void;
    stop: () => void;
    step: (delta: number) => void;
  };
  interrupt: () => void;
  recover?: (sessionActive: boolean) => void;
  changed?: () => void;
  platform?: Navigator;
  Metadata?: typeof MediaMetadata;
}
// The active element can change during a crossfade. Resolve it at dispatch
// time so a headset command never targets the fading or preloaded element.
export function mediaControls({
  element,
  track,
  commands,
  interrupt,
  recover = () => {},
  changed = () => {},
  platform = navigator,
  Metadata = globalThis.MediaMetadata,
}: MediaOptions) {
  const session = platform.mediaSession;
  const audioSession = platform.audioSession;
  let enabled = false,
    active = false,
    lastCommand = "",
    lastCommandAt = 0,
    published: string | undefined,
    artwork: string | null | undefined,
    lastPosition = -1;
  let expected: MediaMetadata | undefined, confirmAt: number | undefined;
  const accepted = new Set<string>();
  function attempt(fn: () => void) {
    try {
      fn();
      return true;
    } catch {
      return false;
    }
  }
  function begin() {
    if (audioSession && audioSession.type !== "playback")
      attempt(() => {
        audioSession.type = "playback";
      });
  }
  function reset() {
    active = false;
    published = artwork = expected = confirmAt = undefined;
    lastPosition = -1;
    if (!session) return;
    attempt(() => {
      session.playbackState = "none";
    });
    attempt(() => session.setPositionState?.());
    attempt(() => {
      session.metadata = null;
    });
  }
  function metadata(force = false) {
    const item = track();
    if (!session || !Metadata || !enabled || !active || !item) return;
    const source = item.coverSource || item;
    const info = { title: item.title, artist: item.artist, album: item.album };
    const key = JSON.stringify(info);
    if (!force && key === published && artwork === source.art) return;
    const images = source.art
      ? [{ src: source.art, type: source.picture?.type || "image/jpeg" }]
      : [];
    // Artwork rejection must not prevent the system from receiving the title.
    if (
      !attempt(() => {
        session.metadata = expected = new Metadata({
          ...info,
          artwork: images,
        });
      })
    ) {
      if (
        !attempt(() => {
          session.metadata = expected = new Metadata(info);
        })
      )
        return;
    }
    published = key;
    artwork = source.art;
  }
  function sync() {
    if (!session || !active || !enabled || !track()) return;
    const el = element();
    const paused =
      el.paused || el.ended || audioSession?.state === "interrupted";
    attempt(() => {
      session.playbackState = paused ? "paused" : "playing";
    });
    const { currentTime, duration, playbackRate } = el;
    if (
      !Number.isFinite(duration) ||
      duration <= 0 ||
      !Number.isFinite(currentTime) ||
      el.readyState === 0
    ) {
      attempt(() => session.setPositionState?.());
      return;
    }
    const position = Math.max(0, Math.min(duration, currentTime));
    const rate =
      Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1;
    attempt(() =>
      session.setPositionState?.({ duration, position, playbackRate: rate }),
    );
    lastPosition = position;
  }
  // iOS can replace provisional information after play but before playing.
  // Publish on confirmed playback, then once after the playhead advances.
  function playing() {
    active = true;
    begin();
    metadata(true);
    confirmAt = element().currentTime + 0.5;
    sync();
  }
  function refresh() {
    if (!enabled || !track()) return;
    if (!element().paused && !element().ended) {
      begin();
      active = true;
    }
    if (active) {
      metadata(true);
      sync();
    }
  }
  function seek(target: number | undefined, fast = false) {
    const el = element();
    if (
      !Number.isFinite(el.duration) ||
      el.duration <= 0 ||
      target === undefined ||
      !Number.isFinite(target)
    )
      return;
    const value = Math.max(0, Math.min(el.duration, target));
    if (!fast || !el.fastSeek || !attempt(() => el.fastSeek(value)))
      attempt(() => {
        el.currentTime = value;
      });
    sync();
  }
  const actions: Record<
    "play" | "pause" | "stop" | "seekto" | "previoustrack" | "nexttrack",
    MediaSessionActionHandler
  > = {
    play: commands.play,
    pause: commands.pause,
    stop: commands.stop,
    seekto: (details) => seek(details?.seekTime, details?.fastSeek),
    previoustrack: () => commands.step(-1),
    nexttrack: () => commands.step(1),
  };
  function registerActions() {
    if (!session) return;
    accepted.clear();
    // iOS can give time jumps the Previous/Next slots. Keep only absolute
    // scrubbing on the system timeline. Holds still scan inside Loop.
    for (const action of ["seekbackward", "seekforward"] as const)
      attempt(() => session.setActionHandler(action, null));
    for (const [action, handler] of Object.entries(actions)) {
      const dispatch = (details: MediaSessionActionDetails) => {
        if (!enabled || !track()) return;
        lastCommand = action;
        lastCommandAt = Date.now();
        handler(details);
        changed();
      };
      if (
        attempt(() =>
          session.setActionHandler(
            action as MediaSessionAction,
            enabled ? dispatch : null,
          ),
        ) &&
        enabled
      )
        accepted.add(action);
    }
  }
  function configure(value: boolean) {
    enabled = !!value;
    registerActions();
    if (!enabled) {
      lastCommand = "";
      lastCommandAt = 0;
      reset();
    } else if (track() && !element().paused) playing();
    else refresh();
  }
  // The app may remain hidden from interruption through remote resume. Only
  // restore a session that has actually played, never a cold launch or Stop.
  function restoreControls() {
    if (!session || !enabled || !active || !track()) return;
    registerActions();
    metadata(true);
    sync();
  }
  audioSession?.addEventListener?.("statechange", () => {
    if (track()) {
      if (audioSession.state === "interrupted") {
        interrupt();
        sync();
      } else {
        // A handoff can end in inactive. Waiting for active would depend on
        // the very Play command we're trying to make available again.
        restoreControls();
        recover(audioSession.state === "active");
      }
    }
    changed();
  });
  return {
    begin,
    get interrupted() {
      return audioSession?.state === "interrupted";
    },
    restoreControls,
    reset,
    configure,
    metadata,
    sync,
    playing,
    refresh,
    tick() {
      if (!enabled || !active || !session) return;
      const el = element();
      if (el.paused || el.ended || audioSession?.state === "interrupted")
        return;
      if (confirmAt !== undefined && el.currentTime >= confirmAt) {
        confirmAt = undefined;
        refresh();
        return;
      }
      // The system extrapolates position. Only check for lost session state on
      // existing media events, and never try to acquire a paused session.
      if (Math.abs(el.currentTime - lastPosition) < 30) return;
      lastPosition = el.currentTime;
      if (
        (Metadata && (!expected || session.metadata !== expected)) ||
        session.playbackState !== "playing"
      )
        refresh();
    },
    get status() {
      return {
        supported: !!session,
        enabled,
        actions: [...accepted],
        lastCommand,
        lastCommandAt,
        audioType: audioSession?.type,
        audioState: audioSession?.state,
      };
    },
  };
}
