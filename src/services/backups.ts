import type {
  Track,
  Services,
  Lists,
  Backup,
  Snapshot,
} from "../types/index.ts";
import { read, write } from "../database/index.ts";
import {
  signature,
  archive,
  unpack,
  playbackSnapshot,
} from "../library/backup.ts";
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
  getExtras,
  restoreExtras,
  busy,
  notice,
  engine,
}: Pick<Services, "busy" | "notice" | "engine" | "snapshot"> & {
  items: () => Track[];
  getExtras: () => NonNullable<Backup["extras"]>;
  restoreExtras: (value: NonNullable<Backup["extras"]>) => Promise<void>;
  resolve: (t: Track) => File | Promise<File | undefined>;
  add: (t: Track, f: File, replace: boolean) => Promise<boolean>;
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
  const verification = $("#verify-file");
  $("#verify").onclick = () => verification.click();
  verification.onchange = async () => {
    const file = verification.files?.[0];
    verification.value = "";
    if (!file) return;
    const output = $("#backup-status");
    busy(true);
    try {
      const entries: [string, string][] = [];
      const data = await unpack(file, async (t, _, n, total) => {
        entries.push([t.id, signature(t)]);
        output.textContent = "Checking " + n + " of " + total + "…";
      });
      if (!data.delta)
        await write([["state", "baseline", { name: file.name, entries }]]);
      output.textContent =
        "Verified " +
        entries.length +
        " songs. " +
        (data.checksum
          ? ""
          : "Legacy file, checked structure and sizes only. ") +
        (data.delta
          ? "Requires " + data.delta + "."
          : "Use Back up changes to save updates since this file.");
    } catch {
      output.textContent =
        "Could not verify this backup. Check for missing or damaged data.";
    } finally {
      busy(false);
    }
  };
  $("#full").onclick = () => pack(false);
  $("#incremental").onclick = () => pack(true);
  async function pack(incremental: boolean) {
    const baseline = incremental
      ? await read("state", "baseline").catch(() => undefined)
      : undefined;
    if (incremental && !baseline) {
      $("#backup-status").textContent =
        "Verify a saved full backup first to establish the starting point.";
      return;
    }
    const prior = new Map(baseline?.entries);
    const tracks: Track[] = [];
    const requires: Backup["requires"] = [];
    for (const t of items()) {
      if (incremental && prior.get(t.id) === signature(t))
        requires.push([t.id, t.size, t.modified ?? null]);
      else tracks.push(t);
    }
    if (
      !confirm(
        (incremental
          ? "Include changes since " + baseline?.name + " and "
          : "Include all ") +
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
        (incremental ? "Loop-changes-" : "Loop-library-") +
        new Date().toISOString().slice(0, 10) +
        ".json";
      if (window.showSaveFilePicker) {
        const handle = await window.showSaveFilePicker({ suggestedName: name });
        stream = await handle.createWritable();
      }
      const state = snapshot();
      const queue = engine.queue.snapshot(
        state.settings.remember ? engine.audio.currentTime : 0,
      );
      if (!state.settings.remember && queue.once)
        queue.once = { ...queue.once, position: 0 };
      const pieces = [];
      let n = 0;
      const source = (t: Track) => {
        output.textContent =
          "Packing song " + ++n + " of " + tracks.length + "…";
        return resolve(t);
      };
      for await (const chunk of archive(
        {
          ...state,
          queue,
          extras: getExtras(),
          checksum: "crc32",
          delta: baseline?.name,
          requires: incremental ? requires : undefined,
        },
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
  }
  $("#restore").onclick = () => $("#json").click();
  $("#json").onchange = async () => {
    const file = $("#json").files?.[0];
    $("#json").value = "";
    if (!file) return;
    busy(true);
    let added = 0,
      replace = false,
      reason = "";
    try {
      const full = (await file.slice(0, 48).text()).startsWith(
        '{"format":"Loop","version":2,',
      );
      if (
        full &&
        !confirm(
          "Import audio, merge playlists, favourites and activity, and restore preferences and edits? Verify the archive first to check it without importing.",
        )
      )
        return;
      if (!full && file.size > 16000000) throw Error();
      const data: Backup = full
        ? await unpack(
            file,
            async (t, f, n, count) => {
              notice("Restoring " + n + " of " + count, "progress");
              if (await add(t, f, replace)) added++;
            },
            (data) => {
              if (data.delta) {
                const existing = new Map(items().map((t) => [t.id, t]));
                const unavailable = data.requires?.some(([id, size, time]) => {
                  const t = existing.get(id);
                  return !t || size !== t.size || time !== (t.modified ?? null);
                });
                if (unavailable) {
                  reason =
                    "Restore " +
                    data.delta +
                    " first. Some required songs are missing or have changed.";
                  throw Error(reason);
                }
                if (
                  !confirm(
                    "Apply changes from " +
                      data.delta +
                      "? Matching Loop copies and playlists will be replaced. Other songs and lists stay. Originals stay in Files.",
                  )
                ) {
                  reason = "Restore cancelled.";
                  throw Error(reason);
                }
                replace = true;
              }
            },
          )
        : JSON.parse(await file.text());
      const names = replace
        ? new Set(data.playlists.map((p) => p.name))
        : undefined;
      const merged = mergeBackup(
        data,
        snapshot().playlists.reduce<Lists>((o, p) => {
          if (!names?.has(p.name)) o[p.name] = p.tracks;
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
      if (restore && data.extras) await restoreExtras(data.extras);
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
      if (reason) {
        notice(reason, "error");
        return;
      }
      notice(
        "Restore stopped. " +
          added +
          " songs imported. Check the Loop JSON file and available space.",
        "error",
      );
    } finally {
      busy(false);
    }
  };
}
