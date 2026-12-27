import type { Daily, Track, Selected } from "../types/index.ts";
import { ordered } from "./catalog.ts";

export const smartNames = [
  "Most Played",
  "Never Played",
  "Forgotten Favourites",
  "Recently Added",
  "Time Capsule",
] as const;
export function localDate(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function totals(events: Iterable<Daily>) {
  const result = new Map<string, Daily>();
  for (const e of events) {
    const old = result.get(e.id);
    if (!old) result.set(e.id, { ...e });
    else {
      old.plays += e.plays;
      old.seconds += e.seconds;
      old.skips += e.skips;
      old.last = Math.max(old.last, e.last);
    }
  }
  return result;
}
export function smart(
  name: string,
  tracks: Track[],
  events: Iterable<Daily>,
  now = Date.now(),
) {
  if (name === "Recently Added") return ordered(tracks, name).slice(0, 50);
  const stats = totals(events),
    plays = (t: Track) => stats.get(t.id)?.plays || 0;
  const days = (t: Track) =>
    (now - (stats.get(t.id)?.last || t.added)) / 86400000;
  switch (name) {
    case "Most Played":
      return tracks
        .filter(plays)
        .sort((a, b) => plays(b) - plays(a))
        .slice(0, 100);
    case "Never Played":
      return ordered(tracks.filter((t) => !plays(t)));
    case "Forgotten Favourites":
      return tracks
        .filter((t) => t.liked && days(t) >= 30)
        .sort((a, b) => days(b) - days(a));
    case "Time Capsule":
      return tracks
        .filter((t) => plays(t) >= 3 && days(t) >= 90)
        .sort((a, b) => plays(b) - plays(a))
        .slice(0, 50);
    default:
      return [];
  }
}
// Bounded subset sum in five-second slots, retaining each song at most once.
export function fit(tracks: Track[], minutes: number) {
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 360) return [];
  const goal = Math.round(minutes * 12),
    limit = goal + Math.max(6, Math.round(goal * 0.25));
  const prev = new Int32Array(limit + 1).fill(-1),
    used = new Int32Array(limit + 1);
  prev[0] = 0;
  for (let i = 0; i < tracks.length && prev[goal] < 0; i++) {
    const length = tracks[i].duration;
    if (!length || !Number.isFinite(length) || length <= 0) continue;
    const n = Math.max(1, Math.round(length / 5));
    for (let k = limit; k >= n; k--)
      if (prev[k] < 0 && prev[k - n] >= 0) {
        prev[k] = k - n;
        used[k] = i;
      }
  }
  let best = 0;
  for (let k = 1; k <= limit; k++)
    if (prev[k] >= 0 && Math.abs(goal - k) < Math.abs(goal - best)) best = k;
  const result: Track[] = [];
  while (best) {
    result.push(tracks[used[best]]);
    best = prev[best];
  }
  return result.reverse();
}
export function pathOf(t: Track) {
  return t.id.startsWith("folder:") ? t.id.slice(7) : "";
}
export function folderChanges(files: Selected[], tracks: Track[]) {
  const roots = new Set(files.map((f) => f.id?.split("/")[0]).filter(Boolean));
  const prior = new Map(
    tracks.filter((t) => roots.has(t.id.split("/")[0])).map((t) => [t.id, t]),
  );
  const added: string[] = [],
    changed: string[] = [];
  for (const { file, id } of files) {
    if (!id) continue;
    const t = prior.get(id);
    prior.delete(id);
    if (!t) added.push(id);
    else if (t.size !== file.size || t.modified !== file.lastModified)
      changed.push(id);
  }
  return { added, changed, missing: [...prior.keys()] };
}
export function parseLyrics(raw: string) {
  const lines: { time: number; text: string }[] = [];
  const offset =
    Number(raw.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] || 0) / 1000;
  for (const line of raw.split(/\r?\n/)) {
    const pattern = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    const text = line.replace(pattern, "").trim();
    if (!text) continue;
    for (const m of line.matchAll(pattern)) {
      lines.push({
        time:
          60 * Number(m[1]) +
          Number(m[2]) +
          Number("0." + (m[3] || 0)) -
          offset,
        text,
      });
      if (lines.length >= 5000) return lines.sort((a, b) => a.time - b.time);
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}
export function gainScale(track?: Track) {
  const gain = track?.gain;
  if (gain === undefined || !Number.isFinite(gain)) return 1;
  const peak = track?.peak;
  return Math.min(
    peak && peak > 0 ? 1 / peak : 1,
    10 ** (Math.max(-30, Math.min(gain, 12)) / 20),
  );
}
export function readComment(t: Track, key: string, value: string) {
  if (!value || value.length > 256000) return;
  switch (key.trim().toUpperCase()) {
    case "REPLAYGAIN_TRACK_GAIN":
    case "REPLAYGAIN_TRACK_PEAK": {
      const n = parseFloat(value);
      if (Number.isFinite(n)) {
        if (key.toUpperCase().endsWith("PEAK")) {
          if (n > 0) t.peak = n;
        } else t.gain = n;
      }
      break;
    }
    case "ARTIST":
      t.artist = value;
      break;
    case "ALBUMARTIST":
    case "ALBUM ARTIST":
      t.albumArtist = value;
      break;
    case "ALBUM":
      t.album = value;
      break;
    case "TITLE":
      t.title = value;
      break;
    case "GENRE":
      t.genre = value;
      break;
    case "TRACKNUMBER":
      t.number = parseInt(value) || null;
      break;
    case "DISCNUMBER":
      t.disc = parseInt(value) || null;
      break;
    case "LYRICS":
    case "UNSYNCEDLYRICS":
    case "SYNCEDLYRICS":
      if (!t.lyrics || key.toUpperCase() === "SYNCEDLYRICS") t.lyrics = value;
      break;
  }
}
