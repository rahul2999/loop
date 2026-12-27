import test from "node:test";
import assert from "node:assert/strict";
import { Catalog, groupBy, search, ordered } from "../src/library/catalog.ts";
import { letterStops } from "../src/library/letters.ts";
import {
  allowed,
  scanDirectory,
  folderSelection,
  ingest,
  saveSidecar,
} from "../src/library/folders.ts";
import { prefs } from "../src/settings.ts";
import { metadata } from "../src/library/metadata.ts";

const data = [
  {
    id: "a",
    title: "Étude 10",
    artist: "Sage",
    genre: "Solo",
    album: "B",
    number: 2,
    added: 10,
    size: 300,
  },
  {
    id: "b",
    title: "Étude 2",
    artist: "River",
    genre: "Solo",
    album: "B",
    number: 3,
    added: 30,
    size: 200,
  },
  {
    id: "c",
    title: "Arc",
    artist: "Sage",
    genre: "Pop",
    album: "A",
    number: 1,
    disc: 2,
    added: 20,
    size: 100,
  },
];
const ids = (items) => items.map((t) => t.id).join("");
test("numeric title sorting, directions, album order and grouping leave the source intact", () => {
  for (const [sort, expected] of Object.entries({
    Title: "cba",
    Artist: "bca",
    Album: "cab",
    Genre: "cba",
    "Date added": "bca",
    "File size": "abc",
  })) {
    prefs.sort = sort;
    prefs.reverse = false;
    assert.equal(ids(ordered(data)), expected);
    prefs.reverse = true;
    assert.equal(ids(ordered(data)), [...expected].reverse().join(""));
  }
  assert.equal(ids(ordered(data, "Albums")), "abc");
  assert.equal(ids(ordered(data, "Recently Added")), "bca");
  assert.equal(ids(groupBy(data, "album").get("B")), "ab");
  assert.equal(ids(data), "abc");
});
test("accent-insensitive search refreshes cached fields without replacing queue references", () => {
  const catalog = new Catalog();
  const ref = catalog.put(data[0]);
  assert.equal(ids(search(catalog.items, "sage etUDe")), "a");
  catalog.put({ ...data[0], title: "New title" });
  assert.equal(catalog.find("a"), ref);
  assert.equal(search(catalog.items, "etude").length, 0);
  assert.equal(ids(search(catalog.items, "new solo")), "a");
});
test("folder permissions never prompt on launch, nested handles and file picker use the same keys", async () => {
  let prompts = 0;
  const handle = {
    queryPermission: async () => "prompt",
    requestPermission: async () => {
      prompts++;
      return "granted";
    },
  };
  assert.equal(await allowed(handle), false);
  assert.equal(prompts, 0);
  assert.equal(await allowed(handle, true), true);
  assert.equal(prompts, 1);
  const file = new File(["x"], "solo.mp3");
  Object.defineProperty(file, "webkitRelativePath", {
    value: "Music/Album/solo.mp3",
  });
  const directory = (name, entries) => ({
    kind: "directory",
    name,
    values: () => entries.values(),
  });
  const result = await scanDirectory(
    directory("Music", [
      directory("Album", [
        { name: "solo.mp3", getFile: () => file },
        { name: "notes.txt" },
      ]),
    ]),
  );
  assert.deepEqual(result.files, folderSelection([file]));
  assert.equal(result.files[0].id, "folder:Music/Album/solo.mp3");
});
test("saving a folder preserves playlist IDs, skips unchanged copies and handles storage exhaustion", async () => {
  const catalog = new Catalog();
  const file = new File(["bytes"], "song.mp3", { lastModified: 25 });
  const id = "folder:Music/song.mp3",
    files = [{ file, id }];
  const records = [];
  const opts = {
    catalog,
    copy: false,
    liked: () => true,
    progress() {},
    persist: (t, f) => records.push([t, f]),
    cancelled: () => false,
  };
  await ingest(files, opts);
  assert.equal(catalog.sources.get(id), file);
  const ref = catalog.find(id);
  opts.copy = true;
  await ingest(files, opts);
  assert.equal(catalog.find(id), ref);
  assert.ok(ref.liked);
  assert.equal(catalog.sources.size, 0);
  assert.equal((await ingest(files, opts)).skipped, 1);
  assert.equal(records.length, 1);
  const second = new File(["changed"], "song.mp3", { lastModified: 28 });
  opts.persist = () => {
    throw new DOMException("Full", "QuotaExceededError");
  };
  assert.equal((await ingest([{ id, file: second }], opts)).full, true);
  assert.equal(catalog.find(id).modified, 25);
  assert.equal(
    (await ingest(files, { ...opts, cancelled: () => true })).stopped,
    true,
  );
});
test("folder settings require write access and refuse to overwrite an unrelated JSON file", async () => {
  let saved,
    existing = "";
  const handle = {
    requestPermission: async () => "granted",
    getDirectoryHandle: async (name) => {
      assert.equal(name, "Loop");
      return {
        getFileHandle: async (path) => {
          assert.equal(path, "settings.json");
          return {
            getFile: async () => new Blob([existing]),
            createWritable: async () => ({
              write: (s) => (saved = s),
              close() {},
            }),
          };
        },
      };
    },
  };
  await saveSidecar(handle, { version: 1 });
  assert.equal(JSON.parse(saved).source, "Loop settings");
  existing = '{"private":true}';
  await assert.rejects(saveSidecar(handle, {}));
  handle.requestPermission = async () => "denied";
  await assert.rejects(saveSidecar(handle, {}));
});
test("track and disc tags support number/total notation", async () => {
  const frame = (key, value) =>
    Buffer.concat([
      Buffer.from(key),
      Buffer.from([0, 0, 0, 1 + value.length, 0, 0, 3]),
      Buffer.from(value),
    ]);
  const payload = Buffer.concat([frame("TRCK", "03/12"), frame("TPOS", "2/2")]);
  const t = await metadata(
    new File(
      [Buffer.from([73, 68, 51, 3, 0, 0, 0, 0, 0, payload.length]), payload],
      "x.mp3",
    ),
  );
  assert.equal(t.disc, 2);
  assert.equal(t.number, 3);
});

