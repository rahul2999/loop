import { read, write, records, logRecords } from "../database/index.ts";
import { prefs } from "../settings.ts";
import { localDate } from "../library/discovery.ts";
import { trackKey, validExtras } from "../library/preferences.ts";
import type {
  Track,
  Bookmark,
  Daily,
  Extras,
  Pin,
  Mode,
  Annotation,
} from "../types/index.ts";
import type { Catalog } from "../library/catalog.ts";

export const daily = new Map<string, Daily>(),
  places = new Map<string, Bookmark>(),
  covers = new Map<string, string>(),
  presets = new Map<string, number[]>(),
  modes = new Map<string, Mode>();
export const pins: Pin[] = [];
export const diagnostics: { at: number; event: string }[] = [];
export function log(event: string) {
  if (!prefs.diagnostics) return;
  diagnostics.unshift({
    at: Date.now(),
    event: (document.hidden ? "Background · " : "") + event,
  });
  diagnostics.length = Math.min(80, diagnostics.length);
}
const dayKey = (v: Daily) => v.day + "/" + v.id;
const entry = (key: string, b: Bookmark): [string, unknown] => [
  "place/" + key,
  [key, b],
];
export function record(
  event: string,
  t: Track,
  position: number,
  elapsed: number,
  context?: string,
) {
  const entries: [string, unknown][] = [];
  if (event !== "progress") log(event);
  if (prefs.remember) {
    const b = {
      id: t.id,
      position: event === "Finished" ? 0 : Math.max(0, position || 0),
    };
    for (const key of context ? [trackKey(t), context] : [trackKey(t)]) {
      places.set(key, b);
      entries.push(entry(key, b));
    }
  }
  if (
    prefs.history &&
    (elapsed > 0 || event === "Started" || event === "Skipped")
  ) {
    const last = Date.now(),
      day = localDate(),
      id = t.id;
    const stats = daily.get(day + "/" + id) ?? {
      day,
      id,
      seconds: 0,
      plays: 0,
      skips: 0,
      last,
    };
    stats.last = last;
    stats.plays += Number(event === "Started");
    stats.skips += Number(event === "Skipped");
    stats.seconds += elapsed;
    daily.set(dayKey(stats), stats);
    entries.push(["day/" + dayKey(stats), stats]);
  }
  if (entries.length)
    logRecords(entries).catch(() => log("Could not save activity"));
}
export function clearHistory() {
  daily.clear();
  return logRecords([], ["day/"]);
}
export function clearPlaces() {
  places.clear();
  return logRecords([], ["place/"]);
}
export function options(edits: Map<string, Annotation>) {
  return {
    pins,
    covers: [...covers],
    edits: [...edits],
    presets: [...presets],
    modes: [...modes],
  };
}
export const saveOptions = (c: Catalog) =>
  write([["state", "extras", options(c.edits)]]);
export const extras = (c: Catalog): Extras => ({
  ...options(c.edits),
  stats: prefs.history ? [...daily.values()] : [],
  places: prefs.remember ? [...places] : [],
});
export async function hydrate(c: Catalog, incoming?: Extras) {
  const local = incoming ? undefined : await read("state", "extras");
  const x = incoming
    ? validExtras(incoming)
    : {
        ...(local || options(c.edits)),
        stats: await records<Daily>("day/"),
        places: await records<[string, Bookmark]>("place/"),
      };
  const rows: [string, unknown][] = [];
  for (const e of x.stats) {
    const k = dayKey(e);
    if (!daily.has(k) || daily.get(k)!.last < e.last) {
      daily.set(k, e);
      if (incoming) rows.push(["day/" + k, e]);
    }
  }
  for (const [key, b] of x.places)
    if (incoming || !places.has(key)) {
      places.set(key, b);
      if (incoming) rows.push(entry(key, b));
    }
  for (const pin of x.pins)
    if (!pins.some((p) => p.group === pin.group && p.section === pin.section))
      pins.push(pin);
  for (const [k, v] of x.covers) covers.set(k, v);
  for (const [k, v] of x.modes) modes.set(k, v);
  for (const [k, v] of x.presets) presets.set(k, v);
  for (const [k, v] of x.edits) {
    c.edits.set(k, v);
    const t = c.find(k);
    if (t) c.put({ ...t }, c.sources.get(k));
  }
  if (incoming) {
    await saveOptions(c);
    if (rows.length) await logRecords(rows);
  }
}
export async function renamePlace(from: string, to?: string) {
  const b = places.get(from);
  if (!b) return;
  places.delete(from);
  if (to) places.set(to, b);
  await logRecords(to ? [entry(to, b)] : [], [], ["place/" + from]);
}
export async function relinkActivity(from: string, to: string) {
  const rows: [string, unknown][] = [],
    remove: string[] = [];
  for (const [key, e] of daily)
    if (e.id === from) {
      const v = { ...e, id: to };
      daily.delete(key);
      remove.push("day/" + key);
      const k = dayKey(v),
        old = daily.get(k);
      if (old) {
        v.seconds += old.seconds;
        v.skips += old.skips;
        v.plays += old.plays;
        v.last = Math.max(old.last, v.last);
      }
      daily.set(k, v);
      rows.push(["day/" + k, v]);
    }
  for (const [key, b] of places)
    if (b.id === from) {
      places.delete(key);
      remove.push("place/" + key);
      const k =
        key === JSON.stringify(["Track", from])
          ? JSON.stringify(["Track", to])
          : key;
      const next = { ...b, id: to };
      places.set(k, next);
      rows.push(entry(k, next));
    }
  if (rows.length) await logRecords(rows, [], remove);
}
