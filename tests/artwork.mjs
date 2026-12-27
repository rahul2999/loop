import test from "node:test";
import assert from "node:assert/strict";
import { metadata } from "../src/library/metadata.ts";
import { Catalog } from "../src/library/catalog.ts";
import { maxPicture } from "../src/library/artwork.ts";

const png = Buffer.from("89504e470d0a1a0a", "hex"),
  jpeg = Buffer.from("ffd8ffc00011ffd9", "hex");
const cat = (...items) => Buffer.concat(items.map((v) => Buffer.from(v)));
function uint(value, n = 4) {
  const b = Buffer.alloc(n);
  b.writeUIntBE(value, 0, n);
  return b;
}
const sync = (n) =>
  Buffer.from([n >> 21, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
const tag = (data, version = 3, flags = 0) =>
  cat("ID3", [version, 0, flags], sync(data.length), data);
function frame(value, v = 3, format = 0) {
  if (v === 2) return cat("PIC", uint(value.length, 3), value);
  return cat(
    "APIC",
    v === 4 ? sync(value.length) : uint(value.length),
    [0, format],
    value,
  );
}
const apic = (img, type = 3) =>
  cat([1], "image/jpg", [0, type], [255, 254, 65, 0, 0, 0], img);
const file = (bytes, name = "test.mp3") => new File([bytes], name);
async function expectCover(input, bytes) {
  const { picture } = await metadata(input);
  assert.ok(picture);
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), bytes);
}
test("ID3v2.3 handles UTF-16 descriptions, MIME aliases, multiple pictures and extended header", async () => {
  const frames = cat(
    uint(6),
    Buffer.alloc(6),
    frame(apic(png, 4)),
    frame(apic(jpeg)),
    frame(apic(png, 6)),
  );
  await expectCover(file(tag(frames, 3, 64)), jpeg);
});
test("older PIC and unsynchronised ID3v2.4 frames with a data length indicator decode", async () => {
  await expectCover(
    file(tag(frame(cat([0], "JPG", [3, 0], jpeg), 2), 2)),
    jpeg,
  );
  const encoded = cat([0], "image/jpg", [0, 3, 0], [255, 0], jpeg.subarray(1));
  await expectCover(
    file(tag(frame(cat(sync(encoded.length - 1), encoded), 4, 3), 4)),
    jpeg,
  );
});
test("large covers cross the old 2 MiB boundary, linked images and truncated frames stay out", async () => {
  const large = cat(jpeg, Buffer.alloc(2100000));
  await expectCover(file(tag(frame(apic(large)))), large);
  for (const payload of [
    cat([0], "-->", [0, 3, 0], "https://example.org/x"),
    Buffer.alloc(3),
    Buffer.from("svg"),
  ]) {
    const { picture } = await metadata(file(tag(frame(payload))));
    assert.equal(picture, undefined);
  }
  assert.equal(
    (await metadata(file(tag(cat("APIC", uint(maxPicture), [0, 0, 0])))))
      .picture,
    undefined,
  );
});
test("MP4 artwork is detached and detected by bytes even with an unset data type", async () => {
  const box = (name, data) => cat(uint(data.length + 8), name, data);
  let body = box("data", cat(Buffer.alloc(8), png));
  for (const key of ["covr", "ilst", "meta", "udta", "moov"])
    body = box(key, key === "meta" ? cat(Buffer.alloc(4), body) : body);
  const track = await metadata(
    file(cat(box("ftyp", "M4A "), body), "song.m4a"),
  );
  assert.equal(track.picture.type, "image/png");
  assert.deepEqual(Buffer.from(await track.picture.arrayBuffer()), png);
});
test("FLAC, AIFF and WAVE read embedded front covers", async () => {
  const picture = cat(
    uint(3),
    uint(9),
    "image/png",
    uint(0),
    Buffer.alloc(16),
    uint(png.length),
    png,
  );
  await expectCover(
    file(cat("fLaC", [134], uint(picture.length, 3), picture), "x.flac"),
    png,
  );
  const data = tag(frame(apic(jpeg)));
  for (const wav of [true, false]) {
    const len = uint(data.length);
    const bytes = cat(
      wav ? "RIFF" : "FORM",
      uint(12 + data.length),
      wav ? "WAVE" : "AIFF",
      "ID3 ",
      wav ? len.reverse() : len,
      data,
    );
    await expectCover(file(bytes, wav ? "x.wav" : "x.aif"), jpeg);
  }
});
test("art can be shared within an identified album, never across unknown albums or different artists", () => {
  const catalog = new Catalog();
  const details = { artist: "Band", album: "One" };
  const sibling = catalog.put({ id: "1", ...details });
  const pictured = catalog.put({
    id: "2",
    ...details,
    picture: new Blob([png]),
  });
  assert.equal(sibling.coverSource, pictured);
  assert.equal(
    catalog.put({ id: "3", ...details, artist: "Other" }).coverSource,
    undefined,
  );
  catalog.put({
    id: "4",
    album: "Unknown album",
    artist: "Band",
    picture: new Blob([png]),
  });
  assert.equal(
    catalog.put({ id: "5", album: "Unknown album", artist: "Band" })
      .coverSource,
    undefined,
  );
  catalog.put({ id: "2", ...details });
  assert.equal(sibling.coverSource, undefined);
  catalog.removeCopies();
  assert.equal(catalog.covers.size, 0);
});
