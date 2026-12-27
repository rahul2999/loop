import type { Services } from "../types/index.ts";
import { clearImports, read, write } from "../database/index.ts";
import { metadata } from "../library/metadata.ts";
import { $, button } from "./dom.ts";
import { finishProgress } from "./notices.ts";
export function storage({
  engine,
  catalog,
  notice,
  render,
  paint,
  reset,
}: Omit<Services, "busy" | "snapshot"> & {
  paint: () => void;
  reset: () => void;
}) {
  const { sources } = catalog;
  function busy(value: boolean) {
    if (!value) finishProgress();
    for (const id of [
      "add",
      "browse",
      "refresh",
      "remove",
      "restore",
      "full",
      "verify",
      "incremental",
      "export",
      "keep",
      "rescan",
      "forget",
      "sidecar",
    ])
      button(id).disabled = value;
  }
  async function stats() {
    const local = catalog.items.filter((t) => !sources.has(t.id));
    button("remove").disabled = button("add").disabled || !local.length;
    const summary =
      local.length + " imported · " + sources.size + " in folders";
    const usage = $("#usage");
    usage.textContent = summary;
    try {
      const { usage: bytes, quota } = await navigator.storage.estimate();
      if (bytes !== undefined && Number.isFinite(bytes) && quota)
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
      notice("Could not remove all imported copies.", "error");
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
        if (!file) continue;
        const item = {
          ...(await metadata(file)),
          id: t.id,
          added: t.added,
          size: file.size,
          liked: t.liked,
        };
        if (!sources.has(t.id)) await write([["tracks", t.id, item]]);
        catalog.put(item, sources.get(t.id));
        count++;
      } catch {}
    }
    busy(false);
    render();
    paint();
    engine.updateMetadata();
    notice("Refreshed " + count + " of " + catalog.items.length + " tracks.");
  }
  return { busy, stats, remove, refresh };
}
