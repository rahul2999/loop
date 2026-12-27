import type { Extras, Mode, Track, Annotation } from "../types/index.ts";
import { choices } from "../settings.ts";
export const modeNames = [
  "Focus",
  "Workout",
  "Night",
  "Travel",
  "Album",
] as const;
export function modeDefaults(name: string): Mode {
  return {
    playlist: "",
    shuffle: name === "Workout",
    offline: name === "Travel",
    timer: name === "Night" ? 30 : 0,
    theme: name === "Night" ? "Dark" : "System",
    fade: name === "Focus" ? 2 : 0,
    eq: name === "Workout" ? "Bass boost" : "Flat",
    speed: 1,
    preload: name !== "Travel",
    level: false,
    balance: 0,
  };
}
export function imageData(s: unknown): s is string {
  if (
    typeof s !== "string" ||
    s.length > 1500000 ||
    !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(s)
  )
    return false;
  try {
    atob(s.slice(23));
    return true;
  } catch {
    return false;
  }
}
const key = (s: unknown) =>
  typeof s === "string" && s.length > 0 && s.length <= 32768;
const positive = (n: number) => Number.isFinite(n) && n >= 0;
export function validExtras(x: Extras) {
  if (
    !x ||
    ![x.pins, x.covers, x.edits, x.places, x.stats, x.presets, x.modes].every(
      Array.isArray,
    )
  )
    throw Error("Invalid collection");
  const pairs = [x.covers, x.edits, x.places, x.presets, x.modes];
  if (
    pairs.some(
      (rows) =>
        !rows.every(
          (pair) => Array.isArray(pair) && pair.length === 2 && key(pair[0]),
        ),
    )
  )
    throw Error("Invalid key");
  for (const { section, group } of x.pins) {
    if (
      ![
        "Albums",
        "Playlists",
        "Artists",
        "Genres",
        "Folders",
        "Smart",
      ].includes(section) ||
      !key(group)
    )
      throw Error("Invalid pin");
    if (section === "Playlists" && group in Object.prototype)
      throw Error("Invalid playlist pin");
    if (section === "Albums") {
      const a = JSON.parse(group);
      if (!Array.isArray(a) || a.length !== 2 || !a.every(key))
        throw Error("Invalid album");
    }
  }
  for (const [, image] of x.covers)
    if (!imageData(image)) throw Error("Invalid cover");
  for (const [, edit] of x.edits) {
    if (!edit || typeof edit !== "object" || Array.isArray(edit))
      throw Error("Invalid edit");
    for (const [k, v] of Object.entries(edit))
      if (
        k === "image"
          ? !imageData(v)
          : ![
              "albumArtist",
              "artist",
              "album",
              "title",
              "genre",
              "lyrics",
            ].includes(k) ||
            typeof v !== "string" ||
            v.length > (k === "lyrics" ? 256000 : 4096)
      )
        throw Error("Invalid edit");
  }
  for (const [, b] of x.places)
    if (!key(b.id) || !positive(b.position)) throw Error("Invalid position");
  for (const e of x.stats)
    if (
      !key(e.id) ||
      typeof e.day !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(e.day) ||
      ![e.seconds, e.last, e.plays, e.skips].every(positive)
    )
      throw Error("Invalid statistics");
  for (const [, p] of x.presets)
    if (
      !Array.isArray(p) ||
      p.length !== 3 ||
      !p.every((n) => Number.isFinite(n) && Math.abs(n) <= 12)
    )
      throw Error("Invalid equaliser");
  for (const [name, m] of x.modes) {
    if (
      !(modeNames as readonly string[]).includes(name) ||
      !m ||
      typeof m.playlist !== "string" ||
      m.playlist in Object.prototype ||
      ![m.shuffle, m.offline, m.preload, m.level].every(
        (v) => typeof v === "boolean",
      ) ||
      !choices.eq.includes(m.eq) ||
      !choices.theme.includes(m.theme) ||
      !choices.speed.includes(m.speed) ||
      !choices.fade.includes(m.fade) ||
      !choices.balance.includes(m.balance) ||
      ![0, 15, 30, 45, 60].includes(m.timer)
    )
      throw Error("Invalid listening mode");
  }
  return x;
}
export const collectionKey = (section: string, group: string) =>
  JSON.stringify([section, group]);
export const trackKey = (t: Track) => collectionKey("Track", t.id);
export function validatedEdit(track: Track, data: FormData): Annotation {
  const edit: Annotation = {};
  for (const k of [
    "title",
    "artist",
    "album",
    "albumArtist",
    "genre",
  ] as const) {
    const v = String(data.get(k) || "").trim();
    edit[k] = v || (k === "albumArtist" ? "" : track[k]);
  }
  return edit;
}
