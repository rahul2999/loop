// The active element can change during a crossfade. Resolve it at dispatch
// time so a headset command never targets the fading or preloaded element.
export function mediaControls({
  element,
  track,
  commands,
  interval,
  interrupt,
  recover = () => {},
  changed = () => {},
  platform = navigator,
  Metadata = globalThis.MediaMetadata,
}) {
  const session = platform.mediaSession;
  const audioSession = platform.audioSession;
  let enabled = false,
    active = false,
    lastCommand = "",
    published,
    artwork,
    lastPosition = -1;
  const accepted = new Set();
  function attempt(fn) {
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
    published = artwork = undefined;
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
        session.metadata = new Metadata({ ...info, artwork: images });
      })
    ) {
      if (
        !attempt(() => {
          session.metadata = new Metadata(info);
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
  function playing() {
    active = true;
    metadata();
    sync();
  }
  function refresh() {
    if (active) {
      metadata(true);
      sync();
    }
  }
  function seek(target, fast = false) {
    const el = element();
    if (
      !Number.isFinite(el.duration) ||
      el.duration <= 0 ||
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
  function jump(direction, details) {
    const offset = details?.seekOffset;
    const amount = Number.isFinite(offset) && offset > 0 ? offset : interval();
    seek(element().currentTime + direction * amount);
  }
  const actions = {
    play: commands.play,
    pause: commands.pause,
    stop: commands.stop,
    nexttrack: () => commands.step(1),
    previoustrack: () => commands.step(-1),
    seekto: (details) => seek(details?.seekTime, details?.fastSeek),
    seekforward: (details) => jump(1, details),
    seekbackward: (details) => jump(-1, details),
  };
  function configure(value) {
    enabled = !!value;
    if (!session) return;
    accepted.clear();
    for (const [action, handler] of Object.entries(actions)) {
      const dispatch = (details) => {
        if (!enabled || !track()) return;
        lastCommand = action;
        handler(details);
        changed();
      };
      if (
        attempt(() =>
          session.setActionHandler(action, enabled ? dispatch : null),
        ) &&
        enabled
      )
        accepted.add(action);
    }
    if (!enabled) {
      lastCommand = "";
      reset();
    } else if (track() && !element().paused) playing();
    else refresh();
  }
  audioSession?.addEventListener?.("statechange", () => {
    changed();
    if (!track()) return;
    if (audioSession.state === "interrupted") interrupt();
    if (audioSession.state === "active") {
      recover();
      refresh();
    } else sync();
  });
  return {
    begin,
    reset,
    configure,
    metadata,
    sync,
    playing,
    refresh,
    tick() {
      if (Math.abs(element().currentTime - lastPosition) >= 5) sync();
    },
    get status() {
      return {
        supported: !!session,
        enabled,
        actions: [...accepted],
        lastCommand,
        audioType: audioSession?.type,
        audioState: audioSession?.state,
      };
    },
  };
}
