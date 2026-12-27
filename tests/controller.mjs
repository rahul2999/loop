import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";

test("restore pauses, sleep stops at track end, next loads and previous restarts", async () => {
  const records = new Map();
  let opened;
  const db = {
    transaction: () => ({
      objectStore() {
        return {
          put(value, key) {
            records.set(key, value);
            queueMicrotask(() => this.tx.oncomplete());
          },
          tx: this,
          get(key) {
            const r = { result: records.get(key) };
            queueMicrotask(() => r.onsuccess());
            return r;
          },
        };
      },
    }),
  };
  globalThis.indexedDB = {
    open: () => ({ result: db, addEventListener: (_, fn) => (opened = fn) }),
  };
  globalThis.window = globalThis.document = new EventTarget();
  const { createPlayer } = await import("../src/engine/controller.ts");
  opened();
  const audio = new EventTarget();
  Object.assign(audio, {
    currentTime: 0,
    duration: 100,
    paused: true,
    load() {
      this.paused = true;
    },
    async play() {
      this.paused = false;
    },
    pause() {
      this.paused = true;
    },
  });
  const sources = new Map([
    ["a", new Blob()],
    ["b", new Blob()],
  ]);
  const songs = [{ id: "a" }, { id: "b" }];
  const engine = createPlayer({
    audio,
    sources,
    onChange() {},
    onPlay() {},
    onError: assert.fail,
  });
  records.set("playback", { index: 0, ids: ["a", "b"], position: 32 });
  await engine.restore((id) => songs.find((t) => t.id === id));
  audio.onloadedmetadata();
  assert.equal(audio.currentTime, 32);
  assert.equal(audio.paused, true);
  engine.toggle();
  assert.equal(audio.paused, false);
  engine.step(-1);
  assert.equal(audio.currentTime, 0);
  engine.sleep(-1);
  audio.paused = true;
  audio.onended();
  assert.equal(engine.deadline, 0);
  assert.equal(engine.queue.index, 0);
  engine.step(1);
  await tick();
  assert.equal(engine.queue.index, 1);
  assert.equal(audio.paused, false);
  URL.revokeObjectURL(audio.src);
});
test("preloaded tracks switch once and obey speed, sleep and previous preferences", async () => {
  const { createPlayer } = await import("../src/engine/controller.ts");
  const { prefs } = await import("../src/settings.ts");
  prefs.speed = 1.5;
  prefs.previous = "Always previous";
  class AudioMock extends EventTarget {
    currentTime = 0;
    duration = 60;
    paused = true;
    readyState = 4;
    async play() {
      this.paused = false;
    }
    load() {
      this.paused = true;
    }
    pause() {
      this.paused = true;
    }
  }
  globalThis.Audio = AudioMock;
  const audio = new AudioMock();
  const songs = [{ id: "a" }, { id: "b" }];
  const sources = new Map(songs.map((t) => [t.id, new Blob()]));
  const engine = createPlayer({
    audio,
    sources,
    onChange() {},
    onPlay() {},
    onError: assert.fail,
  });
  engine.start(songs, 0);
  await tick();
  audio.currentTime = 55;
  audio.dispatchEvent(new Event("timeupdate"));
  await tick();
  audio.onended();
  assert.equal(engine.queue.index, 1);
  assert.notEqual(engine.audio, audio);
  assert.equal(engine.audio.playbackRate, 1.5);
  audio.onended();
  assert.equal(engine.queue.index, 1);
  engine.audio.currentTime = 40;
  await engine.step(-1);
  assert.equal(engine.queue.index, 0);
  engine.sleep(-1);
  engine.audio.onended();
  assert.equal(engine.queue.index, 0);
  URL.revokeObjectURL(engine.audio.src);
});

test("a locked screen can advance the preloaded queue on the original audio element and clear controls on stop", async (t) => {
  const { createPlayer } = await import("../src/engine/controller.ts");
  const handlers = {},
    session = {
      setActionHandler: (name, fn) => (handlers[name] = fn),
      setPositionState(value) {
        this.position = value;
      },
    };
  Object.defineProperty(navigator, "mediaSession", {
    value: session,
    configurable: true,
  });
  globalThis.MediaMetadata = class {
    constructor(value) {
      Object.assign(this, value);
    }
  };
  const previousAudio = globalThis.Audio;
  t.after(() => {
    delete navigator.mediaSession;
    delete globalThis.MediaMetadata;
    globalThis.Audio = previousAudio;
    document.hidden = false;
  });
  class Audio extends EventTarget {
    currentTime = 0;
    duration = 60;
    paused = true;
    readyState = 4;
    async play() {
      this.paused = false;
      this.onplay();
      this.onplaying();
    }
    load() {
      this.paused = true;
    }
    pause() {
      if (!this.paused) {
        this.paused = true;
        this.onpause();
      }
    }
    removeAttribute() {
      this.src = "";
    }
  }
  globalThis.Audio = Audio;
  document.hidden = true;
  const audio = new Audio();
  const songs = [
    { id: "a", title: "One" },
    { id: "b", title: "Two" },
  ];
  const sources = new Map(songs.map((t) => [t.id, new Blob()]));
  const engine = createPlayer({
    audio,
    sources,
    onChange() {},
    onPlay() {},
    onError: assert.fail,
  });
  engine.start(songs, 0);
  await tick();
  assert.equal(session.metadata.title, "One");
  sources.delete("b");
  audio.paused = true;
  audio.onended();
  await tick();
  assert.equal(engine.audio, audio);
  assert.equal(engine.queue.index, 1);
  assert.equal(session.metadata.title, "Two");
  assert.equal(session.playbackState, "playing");
  sources.set("b", new Blob());
  handlers.previoustrack();
  await tick();
  assert.equal(session.metadata.title, "One");
  handlers.nexttrack();
  await tick();
  assert.equal(session.metadata.title, "Two");
  assert.equal(engine.audio, audio);
  handlers.pause();
  assert.equal(audio.paused, true);
  assert.equal(session.playbackState, "paused");
  handlers.play();
  handlers.seekto({ seekTime: 11 });
  assert.equal(audio.currentTime, 11);
  handlers.stop();
  assert.equal(session.metadata, null);
  assert.equal(session.playbackState, "none");
  assert.equal(audio.currentTime, 0);
  assert.equal(session.position, undefined);
  URL.revokeObjectURL(audio.src);
});
