import type { Track, TextField } from "../types/index.ts";
import { picture, maxPicture } from "./artwork.ts";

import { readComment } from "./discovery.ts";
const fields = new Map(
  Object.entries({
    TIT2: "title",
    TT2: "title",
    TPE1: "artist",
    TPE2: "albumArtist",
    TP2: "albumArtist",
    TP1: "artist",
    TALB: "album",
    TAL: "album",
    TCON: "genre",
    TCO: "genre",
    TRCK: "number",
    TRK: "number",
    TPOS: "disc",
    TPA: "disc",
  }),
);
function integer(b: Uint8Array, i: number, n: number, base = 256) {
  let total = 0;
  for (let j = i; j < i + n; j++) total = total * base + (b[j] & (base - 1));
  return total;
}
function unsync(bytes: Uint8Array<ArrayBuffer>) {
  let end = 0;
  for (let i = 0; i < bytes.length; i++) {
    bytes[end++] = bytes[i];
    if (bytes[i] === 255 && bytes[i + 1] === 0) i++;
  }
  return bytes.subarray(0, end);
}
function attached(data: Uint8Array<ArrayBuffer>, legacy: boolean) {
  // APIC uses a null-terminated MIME string. PIC uses a three-byte format.
  const typeIndex = legacy ? 4 : data.indexOf(0, 1) + 1;
  if (!typeIndex || typeIndex + 2 >= data.length) return;
  const type = data[typeIndex];
  let start = typeIndex + 1;
  if (data[0] === 1 || data[0] === 2) {
    while (start + 1 < data.length && (data[start] || data[start + 1]))
      start += 2;
    start += 2;
  } else {
    start = data.indexOf(0, start) + 1;
    if (!start) return;
  }
  // Some taggers use a single terminator even with UTF-16. Do not accept
  // arbitrary data or linked URLs in place of an embedded raster image.
  const blob =
    picture(data.subarray(start)) || picture(data.subarray(typeIndex + 2));
  if (blob) return { blob, type };
}
export async function id3(file: Blob, track: Track) {
  const header = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  const version = header[3],
    legacy = version === 2,
    flags = header[5];
  if (
    ![2, 3, 4].includes(version) ||
    header.length < 10 ||
    (legacy && flags & 64)
  )
    return;
  const length = Math.min(integer(header, 6, 4, 128), maxPicture + 1024 * 1024);
  let bytes = new Uint8Array(await file.slice(10, 10 + length).arrayBuffer());
  if (version < 4 && flags & 128) bytes = unsync(bytes);
  let i = 0;
  if (flags & 64) {
    if (bytes.length < 4) return;
    i = version === 4 ? integer(bytes, 0, 4, 128) : 4 + integer(bytes, 0, 4);
  }
  const width = legacy ? 6 : 10;
  let front = false;
  for (
    let frame = 0;
    frame < 2048 && i + width <= bytes.length && bytes[i];
    frame++
  ) {
    const key = String.fromCharCode(...bytes.subarray(i, i + (legacy ? 3 : 4)));
    const size = legacy
      ? integer(bytes, i + 3, 3)
      : integer(bytes, i + 4, 4, version === 4 ? 128 : 256);
    const format = legacy ? 0 : bytes[i + 9];
    i += width;
    if (!size || size > bytes.length - i) break;
    let value = bytes.subarray(i, i + size);
    i += size;
    if (format & (version === 4 ? 12 : 192)) continue;
    if (format & (version === 4 ? 64 : 32)) value = value.subarray(1);
    if (version === 4) {
      if (format & 1) value = value.subarray(4);
      if (flags & 128 || format & 2) value = unsync(value);
    }
    if (!value.length) continue;
    if (
      ["TXXX", "TXX", "USLT", "ULT", "SYLT", "SLT"].includes(key) &&
      value.length <= 256000
    ) {
      const encoding =
        ["windows-1252", "utf-16", "utf-16be", "utf-8"][value[0]] || "utf-8";
      const decode = new TextDecoder(encoding);
      const width = value[0] === 1 || value[0] === 2 ? 2 : 1;
      const sync = key === "SYLT" || key === "SLT";
      let at = sync ? 6 : key[0] === "T" ? 1 : 4;
      function string() {
        const start = at;
        while (
          at < value.length &&
          (value[at] || (width === 2 && value[at + 1]))
        )
          at += width;
        const text = decode.decode(value.subarray(start, at));
        at += width;
        return text;
      }
      const description = string();
      if (sync && value[4] === 2) {
        const lines = [];
        while (at < value.length && lines.length < 5000) {
          const part = string();
          if (at + 4 > value.length) break;
          const ms = integer(value, at, 4);
          at += 4;
          lines.push(
            "[" +
              Math.floor(ms / 60000) +
              ":" +
              ((ms % 60000) / 1000).toFixed(3) +
              "]" +
              part.trim(),
          );
        }
        if (lines.length) track.lyrics = lines.join("\n");
      } else if (!sync) {
        const data = decode
          .decode(value.subarray(at))
          .replaceAll("\0", "")
          .trim();
        if (key[0] === "T" && /^replaygain_/i.test(description))
          readComment(track, description, data);
        else if (key[0] === "U" && !track.lyrics) track.lyrics = data;
      }
    }
    const field = fields.get(key);
    if (field && value.length < 65536) {
      const encoding =
        ["windows-1252", "utf-16", "utf-16be", "utf-8"][value[0]] || "utf-8";
      const text = new TextDecoder(encoding)
        .decode(value.subarray(1))
        .split("\0")[0]
        .trim();
      if (text) {
        if (field === "disc" || field === "number")
          track[field] = parseInt(text, 10) || null;
        else track[field as TextField] = text;
      }
    }
    if (!front && (key === "APIC" || key === "PIC")) {
      const cover = attached(value, key === "PIC");
      if (cover && (cover.type === 3 || !track.picture)) {
        track.picture = cover.blob;
        front = cover.type === 3;
      }
    }
  }
}
