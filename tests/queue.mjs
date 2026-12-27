import { Queue } from "../src/engine/queue.ts";
import test from "node:test";
import assert from "node:assert/strict";
const songs = ["a", "b", "c", "d"].map((id) => ({ id }));
const find = (id) => songs.find((t) => t.id === id);
test("Play Next and Add to Queue keep duplicates separate", () => {
  const q = new Queue();
  q.start(songs);
  q.edit("next", 0, songs[0]);
  q.edit("end", 0, songs[1]);
  assert.equal(q.advance(1, 0), "load");
  assert.equal(q.track, songs[0]);
  assert.equal(q.index, 1);
  q.edit("up", 3);
  q.edit("remove", 4);
  assert.deepEqual(q.snapshot(0).ids, ["a", "a", "c", "b", "b"]);
  q.edit("clear");
  assert.deepEqual(q.snapshot(0).ids, ["a", "a"]);
  assert.equal(songs.length, 4);
});
test("shuffle survives restore and preserves order after toggling off", () => {
  const q = new Queue();
  q.start(songs);
  q.toggleShuffle();
  const copy = new Queue();
  const data = q.snapshot(11);
  assert.ok(copy.restore(data, find));
  assert.equal(copy.shuffled, true);
  copy.toggleShuffle();
  assert.deepEqual(copy.snapshot(11).ids, ["a", "b", "c", "d"]);
  assert.equal(copy.track, songs[0]);
});
test("unavailable tracks, previous and repeat", () => {
  const q = new Queue();
  q.start(songs, 2);
  const saved = q.snapshot(50);
  const copy = new Queue();
  assert.equal(
    copy.restore(saved, () => null),
    false,
  );
  assert.ok(copy.restore(saved, (id) => id !== "b" && find(id)));
  assert.equal(copy.index, 1);
  assert.equal(copy.advance(-1, 6), "restart");
  copy.repeat = 2;
  assert.equal(copy.advance(1, 9, true), "restart");
  assert.equal(copy.advance(1, 9), "load");
  assert.equal(copy.advance(1, 9), "stop");
  copy.repeat = 1;
  assert.equal(copy.advance(1, 9), "load");
  assert.equal(copy.track, songs[0]);
});

test("shuffled queue edits and repeated titles preserve the current entry across a restart and unshuffle", () => {
  const q = new Queue();
  q.start([songs[0], songs[0], ...songs], 1);
  q.toggleShuffle();
  q.edit("next", 0, songs[3]);
  q.edit("end", 0, songs[0]);
  q.move(2, 4);
  q.edit("remove", 3);
  const snapshot = q.snapshot(12);
  const other = new Queue();
  assert.equal(other.recover(snapshot, find), 12);
  assert.deepEqual(other.snapshot(12), snapshot);
  const current = other.items[other.index];
  const before = other.items.map((e) => e.track.id).sort();
  other.toggleShuffle();
  assert.equal(other.items[other.index], current);
  assert.deepEqual(other.items.map((e) => e.track.id).sort(), before);
  assert.equal(new Set(other.items).size, other.items.length);
});
