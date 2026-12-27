import type { Entry, Track, Find, Snapshot } from "../types/index.ts";
// Queue entries are distinct even if the same song appears twice.
export class Queue {
  items: Entry[] = [];
  index = -1;
  original: Entry[] | null = null;
  repeat = 0;
  get track() {
    return this.items[this.index]?.track;
  }
  get shuffled() {
    return this.original !== null;
  }
  start(tracks: Track[], index = 0, random = false) {
    if (!tracks[index]) return;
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
  }
  toggleShuffle() {
    if (this.original) {
      const upcoming = new Set(this.items.slice(this.index + 1));
      this.items.splice(
        this.index + 1,
        Infinity,
        ...this.original.filter((entry) => upcoming.has(entry)),
      );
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
    // Explicit edits take priority over restoring an older shuffle order.
    this.original = null;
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
      ids: this.items.map((item) => item.track.id),
      index: this.index,
      position,
      repeat: this.repeat,
      order: this.original?.map((item) => indices!.get(item)!),
    };
  }
  restore(data: Snapshot | undefined | null, find: Find) {
    if (!data?.ids?.[data.index] || !find(data.ids[data.index])) return false;
    const entries = data.ids.map((id) => ({ track: find(id) }));
    this.items = entries.filter((e): e is Entry => !!e.track);
    this.index = this.items.findIndex((e) => e === entries[data.index]);
    this.repeat = data.repeat || 0;
    this.original =
      data.order
        ?.map((i) => entries[i])
        .filter((e): e is Entry => !!e?.track) ?? null;
    return true;
  }
}
