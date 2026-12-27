import type { Track, TextField, Annotation } from "../types/index.ts";
import { compare, byName, albumOrder } from "../settings.ts";

export const normalise = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const searchText = new WeakMap<Track, string>();
export function matches(track: Track, query: string[]) {
  if (!searchText.has(track))
    searchText.set(
      track,
      normalise(
        [
          track.title,
          track.artist,
          track.album,
          track.albumArtist,
          track.genre,
        ].join(" "),
      ),
    );
  return query.every((word) => searchText.get(track)!.includes(word));
}
export function search(items: Track[], query: string) {
  const words = normalise(query.trim()).split(/\s+/);
  return query.trim() ? items.filter((t) => matches(t, words)) : items;
}
export function groupBy(items: Track[], key: TextField, albums = false) {
  const result = new Map<string, Track[]>();
  for (const t of items) {
    const name = albums ? albumId(t) : t[key];
    if (!result.has(name)) result.set(name, []);
    result.get(name)!.push(t);
  }
  return new Map(
    [...result].sort(
      ([a, x], [b, y]) => byName(x[0][key], y[0][key]) || byName(a, b),
    ),
  );
}
export function ordered(items: Track[], section?: string) {
  const sorter: (a: Track, b: Track) => number =
    section === "Recently Added"
      ? (a, b) => b.added - a.added
      : section === "Albums"
        ? albumOrder
        : compare;
  return items.slice().sort(sorter);
}

// Reuse track objects so a metadata refresh also updates the active queue.
export const albumId = (t: Track) =>
  JSON.stringify([t.album, t.albumArtist || t.artist]);
export const groupName = (section: string, key: string) =>
  section === "Albums" && key ? (JSON.parse(key)[0] as string) : key;
function albumKey(t: Track) {
  if (
    !t.album ||
    t.album === "Unknown album" ||
    !t.artist ||
    t.artist === "Unknown artist"
  )
    return null;
  return albumId(t);
}
export class Catalog {
  missing = new Set<string>();
  edits = new Map<string, Annotation>();
  nextKey = 1;
  covers = new Map<number, Track>();
  albums = new Map<string | null, Set<Track>>();
  coverFor(track: Track): Track | undefined {
    const key = albumKey(track);
    return track.picture ? track : this.albums.get(key)?.values().next().value;
  }
  forgetPicture(track: Track) {
    if (track.art) URL.revokeObjectURL(track.art);
    const key = albumKey(track),
      set = this.albums.get(key);
    if (set) {
      set.delete(track);
      if (!set.size) this.albums.delete(key);
    }
  }
  setPicture(track: Track, picture: Blob | null) {
    track.picture = picture;
    track.art = picture ? URL.createObjectURL(picture) : null;
    const key = albumKey(track);
    if (key && picture) {
      if (!this.albums.has(key)) this.albums.set(key, new Set());
      this.albums.get(key)!.add(track);
    }
  }
  items: Track[] = [];
  index = new Map<string, Track>();
  sources = new Map<string, File>();
  find = (id: string) => this.index.get(id);
  put(record: Track, file?: File | null) {
    const annotation = this.edits.get(record.id);
    if (annotation) {
      const { image, ...values } = annotation;
      record = { ...record, ...values };
      if (image)
        record.picture = new Blob(
          [Uint8Array.from(atob(image.split(",")[1]), (c) => c.charCodeAt(0))],
          { type: "image/jpeg" },
        );
    }
    let track = this.find(record.id);
    if (!track) {
      track = { ...record, coverKey: this.nextKey++ };
      Object.defineProperty(track, "coverSource", {
        get: () => this.coverFor(track!),
      });
      this.covers.set(track.coverKey!, track);
      this.items.push(track);
      this.index.set(track.id, track);
    }
    this.forgetPicture(track);
    searchText.delete(track);
    Object.assign(
      track,
      {
        picture: null,
        disc: null,
        number: null,
        albumArtist: undefined,
        lyrics: undefined,
        gain: undefined,
        peak: undefined,
        codec: undefined,
        bitDepth: undefined,
        sampleRate: undefined,
        bitrate: undefined,
        duration: undefined,
      },
      record,
      { coverKey: track.coverKey },
    );
    this.setPicture(
      track,
      track.picture instanceof Blob ? track.picture : null,
    );
    if (file) this.sources.set(record.id, file);
    else this.sources.delete(record.id);
    return track;
  }
  removeCopies(ids?: Set<string>) {
    this.items = this.items.filter((track) => {
      if (ids ? !ids.has(track.id) : this.sources.has(track.id)) return true;
      this.sources.delete(track.id);
      this.forgetPicture(track);
      this.covers.delete(track.coverKey!);
      this.index.delete(track.id);
      this.missing.delete(track.id);
      return false;
    });
  }
}
