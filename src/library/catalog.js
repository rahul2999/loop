import { compare, byName, albumOrder } from "../settings.js";

const normalise = (text) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const searchText = new WeakMap();
export function matches(track, query) {
  if (!searchText.has(track))
    searchText.set(
      track,
      normalise(
        [track.title, track.artist, track.album, track.genre].join(" "),
      ),
    );
  return query.every((word) => searchText.get(track).includes(word));
}
export function search(items, query) {
  const words = normalise(query.trim()).split(/\s+/);
  return query.trim() ? items.filter((t) => matches(t, words)) : items;
}
export function groupBy(items, key) {
  const result = new Map();
  for (const t of items) {
    const name = t[key];
    if (!result.has(name)) result.set(name, []);
    result.get(name).push(t);
  }
  return new Map([...result].sort(([a], [b]) => byName(a, b)));
}
export function ordered(items, section) {
  const sorter =
    section === "Recently Added"
      ? (a, b) => b.added - a.added
      : section === "Albums"
        ? albumOrder
        : compare;
  return items.slice().sort(sorter);
}

// Reuse track objects so a metadata refresh also updates the active queue.
export class Catalog {
  items = [];
  index = new Map();
  sources = new Map();
  find = (id) => this.index.get(id);
  put(record, file) {
    let track = this.find(record.id);
    if (!track) {
      track = { id: record.id };
      this.items.push(track);
      this.index.set(track.id, track);
    }
    if (track.art) URL.revokeObjectURL(track.art);
    searchText.delete(track);
    Object.assign(track, { picture: null, disc: null, number: null }, record);
    track.art = track.picture ? URL.createObjectURL(track.picture) : null;
    if (file) this.sources.set(record.id, file);
    else this.sources.delete(record.id);
    return track;
  }
  removeCopies() {
    this.items = this.items.filter((track) => {
      if (this.sources.has(track.id)) return true;
      if (track.art) URL.revokeObjectURL(track.art);
      this.index.delete(track.id);
      return false;
    });
  }
}
