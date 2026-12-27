import { hydrate, extras } from "./journal.ts";
import { storage } from "./storage.ts";
import { imports } from "./imports.ts";
import { backups } from "./backups.ts";
import { requestDB, read, write } from "../database/index.ts";
import { prefs } from "../settings.ts";
import { useUI, switchTab } from "../stores/navigation.ts";
import {
  save,
  library,
  engine,
  notice,
  catalog,
  render,
  favourites,
  snapshot,
  artwork,
  update,
} from "../stores/playback.ts";
import type { Track } from "../types/index.ts";

const { sources, find } = catalog;
const { busy, stats, remove, refresh } = storage({
  engine,
  catalog,
  notice,
  render,
  paint: () => update("playback"),
  reset() {
    switchTab(useUI.getState().route.tab);
  },
});
const importer = imports({
  engine,
  catalog,
  busy,
  notice,
  render,
  snapshot,
  liked: (id) => favourites.has(id),
});
export const files = {
  remove,
  refresh,
  stats() {
    importer.controls();
    stats();
  },
};
backups({
  engine,
  notice,
  busy,
  items: () => catalog.items,
  getExtras: () => extras(catalog),
  restoreExtras: (x) => hydrate(catalog, x),
  snapshot,
  resolve: (t) => sources.get(t.id) || read("audio", t.id),
  async add(t, file, replace) {
    if (!replace && find(t.id) && !sources.has(t.id)) return false;
    await write([
      ["tracks", t.id, t],
      ["audio", t.id, file],
    ]);
    catalog.put({ ...t, liked: favourites.has(t.id) });
    return true;
  },
  apply(merged, recent, queue, added) {
    if (!merged) {
      render();
      return;
    }
    library.lists = merged.lists;
    merged.favourites.forEach((id) => favourites.add(id));
    catalog.items.forEach((t) => (t.liked = favourites.has(t.id)));
    if (recent && prefs.history)
      library.historyIds = [
        ...new Set([...library.historyIds, ...recent]),
      ].slice(0, 500);
    if (queue && !engine.queue.track && engine.queue.restore(queue, find))
      engine.load(false, prefs.remember ? queue.position : 0);
    save();
    render();
    update("playback");
    const missing = new Set(
      [...favourites, ...Object.values(library.lists).flat()].filter(
        (id) => !find(id),
      ),
    );
    notice(
      added +
        " imported · Playlists merged · " +
        missing.size +
        " tracks unavailable.",
    );
  },
});
requestDB.onerror = () =>
  notice("Local storage unavailable. Try reopening Loop.", "error");
requestDB.onsuccess = async () => {
  try {
    await hydrate(catalog);
    const state = await read("state", 0);
    if (state) {
      library.lists = state.lists;
      library.historyIds = state.historyIds;
    }
    const request = requestDB.result
      .transaction("tracks")
      .objectStore("tracks")
      .getAll();
    const records = await new Promise<Track[]>((resolve, reject) => {
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    for (const id of state?.favourites ??
      records.filter((t) => t.liked).map((t) => t.id))
      favourites.add(id);
    for (const record of records)
      catalog.put({ ...record, liked: favourites.has(record.id) });
    render();
    useUI.setState({ ready: true });
    artwork.upgrade();
    await importer.reconnect();
    await engine.restore(find);
  } catch {
    notice("Could not load your saved music. Try reopening Loop.", "error");
  }
};
