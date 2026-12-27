import test from "node:test";
import assert from "node:assert/strict";
import { mergeBackup, isAudio, folderId } from "../src/library/playlist.ts";
test("nested folder references and media filtering", () => {
  assert.equal(
    folderId({ webkitRelativePath: "Music/A/t.mp3" }),
    "folder:Music/A/t.mp3",
  );
  assert.ok(isAudio({ name: "song.M4A" }));
  assert.ok(!isAudio({ name: "Loop-playlists.json" }));
});
test("merge preserves order without duplicates", () => {
  const backup = {
    version: 1,
    playlists: [{ name: "Mix", tracks: ["a", "b"] }],
    favourites: ["b"],
  };
  assert.deepEqual(mergeBackup(backup, { Mix: ["c", "a"] }), {
    lists: { Mix: ["c", "a", "b"] },
    favourites: ["b"],
  });
  assert.throws(() => mergeBackup({ ...backup, version: 3 }, {}));
  assert.throws(() =>
    mergeBackup(
      { ...backup, playlists: [{ name: "__proto__", tracks: [] }] },
      {},
    ),
  );
});
