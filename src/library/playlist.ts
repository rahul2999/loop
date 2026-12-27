import type { Backup, Lists } from "../types/index.ts";
export function mergeBackup(data: Backup, existing: Lists) {
  if (
    data?.version !== 1 ||
    !Array.isArray(data.playlists) ||
    !Array.isArray(data.favourites)
  )
    throw Error("Invalid backup");
  const result = { ...existing };
  function ids(values: unknown): string[] {
    if (
      !Array.isArray(values) ||
      values.some((x) => typeof x !== "string" || x.length > 4096)
    )
      throw Error("Invalid references");
    return [...new Set(values)];
  }
  for (const item of data.playlists) {
    const name = item.name;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name in Object.prototype ||
      name === "Favourites"
    )
      throw Error("Invalid playlist");
    result[name] = [...new Set([...(result[name] || []), ...ids(item.tracks)])];
  }
  return { lists: result, favourites: ids(data.favourites) };
}
export function folderId(file: File) {
  return "folder:" + file.webkitRelativePath;
}
export { isAudio } from "./formats.ts";
