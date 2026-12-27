let db;
const requestDB = indexedDB.open("loop", 1);
requestDB.onupgradeneeded = () => {
  for (const k of ["tracks", "audio", "state"])
    requestDB.result.createObjectStore(k);
};
const read = (k, id) =>
  new Promise((resolve, reject) => {
    const r = db.transaction(k).objectStore(k).get(id);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
function write(entries) {
  return new Promise((resolve, reject) => {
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
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}
requestDB.addEventListener("success", () => {
  db = requestDB.result;
});
export { requestDB, read, write };
export function clearImports() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["tracks", "audio"], "readwrite");
    for (const name of ["tracks", "audio"]) tx.objectStore(name).clear();
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}

// Patch the latest record inside the same transaction. A background repair
// must never recreate a removed song or replace a more recent import.
export function saveArtwork(track, picture, version) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("tracks", "readwrite");
    const store = tx.objectStore("tracks"),
      request = store.get(track.id);
    tx.oncomplete = resolve;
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
