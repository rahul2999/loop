import type { Backup, Track, Selected } from "../types/index.ts";
import type { Catalog } from "./catalog.ts";
import { isAudio } from "./formats.ts";
import { folderId } from "./playlist.ts";
import { metadata } from "./metadata.ts";

export async function scanDirectory(root: FileSystemDirectoryHandle) {
  const files = [],
    directories: [FileSystemDirectoryHandle, string][] = [[root, root.name]];
  let failures = 0;
  while (directories.length) {
    const [dir, prefix] = directories.pop()!;
    try {
      for await (const entry of dir.values()) {
        const path = prefix + "/" + entry.name;
        if (entry.kind === "directory")
          directories.push([entry as FileSystemDirectoryHandle, path]);
        else if (isAudio(entry)) {
          try {
            files.push({
              id: "folder:" + path,
              file: await (entry as FileSystemFileHandle).getFile(),
            });
          } catch {
            failures++;
          }
        }
      }
    } catch (error) {
      if (dir === root) throw error;
      failures++;
    }
  }
  return { files, failures };
}
export function folderSelection(files: FileList) {
  return Array.from(files)
    .filter(isAudio)
    .map((file) => ({ file, id: folderId(file) }));
}
export async function allowed(
  handle: FileSystemDirectoryHandle,
  interactive = false,
) {
  const opts = { mode: "read" };
  if ((await handle.queryPermission(opts)) === "granted") return true;
  return interactive && (await handle.requestPermission(opts)) === "granted";
}

// A link to Files and an offline copy share the same ID for playlists.
// Commit both database records before changing the live catalog.
export async function ingest(
  files: Selected[],
  {
    catalog,
    copy,
    duplicates,
    liked,
    persist,
    progress,
    cancelled,
  }: {
    catalog: Catalog;
    copy: boolean;
    duplicates: boolean;
    liked: (id: string) => boolean;
    persist: (t: Track, f: File) => Promise<void>;
    progress: (n: number, total: number) => void;
    cancelled: () => boolean;
  },
) {
  const counts: {
    saved: number;
    skipped: number;
    failed: number;
    stopped: boolean;
    full?: boolean;
  } = { saved: 0, skipped: 0, failed: 0, stopped: false };
  for (let i = 0; i < files.length; i++) {
    if (cancelled()) {
      counts.stopped = true;
      break;
    }
    const { file, id: path } = files[i];
    if (i % 12 === 0 || i === files.length - 1) progress(i + 1, files.length);
    try {
      let id =
        path || JSON.stringify([file.name, file.size, file.lastModified]);
      const old = catalog.find(id);
      const linked = catalog.sources.has(id);
      if (old && path && !linked && !copy) {
        counts.skipped++;
        continue;
      }
      if (
        old &&
        path &&
        (!copy || !linked) &&
        old.size === file.size &&
        old.modified === file.lastModified
      ) {
        if (linked) catalog.sources.set(id, file);
        counts.skipped++;
        continue;
      }
      if (old && !path) {
        if (duplicates) {
          counts.skipped++;
          continue;
        }
        id += ":" + crypto.randomUUID();
      }
      const record = { ...(await metadata(file)), id };
      if (old && path) record.added = old.added;
      if (copy) await persist(record, file);
      catalog.put({ ...record, liked: liked(id) }, copy ? null : file);
      counts.saved++;
    } catch (error) {
      counts.failed++;
      if (error instanceof Error && error.name === "QuotaExceededError") {
        counts.stopped = true;
        counts.full = true;
        break;
      }
    }
  }
  return counts;
}
export async function saveSidecar(
  handle: FileSystemDirectoryHandle,
  snapshot: Backup,
) {
  if ((await handle.requestPermission({ mode: "readwrite" })) !== "granted")
    throw Error("Permission denied");
  const dir = await handle.getDirectoryHandle("Loop", { create: true });
  const file = await dir.getFileHandle("settings.json", { create: true });
  const existing = await file.getFile();
  if (existing.size) {
    if (
      existing.size > 16000000 ||
      JSON.parse(await existing.text()).source !== "Loop settings"
    )
      throw Error("Unrelated file");
  }
  const stream = await file.createWritable();
  try {
    await stream.write(
      JSON.stringify({ ...snapshot, source: "Loop settings" }, null, 2),
    );
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}
