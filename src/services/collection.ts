import { read, write, removeTracks } from "../database/index.ts";
import {
  catalog,
  engine,
  favourites,
  library,
  notice,
  q,
  render,
  save,
  update,
} from "../stores/playback.ts";
import {
  saveOptions,
  relinkActivity,
  pins,
  covers,
  modes,
  renamePlace,
} from "./journal.ts";
import { collectionKey } from "../library/preferences.ts";
import { detached } from "../library/artwork.ts";
import { metadata } from "../library/metadata.ts";
import { playable } from "../library/formats.ts";
import type { Track, Annotation } from "../types/index.ts";

export const fileFor = async (t: Track) =>
  catalog.sources.get(t.id) || (await read("audio", t.id));
export function persistExtras() {
  render();
  return saveOptions(catalog).catch(() =>
    notice("Could not save changes. Check available space.", "error"),
  );
}
export const mb = (bytes: number) =>
  bytes < 1048576
    ? (bytes / 1024).toFixed(0) + " KB"
    : bytes >= 1073741824
      ? (bytes / 1073741824).toFixed(2) + " GB"
      : (bytes / 1048576).toFixed(1) + " MB";
export async function coverImage(file: File) {
  const image = await detached(file);
  if (!image) throw Error("Choose a JPEG, PNG, GIF or WebP under 16 MB.");
  const bitmap = await createImageBitmap(image);
  try {
    const canvas = document.createElement("canvas"),
      scale = Math.min(1, 720 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.87);
  } finally {
    bitmap.close();
  }
}
export async function editTrack(t: Track, edit: Annotation) {
  const old = catalog.edits.get(t.id);
  if (catalog.find(t.id) !== t) throw Error("Track unavailable");
  catalog.edits.set(t.id, { ...old, ...edit });
  try {
    await saveOptions(catalog);
  } catch (e) {
    if (old) catalog.edits.set(t.id, old);
    else catalog.edits.delete(t.id);
    throw e;
  }
  catalog.put({ ...t }, catalog.sources.get(t.id));
  update("art");
  engine.updateMetadata();
  render();
  update("playback");
}
export async function duration(t: Track, file?: File) {
  if (t.duration && Number.isFinite(t.duration) && t.duration > 0)
    return t.duration;
  const f = file || (await fileFor(t));
  if (!f) return 0;
  const audio = new Audio(),
    url = URL.createObjectURL(await playable(f));
  try {
    const n = await new Promise<number>((resolve) => {
      const done = (v: number) => {
        clearTimeout(timer);
        resolve(v);
      };
      const timer = setTimeout(() => done(0), 5000);
      audio.onloadedmetadata = () =>
        done(Number.isFinite(audio.duration) ? audio.duration : 0);
      audio.onerror = () => done(0);
      audio.preload = "metadata";
      audio.src = url;
    });
    if (n > 0) t.duration = n;
    return n;
  } finally {
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
  }
}
export async function playableOffline(t: Track) {
  if (catalog.sources.has(t.id)) return false;
  try {
    const f = await read("audio", t.id);
    if (!f?.size || f.size !== t.size) return false;
    return (await duration({ ...t, duration: undefined }, f)) > 0;
  } catch {
    return false;
  }
}
export async function inspect(t: Track) {
  const file = await fileFor(t);
  if (!file) throw Error("Reconnect this file");
  const raw = await metadata(file);
  const seconds = await duration(t, file);
  let dimensions = "";
  const image = t.coverSource?.picture || t.picture;
  if (image) {
    try {
      const bitmap = await createImageBitmap(image);
      dimensions = bitmap.width + " × " + bitmap.height;
      bitmap.close();
    } catch {}
  }
  return { file, seconds, raw, dimensions };
}
async function identical(a: File, b: File, cancelled: () => boolean) {
  if (!a.size || a.size !== b.size) return false;
  for (let i = 0; i < a.size; i += 262144) {
    if (cancelled()) return false;
    const [x, y] = await Promise.all(
      [a, b].map(
        async (f) => new Uint8Array(await f.slice(i, i + 262144).arrayBuffer()),
      ),
    );
    if (x.length !== y.length || x.some((v, i) => v !== y[i])) return false;
  }
  return true;
}
export async function audit(
  progress: (n: number) => void,
  cancelled: () => boolean,
) {
  const files = new Map<number, [Track, File][]>(),
    duplicates: Track[][] = [],
    missing = new Set([
      ...catalog.missing,
      ...[...favourites, ...Object.values(library.lists).flat()].filter(
        (id) => !catalog.find(id),
      ),
    ]);
  const groups = new Map<string, Track[]>();
  const items = catalog.items.slice();
  for (let i = 0; i < items.length; i++) {
    if (cancelled()) break;
    const t = items[i];
    progress(i + 1);
    try {
      const file = await fileFor(t);
      if (!file?.size || file.size !== t.size) {
        missing.add(t.id);
        continue;
      }
      if (catalog.sources.has(t.id)) await file.slice(0, 1).arrayBuffer();
      const bucket = files.get(file.size) || [];
      let match = false;
      for (const [first, other] of bucket)
        if (await identical(file, other, cancelled)) {
          let group = groups.get(first.id);
          if (!group) {
            group = [first];
            groups.set(first.id, group);
            duplicates.push(group);
          }
          group.push(t);
          match = true;
          break;
        }
      if (!match) {
        bucket.push([t, file]);
        files.set(file.size, bucket);
      }
    } catch {
      missing.add(t.id);
    }
  }
  return { duplicates, missing: [...missing] };
}
export function renameExtras(name: string, next?: string) {
  const cover = covers.get(name);
  covers.delete(name);
  if (next && cover) covers.set(next, cover);
  for (const pin of pins.slice())
    if (pin.section === "Playlists" && pin.group === name) {
      if (next) pin.group = next;
      else pins.splice(pins.indexOf(pin), 1);
    }
  for (const mode of modes.values())
    if (mode.playlist === name) mode.playlist = next || "";
  const old = collectionKey("Playlists", name);
  const nextKey = next ? collectionKey("Playlists", next) : undefined;
  engine.renameContext(old, nextKey);
  void renamePlace(old, nextKey).catch(() =>
    notice("Could not update the playlist bookmark.", "error"),
  );
  void persistExtras();
}
function refresh() {
  save();
  render();
  update("history");
  update("art");
  update("playback");
}
export async function removeSongs(tracks: Track[]) {
  const rows = await Promise.all(
    tracks.map(async (t) => ({
      t: { ...t, art: null },
      file: await fileFor(t),
      linked: catalog.sources.has(t.id),
    })),
  );
  const ids = new Set(tracks.map((t) => t.id));
  await removeTracks(rows.filter((r) => !r.linked).map((r) => r.t.id));
  engine.removeImports(ids);
  catalog.removeCopies(ids);
  refresh();
  return async () => {
    for (const { t, file, linked } of rows) {
      if (!file || catalog.find(t.id)) continue;
      if (!linked)
        await write([
          ["audio", t.id, file],
          ["tracks", t.id, t],
        ]);
      catalog.put(t, linked ? file : undefined);
    }
    refresh();
  };
}
export async function reconnect(from: string, t: Track) {
  if (from === t.id) return;
  const replace = (ids: string[]) => [
    ...new Set(ids.map((id) => (id === from ? t.id : id))),
  ];
  for (const [k, ids] of Object.entries(library.lists))
    library.lists[k] = replace(ids);
  if (favourites.delete(from)) {
    const old = catalog.find(from);
    if (old) old.liked = false;
    favourites.add(t.id);
    t.liked = true;
  }
  library.historyIds = replace(library.historyIds);
  const edit = catalog.edits.get(from);
  if (edit && !catalog.edits.has(t.id)) {
    catalog.edits.set(t.id, edit);
    catalog.put({ ...t }, catalog.sources.get(t.id));
  }
  for (const e of q.items)
    if (e.track.id === from && e !== q.items[q.index]) e.track = t;
  if (q.once) q.once.ids = q.once.ids.map((id) => (id === from ? t.id : id));
  catalog.missing.delete(from);
  await relinkActivity(from, t.id);
  engine.save();
  await persistExtras();
  refresh();
}
