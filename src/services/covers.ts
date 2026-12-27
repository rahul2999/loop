import { artworkVersion, detached } from "../library/artwork.ts";
import { metadata } from "../library/metadata.ts";
import { read, saveArtwork } from "../database/index.ts";
import type { Catalog } from "../library/catalog.ts";
import type { Track } from "../types/index.ts";

export function covers(catalog: Catalog, updated: () => void) {
  const running = new WeakMap<Track, Promise<void>>(),
    retried = new WeakSet<Track>();
  async function repair(track: Track) {
    if (catalog.edits?.get(track.id)?.image) return;
    const original = track.picture;
    const file =
      catalog.sources.get(track.id) || (await read("audio", track.id));
    if (!file) return;
    const fresh = await metadata(file);
    if (!fresh.artworkVersion) return;
    const picture = fresh.picture || (original && (await detached(original)));
    if (catalog.find(track.id) !== track || track.picture !== original) return;
    if (picture) {
      catalog.forgetPicture(track);
      catalog.setPicture(track, picture);
      updated();
    }
    track.artworkVersion = artworkVersion;
    if (!catalog.sources.has(track.id))
      await saveArtwork(track, picture, artworkVersion);
  }
  function schedule(track: Track) {
    const current = running.get(track);
    if (current) return current;
    const job = repair(track)
      .catch(() => {})
      .finally(() => running.delete(track));
    running.set(track, job);
    return job;
  }
  function recover(track: Track) {
    if (retried.has(track)) return;
    retried.add(track);
    return schedule(track);
  }
  async function upgrade() {
    const older = catalog.items.filter(
      (t) => t.artworkVersion !== artworkVersion,
    );
    for (let i = 0; i < older.length; i++) {
      if (document.hidden)
        await new Promise<void>((resolve) => {
          function visible() {
            if (!document.hidden) {
              document.removeEventListener("visibilitychange", visible);
              resolve();
            }
          }
          document.addEventListener("visibilitychange", visible);
        });
      if (i % 6 === 0) await new Promise((resolve) => setTimeout(resolve, 30));
      const track = older[i];
      if (
        track.artworkVersion !== artworkVersion &&
        catalog.find(track.id) === track
      )
        await schedule(track);
    }
  }
  return { recover, upgrade };
}
