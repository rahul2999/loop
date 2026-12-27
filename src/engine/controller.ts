import type { Find, Track, Entry } from "../types/index.ts";
interface PlayerOptions {
  audio: HTMLAudioElement;
  sources: Map<string, File>;
  onChange: () => void;
  onTime?: () => void;
  onError: (message: string) => void;
  onPlay: (track: Track) => void;
  find?: Find;
  onActivity?: (
    event: string,
    t: Track,
    position: number,
    elapsed: number,
    context?: string,
  ) => void;
  onDiagnostic?: (event: string) => void;
}
import { mediaControls } from "./media.ts";
import { audioOutput } from "./output.ts";
import { Queue } from "./queue.ts";
import { read, write } from "../database/index.ts";
import { playable } from "../library/formats.ts";
import { prefs } from "../settings.ts";
import { mixer } from "./mixer.ts";

export function createPlayer({
  audio,
  sources,
  onChange,
  onPlay,
  find,
  onActivity,
  onDiagnostic,
  onError,
  onTime = () => {},
}: PlayerOptions) {
  const queue = new Queue(),
    mix = mixer();
  let serial = 0,
    loaded: Track | null = null,
    checkpoint = 0,
    timer: ReturnType<typeof setTimeout> | undefined,
    deadline = 0,
    pending: number | null = null;
  let spare: HTMLAudioElement,
    prepared: Entry | null = null,
    tail: HTMLAudioElement | null = null,
    fadeTimer: ReturnType<typeof setTimeout> | undefined,
    preparing: Entry | null = null;
  let stagedUrl: string | undefined;
  let loading = false,
    wantPlay = false;
  let playRequest = 0,
    retryPlayUntil = 0;
  let systemChanged = () => {};
  let started = false,
    listenerTime = 0,
    previousTime = 0,
    playingContext: string | undefined;
  let loopStart: number | undefined, loopEnd: number | undefined;
  function activity(event: string) {
    if (!loaded || !started || !onActivity) return;
    onActivity(event, loaded, audio.currentTime, listenerTime, playingContext);
    listenerTime = 0;
  }
  function finish(event: string) {
    activity(event);
    started = false;
    listenerTime = 0;
    previousTime = 0;
    loopStart = loopEnd = undefined;
  }
  function sample() {
    const current = audio.currentTime,
      delta = current - previousTime;
    if (
      started &&
      prefs.history &&
      !audio.seeking &&
      delta > 0 &&
      delta < Math.max(5, 5 * prefs.speed)
    )
      listenerTime += delta / prefs.speed;
    previousTime = current;
  }
  const output = audioOutput(
    () => audio,
    () => {
      media.refresh();
      onChange();
      systemChanged();
    },
  );
  const media = mediaControls({
    element: () => audio,
    track: () => loaded,
    changed: () => systemChanged(),
    recover(sessionActive) {
      if (sessionActive && !audio.paused) mix.wake();
      retryRemotePlay();
    },
    commands: { play: () => resume(true), pause, stop, step },
    interrupt() {
      onDiagnostic?.("Audio interrupted");
      stopTail();
      savePosition();
    },
  });
  const { sync, metadata } = media;
  const report = () => {
    cancelPlayRequest();
    media.reset();
    onDiagnostic?.("Playback error");
    onError(
      "Can’t play this track. Check the file, codec and copy protection, or reconnect its folder.",
    );
  };
  const getFile = async (t: Track) => {
    const file = sources.get(t.id) || (await read("audio", t.id));
    if (!file) throw Error("Missing file");
    return playable(file);
  };
  // Checkpoints only touch a small record, even for a queue of thousands.
  function savePosition() {
    if (!loaded || loaded !== queue.track) return;
    const value = pending ?? audio.currentTime;
    if (value === checkpoint) return;
    checkpoint = value;
    activity("progress");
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
    if (prepared && prepared !== next()) discard();
    const pos = pending ?? audio.currentTime;
    checkpoint = pos;
    write([
      ["state", "playback", queue.snapshot(prefs.remember ? pos : 0)],
      ["state", "cursor", null],
    ]).catch(() => onError("Could not save playback position."));
  }
  function cancelPlayRequest() {
    playRequest++;
    retryPlayUntil = 0;
  }
  function pause() {
    cancelPlayRequest();
    wantPlay = false;
    stopTail();
    audio.pause();
    savePosition();
    sync();
  }
  function stop() {
    pause();
    pending = null;
    if (loaded) audio.currentTime = 0;
    sleep(0);
    save();
    media.reset();
  }
  function route(el: HTMLAudioElement, track = loaded || undefined) {
    try {
      mix.route(el, track);
    } catch {
      onError("Audio effects unavailable. Turn off the effects and try again.");
    }
  }
  // Only retry an explicit remote Play that raced an interruption. A
  // session becoming available on its own is never a request to play.
  function retryRemotePlay() {
    const until = retryPlayUntil;
    retryPlayUntil = 0;
    if (
      until &&
      Date.now() < until &&
      prefs.remote &&
      wantPlay &&
      audio.paused &&
      !loading &&
      loaded === queue.track &&
      !checkTimer()
    )
      resume();
  }
  function resume(remote = false) {
    if (remote) onDiagnostic?.("Remote play");
    wantPlay = true;
    if (loading || !loaded) return;
    cancelPlayRequest();
    const request = playRequest;
    const interrupted = media.interrupted;
    const expires = remote ? Date.now() + 5000 : 0;
    media.begin();
    route(audio);
    // Call play synchronously in the system action handler, even when the
    // audio session hasn't yet reported that the other app released it.
    audio.play().catch((err) => {
      if (request !== playRequest) return;
      onDiagnostic?.("Play failed · " + err.name);
      stopTail();
      if (err.name === "NotAllowedError" || err.name === "AbortError") {
        const blocked = media.interrupted;
        if (
          remote &&
          prefs.remote &&
          (interrupted || blocked) &&
          audio.paused &&
          Date.now() < expires
        ) {
          retryPlayUntil = expires;
          if (!blocked) retryRemotePlay();
          return;
        }
        // A transient refusal must leave the track and Play button available.
        media.restoreControls();
        if (err.name === "AbortError") return;
        wantPlay = false;
        onError("Tap Play to continue.");
        return;
      }
      wantPlay = false;
      report();
    });
  }
  function release(el: HTMLAudioElement, revoke = true) {
    if (!el) return;
    el.pause();
    if (revoke && el.src) URL.revokeObjectURL(el.src);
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
    if (stagedUrl) URL.revokeObjectURL(stagedUrl);
    else if (prepared && spare) release(spare);
    stagedUrl = undefined;
    prepared = null;
  }
  const next = () =>
    queue.once ||
    loopStart !== undefined ||
    queue.repeat === 2 ||
    deadline === -1
      ? null
      : (queue.items[queue.index + 1] ??
        (queue.repeat === 1 ? queue.items[0] : null));
  function primeDecoder(url: string) {
    if (!spare) {
      spare = new Audio();
      bind(spare);
    }
    spare.preload = "auto";
    spare.src = url;
  }
  async function prepare() {
    const item = next();
    if (
      loading ||
      loaded !== queue.track ||
      !item ||
      tail ||
      !globalThis.Audio ||
      (!prefs.preload && !prefs.gapless && !prefs.fade) ||
      item === prepared ||
      item === preparing
    )
      return;
    discard();
    preparing = item;
    try {
      const file = await getFile(item.track);
      if (preparing !== item || item !== next()) return;
      // When playback must stay on the original element, only stage a URL.
      // This avoids a second decoder and a competing iOS audio session.
      if (
        document.hidden ||
        output.status().wireless ||
        (!prefs.fade && !prefs.gapless && output.status().supported)
      ) {
        stagedUrl = URL.createObjectURL(file);
        prepared = item;
        return;
      }
      primeDecoder(URL.createObjectURL(file));
      prepared = item;
    } catch {
      /* Fall back to a normal load at the boundary. */
    } finally {
      if (preparing === item) preparing = null;
    }
  }
  function transition(seconds: number) {
    // Keep the original element for background playback and wireless routes.
    // Only opt into switching decoders on iPhone for gapless or crossfade.
    if (
      document.hidden ||
      output.status().wireless ||
      (!seconds && !prefs.gapless && output.status().supported)
    )
      return false;
    if (
      stagedUrl ||
      !prepared ||
      prepared !== next() ||
      spare.readyState < 2 ||
      spare.error
    )
      return false;
    if (seconds) {
      route(spare, prepared.track);
      if (!mix.running) return false;
    }
    finish("Finished");
    const old = audio;
    audio = spare;
    spare = old;
    prepared = null;
    serial++;
    queue.advance(1, 0, true);
    loaded = queue.track;
    playingContext = queue.context;
    pending = null;
    checkpoint = 0;
    audio.defaultPlaybackRate = audio.playbackRate = prefs.speed;
    if (seconds) {
      tail = old;
      mix.ramp(old, 1, 0, seconds);
      mix.ramp(audio, 0, 1, seconds);
      fadeTimer = setTimeout(
        () => {
          stopTail();
          if (!audio.paused) media.refresh();
        },
        seconds * 1000 + 50,
      );
    } else {
      release(old);
      mix.ramp(audio, 1, 1, 0);
    }
    resume();
    save();
    onChange();
    return true;
  }
  async function load(autoplay = true, position = 0) {
    const t = queue.track,
      token = ++serial;
    if (!t) return;
    finish("Changed track");
    cancelPlayRequest();
    stopTail();
    loading = true;
    wantPlay = autoplay;
    if (autoplay) {
      media.begin();
      route(audio, t);
    }
    try {
      let url;
      if (
        prepared &&
        prepared === queue.items[queue.index] &&
        (stagedUrl || !spare.error)
      ) {
        // Transfer the local URL synchronously, without another IndexedDB read.
        url = stagedUrl || spare.src;
        prepared = null;
        if (!stagedUrl) release(spare, false);
        stagedUrl = undefined;
      } else {
        discard();
        const file = await getFile(t);
        if (token !== serial) return;
        url = URL.createObjectURL(file);
      }
      loading = false;
      const old = audio.src;
      loaded = t;
      playingContext = queue.context;
      pending = position || null;
      audio.src = url;
      audio.defaultPlaybackRate = audio.playbackRate = prefs.speed;
      if (old) URL.revokeObjectURL(old);
      if (wantPlay) resume();
      else audio.load();
      onChange();
      save();
      if (!wantPlay) {
        metadata();
        sync();
      }
    } catch {
      if (serial === token) {
        loading = false;
        wantPlay = false;
        audio.pause();
        loaded = null;
        report();
      }
    }
  }
  function step(delta: number, ended = false) {
    if (!queue.track) return;
    cancelPlayRequest();
    stopTail();
    if (queue.once && find) {
      const original = queue.once;
      queue.once = undefined;
      finish(ended ? "Finished" : "Skipped");
      const pos = queue.recover(original, find);
      if (pos !== undefined) return load(true, pos);
      return stop();
    }
    const action = queue.advance(
      delta,
      prefs.previous === "Always previous" ? 0 : audio.currentTime,
      ended,
    );
    if (ended || action !== "restart") finish(ended ? "Finished" : "Skipped");
    if (action === "load") return load();
    if (action === "stop") return stop();
    audio.currentTime = 0;
    if (ended && action === "restart") resume();
    sync();
    save();
  }
  function sleep(mins: number) {
    clearTimeout(timer);
    deadline = mins > 0 ? Date.now() + mins * 60000 : mins;
    if (mins > 0) timer = setTimeout(checkTimer, mins * 60000);
    onChange();
  }
  function checkTimer() {
    if (deadline > 0 && Date.now() >= deadline) {
      pause();
      sleep(0);
      return true;
    }
    return false;
  }
  function bind(el: HTMLAudioElement) {
    output.bind(el);
    const active = (fn: () => void) => () => {
      if (audio === el) fn();
    };
    el.onloadedmetadata = active(() => {
      if (pending !== null && Number.isFinite(audio.duration))
        audio.currentTime = Math.max(
          0,
          Math.min(pending, audio.duration - 0.1),
        );
      pending = null;
      previousTime = audio.currentTime;
      if (loaded && audio.duration > 0 && Number.isFinite(audio.duration))
        loaded.duration = audio.duration;
      sync();
    });
    el.onended = active(() => {
      if (!loaded || loading || loaded !== queue.track) return;
      sample();
      if (checkTimer() || deadline === -1) {
        finish("Finished");
        stop();
        return;
      }
      if (loopEnd !== undefined && loopStart !== undefined) {
        audio.currentTime = loopStart;
        resume();
        return;
      }
      if (!transition(0)) step(1, true);
    });
    el.onplaying = active(() => {
      if (audio.paused || checkTimer() || !loaded || loading) return;
      retryPlayUntil = 0;
      mix.wake();
      media.playing();
      previousTime = audio.currentTime;
      if (!started) {
        started = true;
        activity("Started");
      } else onDiagnostic?.("Resumed");
      onPlay(loaded);
      if (prefs.gapless || document.hidden || output.status().supported)
        prepare();
    });
    el.onplay = active(() => {
      if (!loading && loaded && !audio.paused) onChange();
    });
    el.onpause = active(() => {
      if (!audio.paused || loading) return;
      stopTail();
      mix.rest();
      sample();
      if (!audio.ended) onDiagnostic?.("Paused");
      savePosition();
      if (document.hidden && !audio.ended) media.restoreControls();
      else sync();
      onChange();
    });
    el.onseeked = active(() => {
      if (!document.hidden) onTime();
      previousTime = audio.currentTime;
      stopTail();
      savePosition();
      sync();
    });
    el.onerror = active(() => {
      if (loaded && !loading) {
        stopTail();
        report();
      }
    });
    el.ondurationchange = active(() => {
      if (!document.hidden) onTime();
      sync();
    });
    el.onratechange = active(sync);
    el.addEventListener(
      "timeupdate",
      active(() => {
        if (!document.hidden) onTime();
        if (checkTimer() || loaded !== queue.track) return;
        if (onActivity && !audio.paused) sample();
        if (
          loopStart !== undefined &&
          loopEnd !== undefined &&
          audio.currentTime >= loopEnd
        ) {
          audio.currentTime = loopStart;
          return;
        }
        if (audio.paused) return;
        media.tick();
        if (Math.abs(audio.currentTime - checkpoint) >= 30) savePosition();
        const left = (audio.duration - audio.currentTime) / prefs.speed;
        if (
          prepared !== next() &&
          left > 0 &&
          left < Math.max(12, prefs.fade + 6)
        )
          prepare();
        if (
          !document.hidden &&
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

  window.addEventListener("pagehide", savePosition);
  function refreshSession() {
    if (checkTimer()) return;
    onDiagnostic?.(document.hidden ? "Hidden" : "Visible");
    if (document.hidden) savePosition();
    else {
      onChange();
      onTime();
    }
    if (!audio.paused) {
      if (document.hidden) prepare();
      else {
        mix.wake();
        if (stagedUrl && prefs.fade && !output.status().wireless) {
          primeDecoder(stagedUrl);
          stagedUrl = undefined;
        }
      }
    }
    media.refresh();
  }
  window.addEventListener("pageshow", refreshSession);
  document.addEventListener("visibilitychange", refreshSession);
  media.configure(prefs.remote);
  let last = { ...prefs };
  return {
    queue,
    load,
    save,
    step,
    sleep,
    get range() {
      return [loopStart, loopEnd] as const;
    },
    mark() {
      if (loopStart === undefined) {
        loopStart = audio.currentTime;
        discard();
      } else if (
        loopEnd === undefined &&
        audio.currentTime > loopStart + 0.25
      ) {
        loopEnd = audio.currentTime;
        audio.currentTime = loopStart;
      } else loopStart = loopEnd = undefined;
      onChange();
    },
    playOnce(track: Track) {
      const snapshot =
        queue.once ??
        (queue.track
          ? queue.snapshot(pending ?? audio.currentTime)
          : undefined);
      queue.start([track]);
      queue.repeat = 0;
      queue.once = snapshot;
      return load();
    },
    renameContext(old: string, next?: string) {
      if (playingContext === old) playingContext = next;
      if (queue.context === old) queue.context = next;
      if (queue.once?.context === old) queue.once.context = next;
      save();
    },
    updateMetadata: metadata,
    output,
    set onSystemChange(listener: () => void) {
      systemChanged = listener;
    },
    get mediaStatus() {
      return media.status;
    },
    get audio() {
      return audio;
    },
    get deadline() {
      return deadline;
    },
    configure() {
      if (
        last.fade !== prefs.fade ||
        last.preload !== prefs.preload ||
        last.gapless !== prefs.gapless
      ) {
        stopTail();
        discard();
      }
      if (last.speed !== prefs.speed)
        audio.defaultPlaybackRate = audio.playbackRate = prefs.speed;
      if (
        last.eq !== prefs.eq ||
        last.replayGain !== prefs.replayGain ||
        last.bass !== prefs.bass ||
        last.mid !== prefs.mid ||
        last.treble !== prefs.treble ||
        last.level !== prefs.level ||
        last.balance !== prefs.balance ||
        last.fade !== prefs.fade
      ) {
        if (!audio.paused) route(audio);
        mix.configure();
      }
      if (last.remote !== prefs.remote) {
        if (!prefs.remote) cancelPlayRequest();
        media.configure(prefs.remote);
      }
      if (last.remember !== prefs.remember) save();
      if (last.history !== prefs.history) listenerTime = 0;
      last = { ...prefs };
    },
    removeImports(ids?: Set<string>) {
      stopTail();
      discard();
      const current = queue.items[queue.index];
      queue.items = queue.items.filter((e) =>
        ids ? !ids.has(e.track.id) : sources.has(e.track.id),
      );
      queue.original = null;
      queue.index = queue.items.indexOf(current);
      if (queue.index >= 0) {
        save();
        return;
      }
      finish("Removed");
      serial++;
      cancelPlayRequest();
      loaded = null;
      loading = false;
      wantPlay = false;
      queue.items = [];
      release(audio);
      sleep(0);
      media.reset();
      write([["state", "playback", null]]).catch(report);
    },
    toggle() {
      if (loading) {
        wantPlay ? pause() : resume();
        return;
      }
      if (loaded !== queue.track) return load();
      audio.paused ? resume() : pause();
    },
    async restore(find: Find) {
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
      if (data && !queue.track) {
        const pos = queue.recover(data, find);
        if (pos !== undefined) await load(false, prefs.remember ? pos : 0);
      }
    },
    start(
      items: Track[],
      index: number,
      random = false,
      context?: string,
      position = 0,
    ) {
      queue.start(items, index, random, context);
      return load(true, position);
    },
  };
}
