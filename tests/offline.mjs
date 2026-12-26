import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, existsSync } from "node:fs";
test("offline navigation and modules resolve from the installed cache", async () => {
  const handlers = {},
    assets = new Set(),
    cache = {
      addAll: async (paths) => {
        for (const request of paths) {
          const path = request.url.replace("https://example.org/loop/", "./");
          assert.ok(existsSync(path.split("?")[0]), path);
          assets.add(path);
        }
      },
      match: (key) =>
        assets.has(key.url?.replace("https://example.org/loop/", "./") ?? key)
          ? "cached"
          : null,
    };
  vm.runInNewContext(readFileSync("sw.js", "utf8"), {
    URL,
    Request,
    self: {
      registration: { scope: "https://example.org/loop/" },
      addEventListener: (type, fn) => (handlers[type] = fn),
    },
    caches: { open: async () => cache },
    fetch: () => {
      throw Error("network unavailable");
    },
  });
  let job;
  handlers.install({ waitUntil: (p) => (job = p) });
  await job;
  for (const [mode, path] of [
    ["navigate", "?source=home"],
    ["cors", "src/main.js"],
    ["cors", "src/player/controller.js"],
    ["cors", "src/player/queue.js"],
    ["cors", "src/ui/player.js"],
    ["cors", "src/ui/transport.js"],
    ["cors", "src/styles/player.css"],
    ["cors", "icon.png?v=4"],
    ["cors", "src/library/playlist.js"],
    ["cors", "src/offline.js"],
  ]) {
    handlers.fetch({
      request: { mode, url: "https://example.org/loop/" + path, method: "GET" },
      respondWith: (p) => (job = p),
    });
    assert.equal(await job, "cached");
  }
});
