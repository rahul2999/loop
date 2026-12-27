import type { Track, TextField } from "../types/index.ts";
import { id3 } from "./id3.ts";
import { chunkedID3, flac } from "./containers.ts";
import { artworkVersion, compact, detached, maxPicture } from "./artwork.ts";

export async function metadata(file: File) {
  const t: Track = {
    size: file.size,
    modified: file.lastModified,
    title: file.name.replace(/\.[^.]+$/, ""),
    artist: "Unknown artist",
    album: "Unknown album",
    genre: "Unknown genre",
    added: Date.now(),
    id: JSON.stringify([file.name, file.size, file.lastModified]),
  };
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const tag = String.fromCharCode(...header);
  try {
    if (tag.startsWith("ID3")) await id3(file, t);
    else if (tag.slice(4, 8) === "ftyp" || tag.slice(4, 8) === "moov")
      await mp4(file, t);
    else if (tag.startsWith("fLaC")) await flac(file, t);
    else if (tag.startsWith("RIFF") || tag.startsWith("FORM"))
      await chunkedID3(file, t, tag.startsWith("RIFF"));
    t.artworkVersion = artworkVersion;
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "RangeError") throw error;
  }
  if (/\.mp3$/i.test(file.name)) {
    const start = tag.startsWith("ID3")
      ? 10 + header.slice(6, 10).reduce((n, x) => n * 128 + (x & 127), 0)
      : 0;
    const b = new Uint8Array(
      await file.slice(start, start + 1024).arrayBuffer(),
    );
    for (let i = 0; i + 3 < b.length; i++) {
      if (b[i] !== 255 || (b[i + 1] & 230) !== 226) continue;
      const version = (b[i + 1] >> 3) & 3,
        index = (b[i + 2] >> 2) & 3;
      if (version === 1 || index === 3) continue;
      t.codec = "MP3";
      t.sampleRate =
        [44100, 48000, 32000][index] /
        (version === 3 ? 1 : version === 2 ? 2 : 4);
      break;
    }
  }
  if (t.picture) t.picture = await compact(t.picture);
  return t;
}

// Skip mdat by offset, including for files with a trailing moov. Bound both
// the number of boxes and the data read from untrusted metadata.
async function mp4(file: File, t: Track) {
  let budget = 512,
    remaining = maxPicture + 1024 * 1024;
  const fields = {
    "©nam": "title",
    "©ART": "artist",
    aART: "albumArtist",
    "©lyr": "lyrics",
    "©alb": "album",
    "©gen": "genre",
    trkn: "number",
    disk: "disc",
  };
  async function walk(start: number, end: number, path: string): Promise<void> {
    for (let i = start; i + 8 <= end && --budget > 0; ) {
      const h = new DataView(await file.slice(i, i + 16).arrayBuffer());
      const key = String.fromCharCode(...new Uint8Array(h.buffer, 4, 4));
      let size = h.getUint32(0),
        body = i + 8;
      if (size === 1 && h.byteLength === 16) {
        size = Number(h.getBigUint64(8));
        body += 8;
      }
      const next = i + (size || end - i);
      if (next < body || next > end) return;
      if (key === "stsd" && path === "stbl" && next - body >= 44) {
        const desc = new DataView(
          await file.slice(body, body + 44).arrayBuffer(),
        );
        const kind = String.fromCharCode(...new Uint8Array(desc.buffer, 12, 4));
        if (["mp4a", "alac", "fLaC", "Opus", "ac-3"].includes(kind)) {
          t.codec = kind === "mp4a" ? "MPEG-4 Audio" : kind.toUpperCase();
          t.sampleRate = desc.getUint16(40);
        }
      } else if (
        path === "ilst" &&
        (Object.hasOwn(fields, key) || key === "covr")
      )
        await walk(body, next, key);
      else if (
        key === "data" &&
        next - body > 8 &&
        next - body - 8 <= remaining
      ) {
        const v = file.slice(body + 8, next);
        remaining -= v.size;
        if (path === "covr") {
          if (!t.picture) {
            const image = await detached(v);
            if (image) t.picture = image;
          }
        } else if ((path === "trkn" || path === "disk") && v.size >= 4) {
          t[path === "trkn" ? "number" : "disc"] = new DataView(
            await v.slice(0, 4).arrayBuffer(),
          ).getUint16(2);
        } else if (
          Object.hasOwn(fields, path) &&
          v.size < 65536 &&
          path !== "trkn" &&
          path !== "disk"
        )
          t[fields[path as keyof typeof fields] as TextField] =
            (await v.text()).replaceAll("\0", "").trim() ||
            t[fields[path as keyof typeof fields] as TextField];
      } else if (
        (path === "" && key === "moov") ||
        (path === "moov" && (key === "udta" || key === "trak")) ||
        (path === "trak" && key === "mdia") ||
        (path === "mdia" && key === "minf") ||
        (path === "minf" && key === "stbl") ||
        (["moov", "udta"].includes(path) && key === "meta") ||
        (path === "meta" && key === "ilst")
      ) {
        let start = body;
        if (key === "meta") {
          // QuickTime metadata can omit the FullBox version and flags.
          const kind = String.fromCharCode(
            ...new Uint8Array(
              await file.slice(body + 4, body + 8).arrayBuffer(),
            ),
          );
          if (!["hdlr", "ilst", "keys"].includes(kind)) start += 4;
        }
        await walk(start, next, key);
      }
      i = next;
    }
  }
  await walk(0, file.size, "");
  return t;
}
