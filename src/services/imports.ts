import type { Track, Selected, Services } from "../types/index.ts";
import {
  allowed,
  folderSelection,
  ingest,
  saveSidecar,
  scanDirectory,
} from "../library/folders.ts";
import { accept, isAudio } from "../library/formats.ts";
import { read, write } from "../database/index.ts";
import { folderChanges } from "../library/discovery.ts";
import { prefs } from "../settings.ts";
import { closeSettings } from "../stores/navigation.ts";
import { $, present } from "./dom.ts";
const canLink = typeof window.showDirectoryPicker === "function";
const persist = (t: Track, file: File) =>
  write([
    ["tracks", t.id, t],
    ["audio", t.id, file],
  ]);
export function imports({
  catalog,
  liked,
  busy,
  notice,
  render,
  engine,
  snapshot,
}: Services & { liked: (id: string) => boolean }) {
  const input = $("#files"),
    folder = $("#folder"),
    sheet = $("#folder-choice");
  let handle: FileSystemDirectoryHandle | null | undefined,
    stopped = false;
  input.accept = accept;
  $("#browse").hidden = !canLink && !("webkitdirectory" in folder);
  $("#add").onclick = () => input.click();
  $("#cancel-import").onclick = () => {
    stopped = true;
  };
  function preview(files: Selected[]) {
    const changes = folderChanges(files, catalog.items);
    const labels = [
      ["New", changes.added],
      ["Changed", changes.changed],
      ["Missing", changes.missing],
    ] as const;
    return labels
      .map(
        ([label, paths]) =>
          label +
          " · " +
          paths.length +
          (paths.length
            ? "\n" +
              paths
                .slice(0, 4)
                .map((id) => id.slice(7))
                .join("\n") +
              (paths.length > 4 ? "\n…" : "")
            : ""),
      )
      .join("\n");
  }
  function controls() {
    $("#connection").hidden = !handle;
    $("#folder-name").textContent = handle?.name || "";
    $("#keep").hidden = !catalog.sources.size;
  }
  async function load(
    files: Selected[],
    copy: boolean,
    failures = 0,
    rescan = true,
  ) {
    if (!files.length) {
      notice("No readable music found. Try Import files.", "error");
      return;
    }
    const changed =
      copy &&
      files.some(({ id, file }) => {
        if (!id || catalog.sources.has(id)) return false;
        const old = catalog.find(id);
        return (
          old && (old.size !== file.size || old.modified !== file.lastModified)
        );
      });
    if (
      changed &&
      !confirm(
        "Replace changed offline copies with files at the same folder paths? Your originals will stay in Files.",
      )
    )
      return;
    stopped = false;
    busy(true);
    $("#cancel-import").hidden = false;
    try {
      const changes =
        rescan && files[0]?.id?.startsWith("folder:")
          ? folderChanges(files, catalog.items)
          : undefined;
      const result = await ingest(files, {
        catalog,
        copy,
        liked,
        persist,
        duplicates: prefs.duplicates,
        cancelled: () => stopped,
        progress: (n, total) =>
          notice(
            (copy ? "Saving " : "Opening ") + n + " of " + total,
            "progress",
          ),
      });
      $("#cancel-import").hidden = true;
      if (changes && !result.stopped) {
        for (const { id } of files) if (id) catalog.missing.delete(id);
        if (!failures)
          for (const id of changes.missing) catalog.missing.add(id);
      }
      const status = [result.saved + (copy ? " saved offline" : " linked")];
      if (result.skipped) status.push(result.skipped + " already available");
      if (result.failed + failures)
        status.push(result.failed + failures + " failed");
      if (result.stopped) status.push(result.full ? "Storage full" : "Stopped");
      if (!copy && !handle) status.push("Session only");
      const failed = result.failed + failures > 0 || result.stopped;
      if (failed || prefs.importSummaries || (!copy && !handle))
        notice(status.join(" · "), failed ? "error" : "message");
      render();
      await engine.restore(catalog.find);
    } finally {
      $("#cancel-import").hidden = true;
      controls();
      busy(false);
    }
  }
  input.onchange = () => {
    const files = Array.from(input.files || [])
      .filter(isAudio)
      .map((file) => ({ file }));
    input.value = "";
    return load(files, true);
  };
  folder.onchange = () => {
    const files = folderSelection(folder.files!);
    folder.value = "";
    if (!files.length) return notice("No audio files found.", "error");
    const mb = files.reduce((sum, { file }) => sum + file.size, 0) / 1048576;
    $("#folder-count").textContent =
      files.length +
      " song" +
      (files.length === 1 ? "" : "s") +
      " · " +
      (mb >= 1024 ? (mb / 1024).toFixed(2) + " GB" : Math.ceil(mb) + " MB");
    $("#folder-preview").textContent = preview(files);
    sheet.returnValue = "";
    sheet.onclose = () => {
      const action = sheet.returnValue;
      sheet.onclose = null;
      if (action === "copy" || action === "session")
        load(files, action === "copy");
    };
    present(sheet);
  };
  async function open(
    dir: FileSystemDirectoryHandle,
    interactive: boolean,
    remember = false,
  ) {
    busy(true);
    try {
      if (!(await allowed(dir, interactive))) {
        notice("Reconnect “" + dir.name + "” in Settings → Storage & backup.");
        return;
      }
      notice("Reading " + dir.name + "…", "progress");
      const { files, failures } = await scanDirectory(dir);
      if (
        interactive &&
        !confirm(
          preview(files) + "\nOpen these files? Missing tracks will be kept.",
        )
      )
        return;
      let remembered = true;
      if (remember && files.length) {
        handle = dir;
        try {
          await write([["state", "directory", dir]]);
        } catch {
          remembered = false;
        }
      }
      await load(files, false, failures);
      if (!remembered)
        notice(
          "Folder open for this session. Choose Keep offline to save copies.",
        );
    } catch {
      notice(
        "Could not read this folder. Reconnect it or choose another folder.",
        "error",
      );
    } finally {
      controls();
      busy(false);
    }
  }
  $("#browse").onclick = async () => {
    if (!canLink) return folder.click();
    try {
      const dir = await window.showDirectoryPicker!({
        id: "loop-music",
        mode: "read",
      });
      await open(dir, true, true);
    } catch (e) {
      if (!(e instanceof Error) || e.name !== "AbortError")
        notice("Folder access unavailable. Try Import files.", "error");
    }
  };
  $("#rescan").onclick = () => {
    closeSettings();
    return handle && open(handle, true);
  };
  $("#forget").onclick = async () => {
    try {
      await write([["state", "directory", null]]);
      handle = null;
      controls();
      $("#feedback").textContent =
        "Connection forgotten. Linked songs stay until Loop closes.";
    } catch {
      $("#feedback").textContent = "Could not forget the folder.";
    }
  };
  $("#keep").onclick = () => {
    if (
      !confirm(
        "Store offline copies of " +
          catalog.sources.size +
          " linked tracks in Loop?",
      )
    )
      return;
    closeSettings();
    return load(
      [...catalog.sources].map(([id, file]) => ({ id, file })),
      true,
      0,
      false,
    );
  };
  $("#sidecar").onclick = async () => {
    if (
      !handle ||
      !confirm(
        "Save preferences, playlists, favourites and enabled history in " +
          handle.name +
          "/Loop/settings.json? This replaces any previous Loop settings there.",
      )
    )
      return;
    try {
      await saveSidecar(handle, snapshot());
      $("#feedback").textContent =
        "Saved Loop/settings.json. Use Restore JSON to load it.";
    } catch {
      $("#feedback").textContent =
        "Could not save settings. Check write access or use Export playlists & settings.";
    }
  };
  controls();
  return {
    controls,
    async reconnect() {
      if (!canLink) return;
      try {
        handle = await read("state", "directory");
      } catch {
        return;
      }
      controls();
      if (handle) await open(handle, false);
    },
  };
}
