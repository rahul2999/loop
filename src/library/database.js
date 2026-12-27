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
