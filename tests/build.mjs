import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import vm from "node:vm";
import { build } from "../scripts/build.mjs";

test("cached documents, modules and menu all identify the same commit", async (t) => {
  const out = mkdtempSync(join(tmpdir(), "loop-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const sha = "0123456789abcdef".repeat(2) + "01234567";
  build(sha, "2026-12-01T10:10:10+01:00", out);
  const read = (file) => readFileSync(join(out, file), "utf8");
  const html = read("index.html"),
    worker = read("sw.js");
  assert.ok(html.includes("/commit/" + sha));
  assert.ok(html.includes("2026-12-01 09:10:10 UTC"));
  assert.ok(html.includes("releases/" + sha + "/src/main.js"));
  assert.ok(
    read("releases/" + sha + "/src/offline.js").includes("loop-shell-" + sha),
  );
  const handlers = {},
    scope = "https://example.org/loop/";
  const cache = {
    addAll: (requests) => {
      for (const request of requests) {
        const path = request.url.slice(scope.length).split("?")[0];
        assert.ok(existsSync(join(out, path)), path);
        if (path.includes("src/"))
          assert.ok(path.startsWith("releases/" + sha + "/"));
      }
    },
  };
  vm.runInNewContext(worker, {
    URL,
    Request,
    self: {
      registration: { scope },
      addEventListener: (name, fn) => (handlers[name] = fn),
    },
    caches: {
      open: async (name) => {
        assert.equal(name, "loop-shell-" + sha);
        return cache;
      },
    },
  });
  let result;
  handlers.install({ waitUntil: (p) => (result = p) });
  await result;
});
