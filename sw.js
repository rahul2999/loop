const name = "loop-shell-1";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) =>
        c.addAll([
          "./",
          "./index.html",
          "./style.css",
          "./app.js",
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
