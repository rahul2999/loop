async function checkOffline() {
  const label = document.getElementById("offline");
  const fallback = "Reconnect and reopen Loop to finish offline setup.";
  label.textContent = fallback;
  if (!navigator.serviceWorker || !window.caches) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) return;
    const cache = await caches.open("loop-shell-4");
    const required = [
      "index.html",
      "src/main.js",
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
