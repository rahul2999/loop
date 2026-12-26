const name = "loop-shell-2";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) =>
        c.addAll([
          "./",
          "./index.html",
          "./src/ui/icons.js",
          "./src/library/metadata.js",
          "./src/library/database.js",
          "./src/library/playlist.js",
          "./src/styles/app.css",
          "./src/main.js",
          "./src/ui/library.js",
          "./manifest.webmanifest",
          "./icon.png",
        ]),
      ),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("loop-shell-") && k !== name)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (e) => {
  if (!e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    caches
      .open(name)
      .then(async (c) => (await c.match(e.request)) || fetch(e.request)),
  );
});