test("letter shortcuts preserve sort direction, fold accents and group numbers", () => {
  const names = ["99", "03", "Élan", "else", ...Array(16).fill("Zed")];
  const stops = (values) => letterStops(values, (name) => name);
  assert.deepEqual(stops(names), [
    { letter: "#", index: 0 },
    { letter: "E", index: 2 },
    { letter: "Z", index: 4 },
  ]);
  assert.deepEqual(stops(names.toReversed()), [
    { letter: "Z", index: 0 },
    { letter: "E", index: 16 },
    { letter: "#", index: 18 },
  ]);
  assert.deepEqual(stops(names.slice(0, 12)), []);
  assert.deepEqual(stops(Array(60).fill("Only")), []);
});

test("cancelling an import leaves committed files usable and retrying fills only the gaps", async () => {
  const catalog = new Catalog();
  const files = ["A", "B", "C"].map((name) => ({
    file: new File(["audio"], name + ".mp3", { lastModified: 4 }),
  }));
  const stored = [];
  const options = {
    catalog,
    copy: true,
    duplicates: true,
    liked: () => false,
    progress() {},
    persist: async (track) => {
      stored.push(track.id);
    },
    cancelled: () => stored.length === 1,
  };
  const interrupted = await ingest(files, options);
  assert.equal(interrupted.stopped, true);
  assert.equal(catalog.items.length, 1);
  assert.equal(catalog.items[0].id, stored[0]);
  const retry = await ingest(files, { ...options, cancelled: () => false });
  assert.equal(retry.skipped, 1);
  assert.equal(retry.saved, 2);
  assert.equal(new Set(stored).size, 3);
  assert.deepEqual(
    catalog.items.map((t) => t.title),
    ["A", "B", "C"],
  );
});
