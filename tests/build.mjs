import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { build } from "../scripts/build.mjs";

test("cached documents, modules and menu all identify the same commit", async (t) => {
  const out = mkdtempSync(join(tmpdir(), "loop-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const sha = "0123456789abcdef".repeat(2) + "01234567";
  await build(sha, "2026-12-01T10:10:10+01:00", out);
  const read = (file) => readFileSync(join(out, file), "utf8");
  const html = read("index.html"),
    worker = read("sw.js");
  assert.ok(html.includes("/commit/" + sha));
  assert.ok(html.includes("2026-12-01 09:10:10 UTC"));
  const js = html.match(/src="\.\/(releases\/[^"]+\.js)"/)[1];
  assert.ok(js.startsWith("releases/" + sha + "/"));
  assert.ok(read(js).includes(sha));
  const release = JSON.parse(read("release.json"));
  assert.equal(release.version, sha);
  assert.equal(release.date, "2026-12-01T09:10:10.000Z");
  assert.ok(html.includes('data-loop-version="' + sha + '"'));
  assert.ok(
    !worker.includes(sha),
    "the worker must stay independent of releases",
  );
  const paths = release.assets.map((a) => a.path);
  assert.ok(paths.includes("./" + js));
  assert.ok(paths.includes(html.match(/href="(\.\/releases\/[^"]+\.css)"/)[1]));
  for (const { path, integrity } of release.assets) {
    const file = join(out, path.split("?")[0]);
    assert.ok(existsSync(file));
    assert.equal(
      integrity,
      "sha384-" +
        createHash("sha384").update(readFileSync(file)).digest("base64"),
    );
  }
});
