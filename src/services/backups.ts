import type {
  Track,
  Services,
  Lists,
  Backup,
  Snapshot,
} from "../types/index.ts";
import { archive, unpack, playbackSnapshot } from "../library/backup.ts";
import { mergeBackup } from "../library/playlist.ts";
import { change, validate } from "../settings.ts";

import { $ } from "./dom.ts";
function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 120000);
}
export function backups({
  snapshot,
  items,
  resolve,
  add,
  apply,
  busy,
  notice,
  engine,
}: Pick<Services, "busy" | "notice" | "engine" | "snapshot"> & {
  items: () => Track[];
  resolve: (t: Track) => File | Promise<File | undefined>;
  add: (t: Track, f: File) => Promise<boolean>;
  apply: (
    merged: ReturnType<typeof mergeBackup> | null,
    recent?: string[],
    queue?: Snapshot | null,
    added?: number,
  ) => void;
}) {
  $("#export").onclick = () =>
    download(
      new Blob([JSON.stringify(snapshot(), null, 2)], {
        type: "application/json",
      }),
      "Loop-playlists.json",
    );
  $("#full").onclick = async () => {
    const tracks = items().slice();
    if (
      !confirm(
        "Include all " +
          tracks.length +
          " songs and their audio in one JSON file? Allow about a third more space than your music. Keep this file private.",
      )
    )
      return;
    let stream;
    const output = $("#backup-status");
    busy(true);
    $("#save-backup").hidden = true;
    $("#save-backup").onclick = null;
    try {
      const name =
        "Loop-library-" + new Date().toISOString().slice(0, 10) + ".json";
      if (window.showSaveFilePicker) {
        const handle = await window.showSaveFilePicker({ suggestedName: name });
        stream = await handle.createWritable();
      }
      const queue = engine.queue.snapshot(engine.audio.currentTime);
      const pieces = [];
      let n = 0;
      const source = (t: Track) => {
        output.textContent =
          "Packing song " + ++n + " of " + tracks.length + "…";
        return resolve(t);
      };
      for await (const chunk of archive(
        { ...snapshot(), queue },
        tracks,
        source,
      )) {
        if (stream) await stream.write(chunk);
        else pieces.push(new Blob([chunk]));
      }
      if (stream) {
        await stream.close();
        output.textContent = "Backup saved.";
      } else {
        const blob = new Blob(pieces, { type: "application/json" });
        output.textContent =
          "Backup ready · " + (blob.size / 1048576).toFixed(1) + " MB";
        const button = $("#save-backup");
        button.hidden = false;
        button.onclick = () => {
          download(blob, name);
          button.hidden = true;
          button.onclick = null;
          output.textContent =
            "Download requested. Check Files before removing any originals.";
        };
      }
    } catch (e) {
      if (stream) await stream.abort().catch(() => {});
      output.textContent =
        e instanceof Error && e.name === "AbortError"
          ? "Backup cancelled."
          : "Backup failed. Reconnect folders and check available space.";
    } finally {
      busy(false);
    }
  };
  $("#restore").onclick = () => $("#json").click();
  $("#json").onchange = async () => {
    const file = $("#json").files?.[0];
    $("#json").value = "";
    if (!file) return;
    busy(true);
    let added = 0;
    try {
      const full = (await file.slice(0, 48).text()).startsWith(
        '{"format":"Loop","version":2,',
      );
      if (
        full &&
        !confirm(
          "Import audio, merge playlists, favourites and recent songs, and restore settings? Existing songs with matching IDs are kept.",
        )
      )
        return;
      if (!full && file.size > 16000000) throw Error();
      const data: Backup = full
        ? await unpack(file, async (t, f, n, count) => {
            notice("Restoring " + n + " of " + count);
            if (await add(t, f)) added++;
          })
        : JSON.parse(await file.text());
      const merged = mergeBackup(
        data,
        snapshot().playlists.reduce<Lists>((o, p) => {
          o[p.name] = p.tracks;
          return o;
        }, {}),
      );
      if (
        data.historyIds !== undefined &&
        (!Array.isArray(data.historyIds) ||
          data.historyIds.some((x) => typeof x !== "string" || x.length > 4096))
      )
        throw Error();
      const restore =
        full ||
        (data.settings &&
          confirm("Also restore settings and merge recent songs?"));
      if (restore) {
        change(validate(data.settings));
        engine.configure();
      }
      apply(
        merged,
        restore ? data.historyIds : [],
        full ? playbackSnapshot(data.queue) : null,
        added,
      );
    } catch {
      apply(null);
      notice(
        "Restore stopped. " +
          added +
          " songs imported. Check the Loop JSON file and available space.",
      );
    } finally {
      busy(false);
    }
  };
}
