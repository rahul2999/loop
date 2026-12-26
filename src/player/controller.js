import { Queue } from "./queue.js";
import { read, write } from "../library/database.js";

export function createPlayer({ audio, sources, onChange, onPlay, onError }) {
  const queue = new Queue(),
    session = navigator.mediaSession;
  let serial = 0,
    loaded = null,
    checkpoint = 0,
    timer = null,
    deadline = 0,
    pending = null;
  const report = () =>
    onError(
      "Could not play this file. Check its availability or try another song.",
    );
  function save() {
    if (loaded !== queue.track || !loaded) return;
    const pos = pending ?? audio.currentTime;
    checkpoint = pos;
    write([["state", "playback", queue.snapshot(pos)]]).catch(() =>
      onError("Could not save playback position."),
    );
  }
  function sync() {
    if (!session) return;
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
  function resume() {
    if (!loaded) return;
    const token = serial;
    audio.play().catch((err) => {
      if (token !== serial || err.name === "AbortError") return;
      onError(
        err.name === "NotAllowedError"
          ? "Tap Play to continue."
          : "Playback failed. Check the file or try another song.",
      );
    });
  }
  async function load(autoplay = true, position = 0) {
    const t = queue.track,
      token = ++serial;
    if (!t) return;
    try {
      const file = sources.get(t.id) || (await read("audio", t.id));
      if (token !== serial) return;
      if (!file) {
        report();
        return;
      }
      const url = URL.createObjectURL(file);
      const old = audio.src;
      loaded = t;
      pending = position || null;
      audio.src = url;
      if (old) URL.revokeObjectURL(old);
      if (autoplay) resume();
      else audio.load();
      onChange();
      save();
      if (session && window.MediaMetadata) {
        try {
          session.metadata = new MediaMetadata({
            title: t.title,
            artist: t.artist,
            album: t.album,
            artwork: t.art ? [{ src: t.art, type: t.picture.type }] : [],
          });
        } catch {}
      }
    } catch {
      if (serial === token) report();
    }
  }
  audio.onloadedmetadata = () => {
    if (pending !== null && Number.isFinite(audio.duration))
      audio.currentTime = Math.max(0, Math.min(pending, audio.duration - 0.1));
    pending = null;
    sync();
  };
  function step(delta, ended = false) {
    if (!queue.track) return;
    const action = queue.advance(delta, audio.currentTime, ended);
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
  audio.onended = () => {
    if (checkTimer() || deadline === -1) {
      sleep(0);
      audio.currentTime = 0;
      save();
      return;
    }
    step(1, true);
  };
  audio.onplaying = () => {
    if (!checkTimer() && loaded) onPlay(loaded);
  };
  audio.onplay = () => {
    sync();
    onChange();
  };
  audio.onpause = () => {
    save();
    sync();
    onChange();
  };
  audio.onseeked = () => {
    save();
    sync();
  };
  audio.addEventListener("timeupdate", () => {
    checkTimer();
    if (Math.abs(audio.currentTime - checkpoint) >= 5) save();
  });
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", () => {
    checkTimer();
    save();
  });
  if (session)
    for (const [key, fn] of Object.entries({
      play: resume,
      pause: () => audio.pause(),
      nexttrack: () => step(1),
      previoustrack: () => step(-1),
      seekto: (e) => (audio.currentTime = e.seekTime),
      seekforward: (e) =>
        (audio.currentTime = Math.min(
          audio.duration,
          audio.currentTime + (e.seekOffset || 10),
        )),
      seekbackward: (e) =>
        (audio.currentTime = Math.max(
          0,
          audio.currentTime - (e.seekOffset || 10),
        )),
    })) {
      try {
        session.setActionHandler(key, fn);
      } catch {}
    }
  return {
    queue,
    load,
    save,
    step,
    sleep,
    get deadline() {
      return deadline;
    },
    toggle() {
      audio.paused ? resume() : audio.pause();
    },
    async restore(find) {
      const data = await read("state", "playback");
      if (!queue.track && queue.restore(data, find))
        await load(false, data.position);
    },
    start(items, index, random = false) {
      queue.start(items, index, random);
      load();
    },
  };
}
