import test from "node:test";
import assert from "node:assert/strict";
import { change, prefs, validate, defaults, compare } from "../src/settings.js";
import { metadata } from "../src/library/metadata.js";
import { playable, isAudio, accept } from "../src/library/formats.js";
import { readFileSync, readdirSync } from "node:fs";

test("preferences survive reload and reject invalid backup values", async () => {
  let saved;
  globalThis.localStorage = {
    setItem: (_, v) => (saved = v),
    getItem: () => saved,
  };
  assert.ok(change({ fade: 6, theme: "Dark", history: false, sort: "Artist" }));
  const { prefs: restored } = await import("../src/settings.js?reload");
  assert.deepEqual(restored, prefs);
  assert.equal(restored.fade, 6);
  assert.ok(compare({ artist: "A" }, { artist: "Z" }) < 0);
  assert.deepEqual(
    validate({ fade: -1, speed: 1234, history: "no", extra: 1 }),
    defaults,
  );
  change(defaults);
});
test("the offline cache and readiness probe cover every module and stylesheet", () => {
  for (const filename of readdirSync("src", { recursive: true })) {
    if (!/\.(js|css)$/.test(filename)) continue;
    for (const file of ["src/offline.js", "sw.js"])
      assert.ok(
        readFileSync(file, "utf8").includes("src/" + filename),
        filename,
      );
  }
});
test("folder and file input share a format list, and normalise generic MIME types", async () => {
  for (const ext of [
    "mp3",
    "aac",
    "mp4",
    "m4a",
    "m4b",
    "alac",
    "wav",
    "aiff",
    "flac",
    "ogg",
    "opus",
    "webm",
  ]) {
    const f = new File(["test"], "file." + ext.toUpperCase(), {
      type: "application/octet-stream",
    });
    assert.ok(isAudio(f));
    assert.ok(accept.includes("." + ext));
    assert.match((await playable(f)).type, /^(audio|video)\//);
  }
  assert.equal(isAudio({ name: "file.txt" }), false);
});
test("PCM AIFF converts to little endian WAV, ignores invalid chunk sizes", async () => {
  const data = Buffer.from(
    "464f524d0000003241494646434f4d4d000000120001000000020010400eac4400000000000053534e440000000c00000000000000001234abcd",
    "hex",
  );
  const wav = await playable(new File([data], "example.aif"));
  assert.equal(wav.type, "audio/wav");
  const bytes = Buffer.from(await wav.arrayBuffer());
  assert.equal(bytes.readUInt32LE(24), 44100);
  assert.equal(bytes.subarray(44).toString("hex"), "3412cdab");
  data.writeUInt32BE(0xffffffff, 16);
  assert.equal(
    (await playable(new File([data], "bad.aiff"))).type,
    "audio/aiff",
  );
});
test("read MP4 tags after media payload without decoding the audio", async () => {
  function box(name, ...data) {
    const b = Buffer.concat([
      Buffer.alloc(4),
      Buffer.from(name, "latin1"),
      ...data,
    ]);
    b.writeUInt32BE(b.length);
    return b;
  }
  const fields = box(
    "ilst",
    box("©nam", box("data", Buffer.alloc(8), Buffer.from("Night"))),
    box("©ART", box("data", Buffer.alloc(8), Buffer.from("Artist"))),
  );
  const t = await metadata(
    new File(
      [
        box("ftyp", Buffer.from("M4A ")),
        box("mdat", Buffer.alloc(500)),
        box("moov", box("udta", box("meta", Buffer.alloc(4), fields))),
      ],
      "demo.m4a",
    ),
  );
  assert.equal(t.title, "Night");
  assert.equal(t.artist, "Artist");
});
