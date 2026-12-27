import type { Track, TextField } from "./types/index.ts";
export const choices = {
  theme: ["System", "Light", "Dark"],
  artwork: ["Small", "Medium", "Large"],
  sort: ["Title", "Artist", "Album", "Genre", "Date added", "File size"],
  speed: [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
  interval: [5, 10, 15, 30],
  fade: [0, 2, 4, 6, 8, 12],
  eq: ["Flat", "Bass boost", "Vocal", "Treble boost", "Warm", "Custom"],
  balance: [-100, -75, -50, -25, 0, 25, 50, 75, 100],
  previous: ["Restart after 3s", "Always previous"],
};
export const defaults = {
  theme: "System",
  artwork: "Large",
  compact: false,
  tint: true,
  interactiveArt: true,
  importSummaries: true,
  remember: true,
  preload: true,
  fade: 0,
  speed: 1,
  interval: 5,
  previous: "Restart after 3s",
  eq: "Flat",
  balance: 0,
  level: false,
  gapless: false,
  smartShuffle: true,
  replayGain: false,
  diagnostics: false,
  bass: 0,
  mid: 0,
  treble: 0,
  swipe: true,
  remote: true,
  sort: "Title",
  reverse: false,
  history: true,
  duplicates: true,
};
export type Key = keyof typeof defaults;
export const options: Partial<Record<Key, (string | number)[]>> = choices;
export function validate(data: unknown) {
  const result = { ...defaults };
  for (const [key, value] of Object.entries(defaults)) {
    const v = (data as Record<string, unknown> | null)?.[key];
    if (["bass", "mid", "treble"].includes(key)) {
      if (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 12)
        Object.assign(result, { [key]: v });
      continue;
    }
    const list = options[key as Key];
    if (list ? list.some((x) => x === v) : typeof v === typeof value)
      Object.assign(result, { [key]: v });
  }
  return result;
}
const storageKey = "loop.preferences.v1";
function load() {
  try {
    return validate(JSON.parse(localStorage.getItem(storageKey) ?? "null"));
  } catch {
    return { ...defaults };
  }
}
export const prefs = load();
export function change(data: Partial<typeof defaults>) {
  Object.assign(prefs, validate({ ...prefs, ...data }));
  try {
    localStorage.setItem(storageKey, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}
export const byName = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
}).compare;
export function albumOrder(a: Track, b: Track) {
  return (
    (a.disc || 1) - (b.disc || 1) ||
    (a.number || Infinity) - (b.number || Infinity) ||
    byName(a.title, b.title)
  );
}
export function compare(a: Track, b: Track) {
  const field = prefs.sort.toLowerCase();
  let order;
  if (field === "date added") order = b.added - a.added;
  else if (field === "file size") order = (b.size || 0) - (a.size || 0);
  else order = byName(a[field as TextField], b[field as TextField]);
  order ||= field === "album" ? albumOrder(a, b) : byName(a.title, b.title);
  return prefs.reverse ? -order : order;
}
