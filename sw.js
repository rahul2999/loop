// This worker stays identical across app releases. Browsers can replace the
// worker when tabs close, so keep the chosen app version in persistent storage.
const scope = self.registration.scope;
const cacheName = "loop-app-v1:" + scope;
const index = new URL("./index.html", scope).href;
const manifest = new URL("./release.json", scope).href;

async function installed(cache) {
  const response = await cache.match(index, { ignoreVary: true });
  if (!response) return null;
  const version = (await response.text()).match(
    /data-loop-version="([a-f0-9]{40})"/,
  )?.[1];
  if (!version) throw Error("Unknown installed version");
  return version;
}

async function install(cache, approved) {
  const response = await fetch(manifest, {
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw Error("Release unavailable");
  const { version, assets } = await response.json();
  if (!/^[a-f0-9]{40}$/.test(version) || (approved && approved !== version))
    throw Error("Release changed");
  const folder = "./releases/" + version + "/";
  const required = new Set([
    "./index.html",
    "./manifest.webmanifest",
    "./icon.png?v=4",
  ]);
  const requests = assets.map(({ path, integrity }) => {
    const url = new URL(path, scope);
    if (
      !url.href.startsWith(scope) ||
      !(
        required.delete(path) ||
        url.href.startsWith(new URL(folder, scope).href)
      ) ||
      !/^sha384-[A-Za-z0-9+/]{64}$/.test(integrity)
    )
      throw Error("Invalid release file");
    return new Request(url, { cache: "reload", redirect: "error", integrity });
  });
  if (
    required.size ||
    !requests.some((r) => r.url.endsWith(".js")) ||
    !requests.some((r) => r.url.endsWith(".css"))
  )
    throw Error("Incomplete release");

  // One atomic batch. A bad response, interrupted download or quota failure
  // leaves the cached navigation document and all previous assets untouched.
  await cache.addAll(requests);
  const keep = new Set(requests.map((r) => r.url));
  const old = (await cache.keys()).filter((r) => !keep.has(r.url));
  await Promise.allSettled(old.map((r) => cache.delete(r)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      // Bootstrap new installs and the one-time transition from loop-shell-*.
      if (!(await installed(cache))) await install(cache);
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const key of await caches.keys()) {
        if (!/^loop-shell-[a-f0-9]{40}$/.test(key)) continue;
        const old = await caches.open(key);
        if (await old.match(index, { ignoreVary: true }))
          await caches.delete(key);
      }
    })(),
  );
});

let updating = false;
self.addEventListener("message", (event) => {
  const port = event.ports[0];
  const { type, from, version } = event.data || {};
  if (type !== "loop-install" || !event.source?.url?.startsWith(scope) || !port)
    return;
  if (updating || !/^[a-f0-9]{40}$/.test(version)) {
    port.postMessage("retry");
    return;
  }
  updating = true;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(cacheName);
        const current = await installed(cache);
        if (current === from && current !== version)
          await install(cache, version);
        port.postMessage(
          (await installed(cache)) === version ? "installed" : "stale",
        );
      } catch {
        port.postMessage("retry");
      } finally {
        updating = false;
      }
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    !request.url.startsWith(scope) ||
    request.url === manifest
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      return (
        (await cache.match(request.mode === "navigate" ? index : request, {
          ignoreSearch: true,
          ignoreVary: true,
        })) || fetch(request)
      );
    })(),
  );
});
