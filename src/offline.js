async function checkOffline() {
  const label = document.getElementById("offline");
  const fallback = "Reconnect and reopen Loop to finish offline setup.";
  label.textContent = fallback;
  if (!navigator.serviceWorker || !window.caches) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) return;
    const update = document.getElementById("update");
    const notify = () => {
      if (registration.waiting)
        update.textContent =
          "Update ready. Close all Loop windows and reopen to switch versions.";
    };
    notify();
    registration.addEventListener(
      "updatefound",
      () => registration.installing?.addEventListener("statechange", notify),
      { once: true },
    );
    const cache = await caches.open("loop-shell-local");
    const required = [
      "index.html",
      "src/main.js",
      "src/ui/gestures.js",
      "src/ui/motion.js",
      "src/styles/motion.css",
      "src/player/media.js",
      "src/player/output.js",
      "src/library/artwork.js",
      "src/library/id3.js",
      "src/library/containers.js",
      "src/ui/covers.js",
      "src/library/catalog.js",
      "src/library/folders.js",
      "src/ui/imports.js",
      "src/styles/library.css",
      "src/ui/storage.js",
      "src/library/backup.js",
      "src/ui/backups.js",
      "src/styles/dock.css",
      "src/settings.js",
      "src/ui/settings.js",
      "src/styles/settings.css",
      "src/player/mixer.js",
      "src/library/formats.js",
      "src/ui/transport.js",
      "src/styles/player.css",
      "src/player/queue.js",
      "src/player/controller.js",
      "src/library/metadata.js",
      "src/library/database.js",
      "src/library/playlist.js",
      "src/styles/app.css",
      "src/ui/library.js",
      "src/ui/player.js",
      "src/ui/icons.js",
      "src/offline.js",
    ];
    const hits = await Promise.all(
      required.map((path) => cache.match("./" + path)),
    );
    label.textContent = hits.every(Boolean)
      ? "Loop is ready offline. Imported files stay on this device."
      : "Close all Loop windows and reopen to finish updating.";
  } catch {
    label.textContent = fallback;
  }
}
checkOffline();
window.addEventListener("pageshow", checkOffline);
navigator.serviceWorker?.addEventListener("controllerchange", checkOffline);
