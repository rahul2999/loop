import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../scripts/build.mjs";
test("every bundled module, stylesheet and app icon resolves offline", async (t) => {
  const out = mkdtempSync(join(tmpdir(), "loop-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  await build("1".repeat(40), "2026-12-01T10:10:10Z", out);
  const scope = "https://example.org/loop/";
  const handlers = {},
    assets = new Set(),
    cache = {
      keys: async () => [],

      addAll: async (paths) => {
        for (const req of paths) assets.add(req.url.split("?")[0]);
      },
      match: async (key) =>
        assets.has(new URL(key.url || key, scope).href) ? "cached" : null,
    };
  vm.runInNewContext(readFileSync(join(out, "sw.js"), "utf8"), {
    URL,
    Request,
    self: {
      registration: { scope },
      addEventListener: (type, fn) => (handlers[type] = fn),
    },
    caches: { open: async () => cache },
    fetch: async (url) => {
      if (url === scope + "release.json")
        return new Response(readFileSync(join(out, "release.json")));

      throw Error("network unavailable");
    },
  });
  let job;
  handlers.install({ waitUntil: (p) => (job = p) });
  await job;
  const paths = readdirSync(out, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !["sw.js", "release.json"].includes(f.name))
    .map((f) => join(f.parentPath, f.name).slice(out.length + 1));
  for (const path of ["?source=home", ...paths]) {
    handlers.fetch({
      request: {
        mode: path.startsWith("?") ? "navigate" : "cors",
        url: scope + path,
        method: "GET",
      },
      respondWith: (p) => (job = p),
    });
    assert.equal(await job, "cached", path);
  }
});

function updateWorker() {
  const scope = "https://example.org/loop/";
  const from = "1".repeat(40),
    version = "2".repeat(40);
  const manifest = {
    version,
    assets: [
      "index.html",
      "manifest.webmanifest",
      "icon.png?v=4",
      "releases/" + version + "/app.js",
      "releases/" + version + "/app.css",
    ].map((path) => ({
      path: "./" + path,
      integrity: "sha384-" + "a".repeat(64),
    })),
  };
  const handlers = {};
  let current = from,
    batches = 0;
  const cache = {
    match: async () =>
      new Response('<html data-loop-version="' + current + '">'),
    keys: async () => [],
    addAll: async () => {
      batches++;
      current = version;
    },
  };
  vm.runInNewContext(readFileSync("sw.js", "utf8"), {
    URL,
    Request,
    self: {
      registration: { scope },
      addEventListener: (type, fn) => (handlers[type] = fn),
    },
    caches: { open: async () => cache },
    fetch: async () => Response.json(manifest),
  });
  async function install(data = {}, url = scope) {
    let complete, result;
    handlers.message({
      data: { type: "loop-install", from, version, ...data },
      source: { url },
      ports: [
        {
          postMessage: (r) => {
            result = r;
          },
        },
      ],
      waitUntil: (p) => {
        complete = p;
      },
    });
    await complete;
    return result;
  }
  return { install, manifest, batches: () => batches };
}
test("competing update requests cannot replace a release twice or roll back a newer install", async () => {
  const { install, batches } = updateWorker();
  const first = install();
  assert.equal(await install(), "retry");
  assert.equal(await first, "installed");
  assert.equal(await install(), "installed");
  assert.equal(await install({ version: "3".repeat(40) }), "stale");
  assert.equal(batches(), 1);
});
test("offline installs reject a changed version, missing CSS and invalid file metadata before caching", async () => {
  const { install, batches, manifest } = updateWorker();
  assert.equal(await install({ version: "3".repeat(40) }), "retry");
  const css = manifest.assets.pop();
  assert.equal(await install(), "retry");
  manifest.assets.push({ ...css, integrity: "" });
  assert.equal(await install(), "retry");
  manifest.assets.pop();
  manifest.assets.push({ ...css, path: "./app.css" });
  assert.equal(await install(), "retry");
  assert.equal(batches(), 0);
});
