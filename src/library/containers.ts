import type { Track } from "../types/index.ts";
import { maxPicture, picture } from "./artwork.ts";
import { readComment } from "./discovery.ts";
import { id3 } from "./id3.ts";

export async function chunkedID3(file: Blob, t: Track, little: boolean) {
  for (let i = 12, n = 0; i + 8 <= file.size && n++ < 512; ) {
    const bytes = new DataView(await file.slice(i, i + 8).arrayBuffer());
    const key = String.fromCharCode(
      ...new Uint8Array(bytes.buffer, 0, 4),
    ).toLowerCase();
    const size = bytes.getUint32(4, little);
    i += 8;
    if (i + size > file.size) return;
    if (little && key === "fmt " && size >= 16) {
      const fmt = new DataView(await file.slice(i, i + 16).arrayBuffer());
      const codec = fmt.getUint16(0, true);
      if (codec === 1 || codec === 3)
        t.codec = codec === 1 ? "PCM" : "Float PCM";
      t.sampleRate = fmt.getUint32(4, true);
      t.bitDepth = fmt.getUint16(14, true);
      t.bitrate = 8 * fmt.getUint32(8, true);
    }
    if (little && key === "data" && t.bitrate)
      t.duration = (size * 8) / t.bitrate;
    if (key === "id3 ") return id3(file.slice(i, i + size), t);
    i += size + (size % 2);
  }
}

// FLAC PICTURE contains two length-prefixed strings, dimensions, then bytes.
function flacPicture(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 32) return;
  let i = 4;
  for (let j = 0; j < 2; j++) {
    if (i + 4 > view.byteLength) return;
    i += 4 + view.getUint32(i);
  }
  i += 16;
  if (i + 4 > view.byteLength) return;
  const size = view.getUint32(i);
  if (size > view.byteLength - i - 4) return;
  const blob = picture(new Uint8Array(buffer, i + 4, size));
  if (blob) return { blob, front: view.getUint32(0) === 3 };
}
export async function flac(file: Blob, t: Track) {
  let budget = maxPicture + 1024 * 1024;
  for (let i = 4, n = 0; i + 4 <= file.size && n++ < 256; ) {
    const word = new DataView(
      await file.slice(i, i + 4).arrayBuffer(),
    ).getUint32(0);
    const type = (word >>> 24) & 127,
      size = word & 0xffffff;
    i += 4;
    if (i + size > file.size) return;
    if (type === 0 && size === 34) {
      const info = new DataView(await file.slice(i, i + 34).arrayBuffer());
      t.codec = "FLAC";
      t.sampleRate = info.getUint32(10) >>> 12;
      t.bitDepth = 1 + ((info.getUint32(10) >>> 4) & 31);
      if (t.sampleRate)
        t.duration =
          ((info.getUint8(13) & 15) * 2 ** 32 + info.getUint32(14)) /
          t.sampleRate;
    }
    if (type === 4 && size >= 8 && size <= 1048576 && size <= budget) {
      budget -= size;
      const view = new DataView(await file.slice(i, i + size).arrayBuffer());
      let at = 4 + view.getUint32(0, true);
      if (at + 4 <= size) {
        const total = Math.min(1024, view.getUint32(at, true));
        at += 4;
        for (let x = 0; x < total && at + 4 <= size; x++) {
          const n = view.getUint32(at, true);
          at += 4;
          if (at + n > size) break;
          const text = new TextDecoder().decode(
              new Uint8Array(view.buffer, at, n),
            ),
            split = text.indexOf("=");
          at += n;
          if (split > 0)
            readComment(t, text.slice(0, split), text.slice(split + 1).trim());
        }
      }
    }
    if (type === 6 && size <= budget) {
      budget -= size;
      const cover = flacPicture(await file.slice(i, i + size).arrayBuffer());
      if (cover && (cover.front || !t.picture)) t.picture = cover.blob;
      if (cover?.front) budget = Math.min(budget, 1048576);
    }
    if (word >>> 31) return;
    i += size;
  }
}
