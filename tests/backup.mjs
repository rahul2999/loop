import test from "node:test";
import assert from "node:assert/strict";
import { archive, unpack, playbackSnapshot } from "../src/library/backup.ts";
import { artworkVersion } from "../src/library/artwork.ts";
import { defaults } from "../src/settings.ts";

const state = {
  version: 1,
  settings: defaults,
  historyIds: ["folder:🎵/intro.mp3"],
  favourites: ["b"],
  playlists: [{ name: "Mix", tracks: ["b"] }],
  queue: { ids: ["b"], position: 14, index: 0, order: [0], repeat: 2 },
};
const songs = [state.historyIds[0], "b"].map((id, i) => ({
  id,
  title: '音楽 "Part ' + i + '"',
  artist: "A",
  album: "Test",
  genre: "Fiction",
  added: i,
}));
const files = new Map(
  songs.map(({ id }, i) => [
    id,
    new File([new Uint8Array(500001 + i).fill(171)], i + ".mp3", {
      type: "audio/mpeg",
      lastModified: 120,
    }),
  ]),
);
async function backup(items) {
  const parts = [];
  for await (const part of archive(state, items, (t) => files.get(t.id)))
    parts.push(part);
  return new Blob(parts);
}
test("full library is valid JSON and restores identical file bytes, tags and references", async () => {
  const blob = await backup(songs);
  assert.equal(JSON.parse(await blob.text()).songs.length, 2);
  const seen = [];
  const data = await unpack(blob, async (t, f) => {
    seen.push(t.id);
    const original = files.get(t.id);
    assert.deepEqual(t, {
      ...songs[seen.length - 1],
      size: original.size,
      modified: original.lastModified,
      artworkVersion,
    });
    assert.deepEqual(await f.arrayBuffer(), await original.arrayBuffer());
    assert.equal(f.lastModified, 120);
  });
  assert.deepEqual(
    seen,
    songs.map((t) => t.id),
  );
  assert.deepEqual(data, { ...state, count: 2 });
  assert.deepEqual(playbackSnapshot(data.queue), state.queue);
});
test("archives support empty libraries and reject truncation and invalid queue state", async () => {
  const empty = await backup([]);
  assert.equal((await unpack(empty, assert.fail)).count, 0);
  const blob = await backup(songs);
  await assert.rejects(unpack(blob.slice(0, 20000), assert.fail));
  assert.equal(playbackSnapshot({ ...state.queue, index: 88 }), null);
  assert.equal(playbackSnapshot({ ...state.queue, order: [-1] }).order, null);
});

test("backup restore rejects invalid incremental requirements before importing or applying settings", async () => {
  const raw = await (await backup([songs[0]])).text();
  for (const patch of [
    { requires: [] },
    { delta: "full", requires: [["id", -1, 12]] },
    { delta: "full", requires: [["id", 43, "yesterday"]] },
    { checksum: "invalid" },
  ]) {
    const lines = raw.split("\n");
    lines[1] = JSON.stringify({ ...JSON.parse(lines[1]), ...patch });
    let changed = false;
    const apply = () => {
      changed = true;
    };
    await assert.rejects(
      unpack(new Blob([lines.join("\n")]), apply, apply),
      /Invalid Loop backup/,
    );
    assert.equal(changed, false);
  }
});
test("restoring a temporary queue preserves one return point and sanitises invalid playback values", () => {
  const base = {
    ids: ["b", "c"],
    index: 0,
    position: 28,
    repeat: 1,
    order: [1, 0],
  };
  const current = {
    ...base,
    position: -5,
    repeat: 9,
    order: [1, 1],
    once: { ...base, once: base },
  };
  const restored = playbackSnapshot(current);
  assert.equal(restored.repeat, 0);
  assert.equal(restored.position, 0);
  assert.equal(restored.order, null);
  assert.deepEqual(restored.once, base);
});
