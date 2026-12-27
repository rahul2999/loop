import type { Track, Backup, Snapshot } from "../types/index.ts";
import { mergeBackup, isAudio } from "./playlist.ts";
import { metadata } from "./metadata.ts";
import { validate } from "../settings.ts";

const first = '{"format":"Loop","version":2,"library":';
const chunkSize = 384 * 1024;
const fields = ["title", "artist", "album", "genre"] as const;
function invalid(): never {
  throw Error("Invalid Loop backup");
}
function encode(bytes: Uint8Array) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 16384)
    raw += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(raw);
}
function decode(text: unknown) {
  if (typeof text !== "string" || text.length > (chunkSize * 4) / 3) invalid();
  const raw = atob(text),
    bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
// Keep large audio payloads in individually parseable JSON strings. Each
// string is independently encoded so a restore never parses the whole file.
export async function* archive(
  state: Backup,
  tracks: Track[],
  resolve: (t: Track) => File | undefined | Promise<File | undefined>,
) {
  yield first +
    "\n" +
    JSON.stringify({ ...state, count: tracks.length }) +
    '\n,"songs":[\n';
  let index = 0;
  for (const t of tracks) {
    const file = await resolve(t);
    if (!file || !file.name) throw Error("File unavailable");
    const header: Record<string, string | number> = {
      id: t.id,
      name: file.name,
      type: file.type,
      lastModified: file.lastModified,
      size: file.size,
      added: t.added,
    };
    for (const key of fields) header[key] = t[key];
    yield (index++ ? "," : "") +
      JSON.stringify(header).slice(0, -1) +
      ',"audioBase64":[\n';
    for (let i = 0; i < file.size; i += chunkSize) {
      const bytes = new Uint8Array(
        await file.slice(i, i + chunkSize).arrayBuffer(),
      );
      if (bytes.length !== Math.min(chunkSize, file.size - i))
        throw Error("File changed");
      yield (i ? "," : "") + '"' + encode(bytes) + '"\n';
    }
    yield "]}\n";
  }
  yield "]}";
}
async function* lines(blob: Blob) {
  const decoder = new TextDecoder();
  let carry = "";
  for (let i = 0; i < blob.size; i += chunkSize) {
    const part = await blob.slice(i, i + chunkSize).arrayBuffer();
    const rows = (carry + decoder.decode(part, { stream: true })).split("\n");
    carry = rows.pop()!;
    if (carry.length > 16000000) invalid();
    for (const row of rows) yield row.trim();
  }
  yield (carry + decoder.decode()).trim();
}
export async function unpack(
  blob: Blob,
  add: (t: Track, file: File, n: number, total: number) => Promise<void>,
) {
  const iterator = lines(blob);
  const line = async () => {
    const { done, value } = await iterator.next();
    if (done) invalid();
    return value;
  };
  if ((await line()) !== first) invalid();
  const data = JSON.parse(await line());
  mergeBackup(data, {});
  if (
    !Array.isArray(data.historyIds) ||
    data.historyIds.length > 20 ||
    data.historyIds.some(
      (x: unknown) => typeof x !== "string" || x.length > 4096,
    )
  )
    invalid();
  data.settings = validate(data.settings);
  if (
    !Number.isSafeInteger(data.count) ||
    data.count < 0 ||
    (await line()) !== ',"songs":['
  )
    invalid();
  const ids = new Set();
  for (let i = 0; i < data.count; i++) {
    const text = await line(),
      suffix = ',"audioBase64":[';
    if (!text.endsWith(suffix) || (i > 0 && !text.startsWith(","))) invalid();
    const t = JSON.parse(text.slice(i ? 1 : 0, -suffix.length) + "}");
    if (
      [t.id, t.name, t.type, ...fields.map((k) => t[k])].some(
        (v) => typeof v !== "string" || v.length > 65536,
      ) ||
      !t.id ||
      t.id.length > 4096 ||
      ids.has(t.id) ||
      !isAudio(t) ||
      !Number.isSafeInteger(t.size) ||
      t.size < 0 ||
      !Number.isFinite(t.added) ||
      !Number.isFinite(t.lastModified)
    )
      invalid();
    ids.add(t.id);
    const parts = [];
    let size = 0;
    while (size < t.size) {
      const row = await line();
      if (size && !row.startsWith(",")) invalid();
      const bytes = decode(JSON.parse(row.slice(size ? 1 : 0)));
      if (bytes.length !== Math.min(chunkSize, t.size - size)) invalid();
      size += bytes.length;
      parts.push(new Blob([bytes]));
    }
    if ((await line()) !== "]}") invalid();
    const file = new File(parts, t.name, {
      type: t.type,
      lastModified: t.lastModified,
    });
    // Derive artwork only from local audio. Never accept a URL from JSON.
    const track = { ...(await metadata(file)), id: t.id, size, added: t.added };
    for (const key of fields) track[key] = t[key];
    await add(track, file, i + 1, data.count);
  }
  if ((await line()) !== "]}" || !(await iterator.next()).done) invalid();
  return data;
}
export function playbackSnapshot(value?: Snapshot): Snapshot | null {
  if (
    !Array.isArray(value?.ids) ||
    !value.ids.every(
      (x: unknown) => typeof x === "string" && x.length <= 4096,
    ) ||
    !Number.isInteger(value.index) ||
    !value.ids[value.index]
  )
    return null;
  const { ids, index, position, repeat, order } = value;
  const validOrder =
    Array.isArray(order) &&
    order.length === ids.length &&
    new Set(order).size === ids.length &&
    order.every((i) => Number.isInteger(i) && i >= 0 && i < ids.length);
  return {
    ids,
    index,
    position: Number.isFinite(position) && position > 0 ? position : 0,
    repeat: [1, 2].includes(repeat) ? repeat : 0,
    order: validOrder ? order : null,
  };
}
