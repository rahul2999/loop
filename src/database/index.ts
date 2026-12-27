import type { Track, Snapshot, LibraryState } from "../types/index.ts";
let db: IDBDatabase;
const requestDB = indexedDB.open("loop", 1);
requestDB.onupgradeneeded = () => {
  for (const k of ["tracks", "audio", "state"])
    requestDB.result.createObjectStore(k);
};
interface Records {
  extras: Omit<import("../types/index.ts").Extras, "stats" | "places">;
  baseline: { name: string; entries: [string, string][] };
  audio: File;
  directory: FileSystemDirectoryHandle;
  cursor: { id: string; index: number; position: number };
  playback: Snapshot;
  tracks: Track;
  0: LibraryState;
}
type Key = Exclude<keyof Records, "audio" | "tracks">;
type Write =
  | { [K in Key]: ["state", K, Records[K] | null] }[Key]
  | ["tracks", string, Track]
  | ["audio", string, File];
export function read<K extends Key>(
  k: "state",
  id: K,
): Promise<Records[K] | undefined>;
export function read<K extends "audio" | "tracks">(
  k: K,
  id: string,
): Promise<Records[K] | undefined>;
export function read(k: string, id: string | number) {
  return new Promise((resolve, reject) => {
    const r = db.transaction(k).objectStore(k).get(id);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function write(entries: Write[]) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(
      [...new Set(entries.map((x) => x[0]))],
      "readwrite",
    );
    try {
      for (const [k, id, v] of entries) tx.objectStore(k).put(v, id);
    } catch (error) {
      tx.abort();
      reject(error);
      return;
    }
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
requestDB.addEventListener("success", () => {
  db = requestDB.result;
});
export { requestDB, write };
export function clearImports() {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["tracks", "audio"], "readwrite");
    for (const name of ["tracks", "audio"]) tx.objectStore(name).clear();
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

// Patch the latest record inside the same transaction. A background repair
// must never recreate a removed song or replace a more recent import.
export function saveArtwork(
  track: Track,
  picture: Blob | null | undefined,
  version: number,
) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("tracks", "readwrite");
    const store = tx.objectStore("tracks"),
      request = store.get(track.id);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    request.onsuccess = () => {
      const record = request.result;
      if (
        !record ||
        record.added !== track.added ||
        record.size !== track.size ||
        record.modified !== track.modified
      )
        return;
      record.artworkVersion = version;
      if (picture) record.picture = picture;
      store.put(record, track.id);
    };
  });
}

export function removeTracks(ids: string[]) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["tracks", "audio"], "readwrite");
    for (const id of ids)
      for (const k of ["tracks", "audio"]) tx.objectStore(k).delete(id);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
export function records<T>(prefix: string) {
  return new Promise<T[]>((resolve, reject) => {
    const r = db
      .transaction("state")
      .objectStore("state")
      .getAll(IDBKeyRange.bound(prefix, prefix + "\uffff"));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export function logRecords(
  entries: [string, unknown][],
  clear: string[] = [],
  remove: string[] = [],
) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("state", "readwrite"),
      store = tx.objectStore("state");
    for (const prefix of clear)
      store.delete(IDBKeyRange.bound(prefix, prefix + "\uffff"));
    for (const key of remove) store.delete(key);
    for (const [key, value] of entries) store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
