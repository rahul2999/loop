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
  const { createPlayer } = await import("../src/player/controller.js");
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
