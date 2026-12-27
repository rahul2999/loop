const name = "loop-shell-local";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) =>
        c.addAll(
          [
            "./index.html",
            "./src/ui/player.js",
            "./src/ui/transport.js",
            "./src/styles/player.css",
            "./src/ui/icons.js",
            "./src/library/metadata.js",
            "./src/library/database.js",
            "./src/library/playlist.js",
            "./src/styles/app.css",
            "./src/main.js",
            "./src/ui/gestures.js",
            "./src/ui/motion.js",
            "./src/styles/motion.css",
            "./src/player/media.js",
            "./src/player/output.js",
            "./src/library/artwork.js",
            "./src/library/id3.js",
            "./src/library/containers.js",
            "./src/ui/covers.js",
            "./src/library/catalog.js",
            "./src/library/folders.js",
            "./src/ui/imports.js",
            "./src/styles/library.css",
            "./src/ui/storage.js",
            "./src/library/backup.js",
            "./src/ui/backups.js",
            "./src/styles/dock.css",
            "./src/settings.js",
            "./src/ui/settings.js",
            "./src/styles/settings.css",
            "./src/player/mixer.js",
            "./src/library/formats.js",
            "./src/ui/library.js",
            "./manifest.webmanifest",
            "./icon.png?v=4",
            "./src/player/queue.js",
            "./src/player/controller.js",
            "./src/offline.js",
          ].map(
            (path) =>
              new Request(new URL(path, self.registration.scope), {
                cache: "reload",
              }),
          ),
        ),
      ),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("loop-shell-") && key !== name)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method !== "GET" ||
    !e.request.url.startsWith(self.registration.scope)
  )
    return;
  e.respondWith(
    caches
      .open(name)
      .then(
        async (c) =>
          (await c.match(
            e.request.mode === "navigate" ? "./index.html" : e.request,
            { ignoreSearch: true },
          )) || fetch(e.request),
      ),
  );
});
