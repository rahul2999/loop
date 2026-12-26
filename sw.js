const name = "loop-shell-4";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) =>
        c.addAll([
          "./",
          "./index.html",
          "./src/ui/player.js",
          "./src/ui/icons.js",
          "./src/library/metadata.js",
          "./src/library/database.js",
          "./src/library/playlist.js",
          "./src/styles/app.css",
          "./src/main.js",
          "./src/ui/library.js",
          "./manifest.webmanifest",
          "./icon.png?v=4",
          "./src/player/queue.js",
          "./src/player/controller.js",
          "./src/offline.js",
        ]),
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
