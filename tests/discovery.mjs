import test from "node:test";
import assert from "node:assert/strict";
import { albumId, groupBy, Catalog, search } from "../src/library/catalog.ts";
import {
  fit,
  smart,
  gainScale,
  folderChanges,
  parseLyrics,
  totals,
} from "../src/library/discovery.ts";
import { modeDefaults, validExtras } from "../src/library/preferences.ts";
import { Queue } from "../src/engine/queue.ts";
import { metadata } from "../src/library/metadata.ts";
import { archive, unpack, playbackSnapshot } from "../src/library/backup.ts";

const songs = Array.from({ length: 6 }, (_, n) => ({
  id: String(n),
  title: "Song " + n,
  album: "Demo",
  artist: "Artist " + n,
  genre: "Test",
  added: 1,
  duration: 60 + n * 10,
}));
test("albums split by artist, group compilations and invalidate search after edits", () => {
  const [a, b] = songs;
  assert.equal(groupBy([a, b], "album", true).size, 2);
  const catalog = new Catalog();
  const comp = songs.map((t) =>
    catalog.put({ ...t, albumArtist: "Various artists" }),
  );
  assert.equal(groupBy(comp, "album", true).size, 1);
  assert.equal(albumId(comp[0]), albumId(comp[1]));
  assert.equal(search(comp, "various").length, 6);
  catalog.edits.set(a.id, { title: "Renamed" });
  const current = catalog.put({ ...a });
  assert.equal(current, comp[0]);
  assert.deepEqual(search(comp, "renamed"), [current]);
  assert.deepEqual(search(comp, "Song 0"), []);
});
test("folder previews limit missing files to scanned roots", () => {
  const old = ["root/a", "root/b", "root/c", "elsewhere/d"].map((k) => ({
    id: "folder:" + k,
    size: 3,
    modified: 5,
  }));
  const files = ["a", "b", "d"].map((k) => ({
    id: "folder:root/" + k,
    file: { size: 3, lastModified: k === "b" ? 7 : 5 },
  }));
  assert.deepEqual(folderChanges(files, old), {
    added: ["folder:root/d"],
    changed: ["folder:root/b"],
    missing: ["folder:root/c"],
  });
});
test("timed lyrics support offsets, fractions, repeated timestamps and chronological navigation", () => {
  assert.deepEqual(
    parseLyrics("[offset:250]\n[01:01.050][00:05]Marker\n[00:03.5]Test"),
    [
      { time: 3.25, text: "Test" },
      { time: 4.75, text: "Marker" },
      { time: 60.8, text: "Marker" },
    ],
  );
  assert.deepEqual(parseLyrics("Untimed text"), []);
});
test("local ID3 lyrics, album artist and gain are parsed with bounded playback amplification", async () => {
  const frames = [];
  for (const [id, text] of [
    ["USLT", "eng\0Test line"],
    ["TPE2", "Compilation"],
    ["TXXX", "REPLAYGAIN_TRACK_GAIN\0-6 dB"],
    ["TXXX", "REPLAYGAIN_TRACK_PEAK\0" + "0.98"],
  ]) {
    const bytes = Buffer.from(text);
    frames.push(
      ...Buffer.from(id),
      0,
      0,
      0,
      bytes.length + 1,
      0,
      0,
      3,
      ...bytes,
    );
  }
  const file = new File(
    [
      new Uint8Array([
        73,
        68,
        51,
        3,
        0,
        0,
        0,
        0,
        frames.length >> 7,
        frames.length & 127,
        ...frames,
      ]),
    ],
    "demo.mp3",
  );
  const t = await metadata(file);
  assert.equal(t.albumArtist, "Compilation");
  assert.equal(t.lyrics, "Test line");
  assert.equal(t.peak, 0.98);
  assert.ok(Math.abs(gainScale(t) - 0.5012) < 0.001);
  assert.equal(gainScale({ gain: 12, peak: 0.8 }), 1.25);
  assert.equal(gainScale({ gain: 9 }), 1);
});
test("Replay totals and smart playlists honour calendar thresholds and skip counts", () => {
  const now = 200 * 86400000;
  const events = [
    { id: "0", last: 1, plays: 1, seconds: 4, skips: 1 },
    { id: "0", last: 2, plays: 2, seconds: 7, skips: 0 },
    { id: "1", last: now, plays: 1, seconds: 4, skips: 0 },
  ];
  const mix = (name) =>
    smart(
      name,
      songs.map((t) => ({ ...t, liked: t.id === "0" || t.id === "1" })),
      events,
      now,
    ).map((t) => t.id);
  assert.deepEqual(totals(events).get("0"), {
    id: "0",
    last: 2,
    plays: 3,
    seconds: 11,
    skips: 1,
  });
  assert.equal(events[0].seconds, 4);
  assert.deepEqual(mix("Most Played"), ["0", "1"]);
  assert.deepEqual(mix("Time Capsule"), ["0"]);
  assert.deepEqual(mix("Forgotten Favourites"), ["0"]);
  assert.deepEqual(mix("Never Played"), ["2", "3", "4", "5"]);
});
test("Perfect Length uses each available song at most once and excludes unknown lengths", () => {
  const result = fit([{}, ...songs], 3);
  assert.equal(new Set(result).size, result.length);
  assert.equal(
    result.reduce((s, t) => s + t.duration, 0),
    180,
  );
  assert.deepEqual(fit([songs[0]], 2), [songs[0]]);
  assert.deepEqual(fit(songs, Infinity), []);
});
test("shuffle keeps edits and duplicate queue entries distinct across Play Once and recovery", () => {
  const q = new Queue();
  q.smart = () => true;
  q.recent = () => ["2"];
  q.start(songs, 0, false, "collection");
  q.toggleShuffle();
  assert.equal(q.track, songs[0]);
  assert.equal(q.items.at(-1).track, songs[2]);
  q.append([songs[3], songs[3]]);
  q.move(7, 1);
  q.edit("remove", 1);
  const once = q.snapshot(38);
  q.start([songs[1]]);
  q.once = once;
  const data = playbackSnapshot(q.snapshot(0));
  const restored = new Queue();
  assert.equal(
    restored.recover(data, (id) => (id === "1" ? undefined : songs[+id])),
    38,
  );
  restored.toggleShuffle();
  assert.deepEqual(
    restored.items.map((x) => x.track.id),
    ["0", "2", "3", "4", "5", "3"],
  );
  assert.equal(restored.context, "collection");
  assert.equal(
    q.recover(once, (id) => (id === "0" ? undefined : songs[+id])),
    0,
  );
  assert.equal(q.track.id, once.ids[1]);
});
const extras = {
  stats: [],
  places: [],
  covers: [],
  edits: [["0", { lyrics: "test" }]],
  presets: [["Night", [1, 2, 3]]],
  pins: [{ section: "Albums", group: albumId(songs[0]) }],
  modes: [["Travel", modeDefaults("Travel")]],
};
test("backup validation rejects external images, bogus references and unsafe settings", () => {
  assert.equal(validExtras(extras), extras);
  for (const data of [
    { edits: [["a", { image: "https://invalid.example/image" }]] },
    { pins: [{ section: "Albums", group: "bad" }] },
    { presets: [["name", [2, 0, 50]]] },
    { stats: [{ day: "not a day" }] },
  ])
    assert.throws(() => validExtras({ ...extras, ...data }));
});
test("checksums detect changed audio of the same size and earlier archives still restore", async () => {
  const file = new File([new Uint8Array(80)], "silent.wav", {
    type: "audio/wav",
  });
  let json = "";
  for await (const chunk of archive(
    {
      version: 1,
      historyIds: [],
      playlists: [],
      favourites: [],
      extras,
      delta: "baseline.json",
    },
    [songs[0]],
    () => file,
  ))
    json += chunk;
  const read = (text) =>
    unpack(new Blob([text]), async (t, f) => assert.equal(f.size, file.size));
  assert.deepEqual((await read(json)).extras, extras);
  assert.equal(
    (await read(json.replace(/,"crc32":\d+/, ""))).delta,
    "baseline.json",
  );
  await assert.rejects(read(json.replace("AAAA", "BAAA")));
});
