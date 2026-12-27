import { log, record } from "../services/journal.ts";
import { create } from "zustand";
import { Catalog } from "../library/catalog.ts";
import { createPlayer } from "../engine/controller.ts";
import { write } from "../database/index.ts";
import type { LibraryState, Track, Backup } from "../types/index.ts";
import { prefs } from "../settings.ts";
import { player } from "./navigation.ts";
import { $ } from "../services/dom.ts";
import { notice } from "../services/notices.ts";
import { covers } from "../services/covers.ts";

export const catalog = new Catalog();
export const library: LibraryState = {
  historyIds: [],
  lists: {},
  favourites: [],
};
export const favourites = new Set<string>();
export { notice };
export const useLoop = create(() => ({
  library: 0,
  history: 0,
  art: 0,
  playback: 0,
  system: 0,
}));
export const useClock = create(() => ({ position: 0, duration: 0 }));
type Channel = keyof ReturnType<typeof useLoop.getState>;
const pending = new Set<Channel>();
export function update(key: Channel) {
  if (document.hidden) {
    pending.add(key);
    return;
  }
  useLoop.setState((s) => ({ [key]: s[key] + 1 }));
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  for (const key of pending) update(key);
  pending.clear();
});
export const render = () => update("library");
export function save() {
  const state = { ...library, favourites: [...favourites] };
  write([["state", 0, state]]).catch(() =>
    notice("Could not save changes. Check available storage.", "error"),
  );
}
export const snapshot = (): Backup => ({
  version: 1,
  settings: { ...prefs },
  historyIds: prefs.history ? library.historyIds : [],
  playlists: Object.entries(library.lists).map(([name, tracks]) => ({
    name,
    tracks,
  })),
  favourites: [...favourites],
});
export function like(t: Track) {
  t.liked = !t.liked;
  if (t.liked) favourites.add(t.id);
  else favourites.delete(t.id);
  save();
  render();
  update("playback");
}
export function createList(name: string) {
  if (!name || name in library.lists || name === "Favourites") return;
  library.lists[name] = [];
  save();
  render();
  return name;
}
// Commit the exact thumb position before React clears its preview. Some
// decoders still report the previous playhead until the seek completes.
export function seekTo(seconds: number) {
  const audio = engine.audio;
  const duration = audio.duration;
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0)
    return;
  const target = Math.max(0, Math.min(duration, seconds));
  audio.currentTime = target;
  paintClock(target, duration);
}
export function time() {
  if (document.hidden || engine.audio.seeking) return;
  const { duration, currentTime } = engine.audio;
  paintClock(currentTime, Number.isFinite(duration) ? duration : 0);
}
function paintClock(position: number, length: number) {
  const prev = useClock.getState();
  if (position === prev.position && length === prev.duration) return;
  useClock.setState({ position, duration: length });
  const progress = length ? Math.floor((1000 * position) / length) / 10 : 0;
  $("#mini").style.setProperty("--played", progress + "%");
}
export const engine = createPlayer({
  audio: document.querySelector("audio")!,
  sources: catalog.sources,
  onActivity: record,
  onDiagnostic: log,
  find: catalog.find,
  onTime: time,
  onChange() {
    update("playback");
    time();
  },
  onError(message) {
    player.close();
    notice(message, "error");
  },
  onPlay(t) {
    if (!prefs.history || library.historyIds[0] === t.id) return;
    library.historyIds = [
      t.id,
      ...library.historyIds.filter((id) => id !== t.id),
    ].slice(0, 500);
    save();
    update("history");
  },
});
engine.queue.recent = () => (prefs.history ? library.historyIds : []);
engine.queue.smart = () => prefs.smartShuffle;
engine.onSystemChange = () => {
  const status = engine.mediaStatus;
  log(
    [
      status.audioState,
      status.lastCommand || "Session change",
      engine.audio.paused ? "paused" : "playing",
    ]
      .filter(Boolean)
      .join(" · "),
  );
  update("system");
};
export const artwork = covers(catalog, () => {
  update("art");
  engine.updateMetadata();
});
export const q = engine.queue;
export function queueChanged() {
  engine.save();
  update("playback");
}
