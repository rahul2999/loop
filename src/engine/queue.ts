import type { Entry, Track, Find, Snapshot } from "../types/index.ts";
// Queue entries are distinct even if the same song appears twice.
export class Queue {
  items: Entry[] = [];
  index = -1;
  original: Entry[] | null = null;
  repeat = 0;
  context?: string;
  once?: Snapshot;
  recent?: () => string[];
  smart?: () => boolean;
  get track() {
    return this.items[this.index]?.track;
  }
  get shuffled() {
    return this.original !== null;
  }
  start(tracks: Track[], index = 0, random = false, context?: string) {
    if (!tracks[index]) return;
    this.once = undefined;
    this.context = context;
    this.items = tracks.map((track) => ({ track }));
    this.index = index;
    this.original = null;
    if (random) {
      this.original = this.items.slice();
      this.mix(0);
    }
  }
  mix(start: number) {
    for (let j = this.items.length - 1; j > start; j--) {
      const i = start + Math.floor(Math.random() * (j - start + 1));
      [this.items[j], this.items[i]] = [this.items[i], this.items[j]];
    }
    if (this.smart?.()) {
      const recently = new Set(
        this.recent?.().slice(
          0,
          Math.min(20, Math.floor((this.items.length - start) / 3)),
        ),
      );
      const rest = this.items.slice(start);
      let i = start;
      for (const recent of [false, true])
        for (const item of rest)
          if (recently.has(item.track.id) === recent) this.items[i++] = item;
      for (let k = Math.max(start, 1); k < this.items.length; k++) {
        const artist = this.items[k - 1].track.artist;
        if (
          !artist ||
          artist === "Unknown artist" ||
          this.items[k].track.artist !== artist
        )
          continue;
        for (let j = k + 1; j < Math.min(k + 64, this.items.length); j++) {
          if (this.items[j].track.artist !== artist) {
            [this.items[k], this.items[j]] = [this.items[j], this.items[k]];
            break;
          }
        }
      }
    }
  }
  append(tracks: Track[]) {
    for (const track of tracks) {
      const entry = { track };
      this.items.push(entry);
      this.original?.push(entry);
    }
  }
  move(from: number, to: number) {
    if (
      from <= this.index ||
      to <= this.index ||
      from >= this.items.length ||
      to >= this.items.length
    )
      return;
    const [item] = this.items.splice(from, 1);
    this.items.splice(to, 0, item);
  }
  toggleShuffle() {
    if (this.original) {
      const upcoming = new Set(this.items.slice(this.index + 1));
      this.items.length = this.index + 1;
      for (const item of this.original)
        if (upcoming.has(item)) this.items.push(item);
      this.original = null;
    } else {
      this.original = this.items.slice();
      this.mix(this.index + 1);
    }
  }
  edit(
    action: "next" | "end" | "clear" | "remove" | "up" | "down",
    i = -1,
    track?: Track,
  ) {
    const start = this.index + 1;
    if (action === "next" || action === "end") {
      if (!track) return;
      this.items.splice(action === "next" ? start : this.items.length, 0, {
        track,
      });
    } else if (action === "clear") this.items.splice(start);
    else if (i >= start && i < this.items.length) {
      if (action === "remove") this.items.splice(i, 1);
      else {
        const target = i + (action === "up" ? -1 : 1);
        if (target < start || target >= this.items.length) return;
        [this.items[i], this.items[target]] = [
          this.items[target],
          this.items[i],
        ];
      }
    } else return;
    if (this.original) {
      const kept = new Set(this.items);
      this.original = this.original.filter((e) => kept.has(e));
      if (action === "end") this.original.push(this.items.at(-1)!);
      if (action === "next")
        this.original.splice(
          this.original.indexOf(this.items[this.index]) + 1,
          0,
          this.items[start],
        );
    }
  }
  advance(delta: number, position: number, ended = false) {
    if (ended && this.repeat === 2) return "restart";
    if (delta < 0 && (position > 3 || this.index === 0)) return "restart";
    const target = this.index + delta;
    if (target >= this.items.length && this.repeat !== 1) return "stop";
    this.index = target % this.items.length;
    return "load";
  }
  snapshot(position: number): Snapshot {
    const indices =
      this.original && new Map(this.items.map((entry, i) => [entry, i]));
    return {
      context: this.context,
      once: this.once,
      ids: this.items.map((item) => item.track.id),
      index: this.index,
      position,
      repeat: this.repeat,
      order: this.original?.map((item) => indices!.get(item)!),
    };
  }
  recover(data: Snapshot, find: Find) {
    if (this.restore(data, find)) return data.position;
    if (data.once && this.restore(data.once, find)) return data.once.position;
    const next = data.ids.findIndex((id, i) => i > data.index && find(id));
    const index = next >= 0 ? next : data.ids.findIndex((id) => find(id));
    if (index >= 0 && this.restore({ ...data, index }, find)) return 0;
  }
  restore(data: Snapshot | undefined | null, find: Find) {
    if (!data?.ids?.[data.index] || !find(data.ids[data.index])) return false;
    const entries = data.ids.map((id) => ({ track: find(id) }));
    this.items = entries.filter((e): e is Entry => !!e.track);
    this.index = this.items.findIndex((e) => e === entries[data.index]);
    this.context = data.context;
    this.once = data.once;
    this.repeat = data.repeat || 0;
    this.original =
      data.order
        ?.map((i) => entries[i])
        .filter((e): e is Entry => !!e?.track) ?? null;
    return true;
  }
}
