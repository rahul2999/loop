import { Queue } from "./queue.js";
import { read, write } from "../library/database.js";
import { playable } from "../library/formats.js";
import { prefs } from "../settings.js";
import { mixer } from "./mixer.js";

export function createPlayer({
  audio,
  sources,
  onChange,
  onPlay,
  onError,
  onTime = () => {},
}) {
  const queue = new Queue(),
    session = navigator.mediaSession,
    mix = mixer();
  let serial = 0,
    loaded = null,
    checkpoint = 0,
    timer = null,
    deadline = 0,
    pending = null;
  let spare, prepared, tail, fadeTimer, preparing;
  const report = () =>
    onError(
      "Can’t play this track. Check the file, codec and copy protection, or reconnect its folder.",
    );
  const getFile = async (t) => {
    const file = sources.get(t.id) || (await read("audio", t.id));
    if (!file) throw Error("Missing file");
    return playable(file);
  };
  // Checkpoints only touch a small record, even for a queue of thousands.
  function savePosition() {
    if (!loaded || loaded !== queue.track) return;
    checkpoint = pending ?? audio.currentTime;
    if (!prefs.remember) return;
    write([
      [
        "state",
        "cursor",
        { id: loaded.id, index: queue.index, position: checkpoint },
      ],
    ]).catch(() => onError("Could not save playback position."));
  }
  function save() {
    if (loaded !== queue.track || !loaded) return;
    const pos = pending ?? audio.currentTime;
    checkpoint = pos;
    write([
      ["state", "playback", queue.snapshot(prefs.remember ? pos : 0)],
      ["state", "cursor", null],
    ]).catch(() => onError("Could not save playback position."));
  }
  function sync() {
    if (!session || !prefs.remote) return;
    try {
      session.playbackState = audio.paused ? "paused" : "playing";
      const d = audio.duration;
      if (Number.isFinite(d) && d > 0)
        session.setPositionState?.({
          duration: d,
          position: Math.min(d, audio.currentTime),
          playbackRate: audio.playbackRate,
        });
    } catch {}
  }
  function metadata() {
    if (!session || !window.MediaMetadata) return;
    const t = loaded,
      source = t?.coverSource || t;
    try {
      session.metadata =
        prefs.remote && t
          ? new MediaMetadata({
              title: t.title,
              artist: t.artist,
              album: t.album,
              artwork: source.art
                ? [{ src: source.art, type: source.picture.type }]
                : [],
            })
          : null;
    } catch {}
  }
  function route(el) {
    try {
      mix.route(el);
    } catch {
      onError("Audio effects unavailable. Turn off the effects and try again.");
    }
  }
  function resume() {
    if (!loaded) return;
    const token = serial;
    route(audio);
    audio.play().catch((err) => {
      if (token !== serial || err.name === "AbortError") return;
      stopTail();
      if (err.name === "NotAllowedError") onError("Tap Play to continue.");
      else report();
    });
  }
  function release(el) {
    if (!el) return;
    el.pause();
    if (el.src) URL.revokeObjectURL(el.src);
    el.removeAttribute?.("src");
    el.load();
  }
  function stopTail() {
    clearTimeout(fadeTimer);
    if (tail) {
      release(tail);
      tail = null;
    }
    mix.ramp(audio, 1, 1, 0);
  }
  function discard() {
    preparing = null;
    if (prepared) release(spare);
    prepared = null;
  }
  const next = () =>
    queue.repeat === 2 || deadline === -1
      ? null
      : (queue.items[queue.index + 1] ??
        (queue.repeat === 1 ? queue.items[0] : null));
  async function prepare() {
    const item = next();
    if (
      !item ||
      tail ||
      !globalThis.Audio ||
      (!prefs.preload && !prefs.fade) ||
      item === prepared ||
      item === preparing
    )
      return;
    discard();
    preparing = item;
    try {
      const file = await getFile(item.track);
      if (preparing !== item || item !== next()) return;
      spare ??= new Audio();
      spare.preload = "auto";
      spare.src = URL.createObjectURL(file);
      prepared = item;
    } catch {
      /* Fall back to a normal load at the boundary. */
    } finally {
      if (preparing === item) preparing = null;
    }
  }
  function transition(seconds) {
    if (!prepared || prepared !== next() || spare.readyState < 2 || spare.error)
      return false;
    if (seconds) {
      route(spare);
      if (!mix.running) return false;
    }
    const old = audio;
    audio = spare;
    spare = old;
    prepared = null;
    serial++;
    queue.advance(1, 0, true);
    loaded = queue.track;
    pending = null;
    checkpoint = 0;
    audio.playbackRate = prefs.speed;
    if (seconds) {
      tail = old;
      mix.ramp(old, 1, 0, seconds);
      mix.ramp(audio, 0, 1, seconds);
      fadeTimer = setTimeout(stopTail, seconds * 1000 + 50);
    } else {
      release(old);
      mix.ramp(audio, 1, 1, 0);
    }
    resume();
    metadata();
    sync();
    save();
    onChange();
    return true;
  }
  async function load(autoplay = true, position = 0) {
    const t = queue.track,
      token = ++serial;
    if (!t) return;
    stopTail();
    discard();
    if (autoplay) route(audio);
    try {
      const file = await getFile(t);
      if (token !== serial) return;
      const url = URL.createObjectURL(file);
      const old = audio.src;
      loaded = t;
      pending = position || null;
      audio.src = url;
      audio.defaultPlaybackRate = audio.playbackRate = prefs.speed;
      if (old) URL.revokeObjectURL(old);
      if (autoplay) resume();
      else audio.load();
      onChange();
      save();
      metadata();
    } catch {
      if (serial === token) {
        audio.pause();
        loaded = null;
        report();
      }
    }
  }
  function step(delta, ended = false) {
    if (!queue.track) return;
    stopTail();
    const action = queue.advance(
      delta,
      prefs.previous === "Always previous" ? 0 : audio.currentTime,
      ended,
    );
    if (action === "load") return load();
    if (action === "stop") audio.pause();
    audio.currentTime = 0;
    if (ended && action === "restart") resume();
    save();
  }
  function sleep(mins) {
    clearTimeout(timer);
    deadline = mins > 0 ? Date.now() + mins * 60000 : mins;
    if (mins > 0) timer = setTimeout(checkTimer, mins * 60000);
    onChange();
  }
  function checkTimer() {
    if (deadline > 0 && Date.now() >= deadline) {
      audio.pause();
      sleep(0);
      return true;
    }
    return false;
  }
  function bind(el) {
    const active = (fn) => () => {
      if (audio === el) fn();
    };
    el.onloadedmetadata = active(() => {
      if (pending !== null && Number.isFinite(audio.duration))
        audio.currentTime = Math.max(
          0,
          Math.min(pending, audio.duration - 0.1),
        );
      pending = null;
      sync();
    });
    el.onended = active(() => {
      if (checkTimer() || deadline === -1) {
        sleep(0);
        audio.currentTime = 0;
        save();
        return;
      }
      if (!transition(0)) step(1, true);
    });
    el.onplaying = active(() => {
      if (!checkTimer() && loaded) onPlay(loaded);
    });
    el.onplay = active(() => {
      sync();
      onChange();
    });
    el.onpause = active(() => {
      stopTail();
      savePosition();
      sync();
      onChange();
    });
    el.onseeked = active(() => {
      stopTail();
      savePosition();
      sync();
    });
    el.onerror = active(report);
    el.ondurationchange = active(onTime);
    el.addEventListener(
      "timeupdate",
      active(() => {
        onTime();
        if (checkTimer() || audio.paused || loaded !== queue.track) return;
        if (Math.abs(audio.currentTime - checkpoint) >= 5) savePosition();
        const left = (audio.duration - audio.currentTime) / prefs.speed;
        if (left > 0 && left < Math.max(12, prefs.fade + 6)) prepare();
        if (
          left > 0 &&
          left <= prefs.fade &&
          audio.currentTime > prefs.fade * prefs.speed &&
          !tail
        )
          transition(left);
      }),
    );
  }
  bind(audio);
  if (globalThis.Audio) {
    spare = new Audio();
    bind(spare);
  }
  window.addEventListener("pagehide", savePosition);
  document.addEventListener("visibilitychange", () => {
    checkTimer();
    savePosition();
  });
  function remote() {
    if (!session) return;
    if (!prefs.remote)
      try {
        session.playbackState = "none";
        session.setPositionState?.();
      } catch {}
    for (const [key, fn] of Object.entries({
      play: resume,
      pause: () => audio.pause(),
      nexttrack: () => step(1),
      previoustrack: () => step(-1),
      seekto: (e) => (audio.currentTime = e.seekTime),
      seekforward: (e) =>
        (audio.currentTime = Math.min(
          audio.duration,
          audio.currentTime + (e.seekOffset || prefs.interval),
        )),
      seekbackward: (e) =>
        (audio.currentTime = Math.max(
          0,
          audio.currentTime - (e.seekOffset || prefs.interval),
        )),
    })) {
      try {
        session.setActionHandler(key, prefs.remote ? fn : null);
      } catch {}
    }
  }
  remote();
  return {
    queue,
    load,
    save,
    step,
    sleep,
    updateMetadata: metadata,
    get audio() {
      return audio;
    },
    get deadline() {
      return deadline;
    },
    configure() {
      stopTail();
      discard();
      audio.defaultPlaybackRate = audio.playbackRate = prefs.speed;
      route(audio);
      mix.configure();
      remote();
      metadata();
      sync();
      save();
    },
    removeImports() {
      stopTail();
      discard();
      const current = queue.items[queue.index];
      queue.items = queue.items.filter((e) => sources.has(e.track.id));
      queue.original = null;
      queue.index = queue.items.indexOf(current);
      if (queue.index >= 0) {
        save();
        return;
      }
      serial++;
      loaded = null;
      queue.items = [];
      release(audio);
      sleep(0);
      metadata();
      write([["state", "playback", null]]).catch(report);
    },
    toggle() {
      if (loaded !== queue.track) return load();
      audio.paused ? resume() : audio.pause();
    },
    async restore(find) {
      const [data, cursor] = await Promise.all([
        read("state", "playback"),
        read("state", "cursor"),
      ]);
      if (
        cursor &&
        data &&
        cursor.id === data.ids[data.index] &&
        cursor.index === data.index
      )
        data.position = cursor.position;
      if (!queue.track && queue.restore(data, find))
        await load(false, prefs.remember ? data.position : 0);
    },
    start(items, index, random = false) {
      queue.start(items, index, random);
      load();
    },
  };
}
