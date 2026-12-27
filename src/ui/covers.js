import { artworkVersion, detached } from "../library/artwork.js";
import { metadata } from "../library/metadata.js";
import { read, saveArtwork } from "../library/database.js";
import { coverContent, icon } from "./icons.js";

// Refresh only the images, keeping scroll position, focus and audio intact.
export function connectCovers(catalog, engine) {
  const running = new WeakMap(),
    retried = new WeakMap();
  let frame;
  function redraw() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      for (const node of document.querySelectorAll(".cover[data-cover]")) {
        const t = catalog.covers.get(Number(node.dataset.cover));
        if (!t) continue;
        const src = t.coverSource?.art;
        const img = node.querySelector("img");
        if (src && node.dataset.failed === src) continue;
        if (src !== img?.getAttribute("src"))
          node.innerHTML = coverContent(
            t,
            node.classList.contains("hero") ? "hero" : "",
          );
      }
      engine.updateMetadata();
    });
  }
  async function repair(track, retry) {
    const original = track.picture;
    const file =
      catalog.sources.get(track.id) || (await read("audio", track.id));
    if (!file) return;
    const fresh = await metadata(file);
    if (!fresh.artworkVersion) return;
    let picture = fresh.picture;
    if (!picture && original) picture = await detached(original);
    if (catalog.find(track.id) !== track || track.picture !== original) return;
    if (picture) {
      catalog.forgetPicture(track);
      catalog.setPicture(track, picture);
      if (retry) retried.set(track, track.art);
      redraw();
    }
    track.artworkVersion = artworkVersion;
    if (!catalog.sources.has(track.id))
      await saveArtwork(track, picture, artworkVersion);
  }
  function schedule(track, retry = false) {
    if (!running.has(track)) {
      const job = repair(track, retry)
        .catch(() => {})
        .finally(() => running.delete(track));
      running.set(track, job);
    }
    return running.get(track);
  }
  function recover(image) {
    if (!image.matches?.(".cover img") || !image.isConnected) return;
    const track = catalog.covers.get(
      Number(image.parentElement.dataset.cover),
    )?.coverSource;
    if (!track || image.getAttribute("src") !== track.art) return;
    image.parentElement.dataset.failed = track.art;
    image.parentElement.innerHTML = icon("Record");
    if (retried.get(track) === track.art) return;
    retried.set(track, track.art);
    schedule(track, true);
  }
  document.addEventListener("error", (event) => recover(event.target), true);
  function resume() {
    for (const image of document.querySelectorAll(".cover img")) {
      if (image.complete && !image.naturalWidth) recover(image);
    }
  }
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) resume();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) resume();
  });
  return async function upgrade() {
    const older = catalog.items.filter(
      (t) => t.artworkVersion !== artworkVersion,
    );
    for (let i = 0; i < older.length; i++) {
      if (i % 6 === 0) await new Promise((resolve) => setTimeout(resolve, 30));
      const track = older[i];
      if (
        track.artworkVersion !== artworkVersion &&
        catalog.find(track.id) === track
      )
        await schedule(track);
    }
  };
}
