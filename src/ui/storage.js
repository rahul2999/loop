import { clearImports, read, write } from "../library/database.js";
import { metadata } from "../library/metadata.js";
const $ = (s) => document.querySelector(s);
export function storage({ engine, catalog, notice, render, paint, reset }) {
  const { sources } = catalog;
  function busy(value) {
    for (const id of [
      "add",
      "browse",
      "refresh",
      "remove",
      "restore",
      "full",
      "export",
      "keep",
      "rescan",
      "forget",
      "sidecar",
    ])
      $("#" + id).disabled = value;
  }
  async function stats() {
    const local = catalog.items.filter((t) => !sources.has(t.id));
    $("#remove").disabled = $("#add").disabled || !local.length;
    const summary =
      local.length + " imported · " + sources.size + " in folders";
    const usage = $("#usage");
    usage.textContent = summary;
    try {
      const { usage: bytes, quota } = await navigator.storage.estimate();
      if (Number.isFinite(bytes) && quota)
        usage.textContent =
          summary +
          " · Site storage uses about " +
          (bytes / 1048576).toFixed(1) +
          " MB of " +
          (quota / 1048576).toFixed(0) +
          " MB.";
    } catch {}
  }
  async function remove() {
    busy(true);
    try {
      await clearImports();
      engine.removeImports();
      catalog.removeCopies();
      reset();
      render();
      paint();
      notice("Imported copies removed. Your original files are unchanged.");
    } catch {
      notice("Could not remove all imported copies.");
    } finally {
      busy(false);
    }
  }
  async function refresh() {
    busy(true);
    let count = 0;
    for (const t of catalog.items) {
      try {
        const file = sources.get(t.id) || (await read("audio", t.id));
        const item = {
          ...(await metadata(file)),
          id: t.id,
          added: t.added,
          size: file.size,
        };
        if (!sources.has(t.id)) await write([["tracks", t.id, item]]);
        catalog.put(item, sources.get(t.id));
        count++;
      } catch {}
    }
    busy(false);
    render();
    paint();
    engine.configure();
    notice("Refreshed " + count + " of " + catalog.items.length + " tracks.");
  }
  return { busy, stats, remove, refresh };
}
