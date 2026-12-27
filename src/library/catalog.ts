import type { Track, TextField } from "../types/index.ts";
import { compare, byName, albumOrder } from "../settings.ts";

const normalise = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const searchText = new WeakMap<Track, string>();
export function matches(track: Track, query: string[]) {
  if (!searchText.has(track))
    searchText.set(
      track,
      normalise(
        [track.title, track.artist, track.album, track.genre].join(" "),
      ),
    );
  return query.every((word) => searchText.get(track)!.includes(word));
}
export function search(items: Track[], query: string) {
  const words = normalise(query.trim()).split(/\s+/);
  return query.trim() ? items.filter((t) => matches(t, words)) : items;
}
export function groupBy(items: Track[], key: TextField) {
  const result = new Map<string, Track[]>();
  for (const t of items) {
    const name = t[key];
    if (!result.has(name)) result.set(name, []);
    result.get(name)!.push(t);
  }
  return new Map([...result].sort(([a], [b]) => byName(a, b)));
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
function albumKey(t: Track) {
  if (
    !t.album ||
    t.album === "Unknown album" ||
    !t.artist ||
    t.artist === "Unknown artist"
  )
    return null;
  return JSON.stringify([t.artist, t.album]);
}
export class Catalog {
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
    Object.assign(track, { picture: null, disc: null, number: null }, record);
    this.setPicture(
      track,
      track.picture instanceof Blob ? track.picture : null,
    );
    if (file) this.sources.set(record.id, file);
    else this.sources.delete(record.id);
    return track;
  }
  removeCopies() {
    this.items = this.items.filter((track) => {
      if (this.sources.has(track.id)) return true;
      this.forgetPicture(track);
      this.covers.delete(track.coverKey!);
      this.index.delete(track.id);
      return false;
    });
  }
}
