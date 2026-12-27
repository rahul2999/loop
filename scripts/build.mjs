import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build as vite } from "vite";
import { paths } from "../src/components/paths.ts";

export async function build(sha, instant, out = "dist") {
  if (!/^[0-9a-f]{40}$/.test(sha))
    throw Error("Expected the source commit SHA");
  const iso = new Date(instant).toISOString();
  const timestamp = iso.slice(0, 19).replace("T", " ") + " UTC";
  const folder = "releases/" + sha;
  const day = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
  const id = sha.slice(0, 8);
  const version = `
    <a class="rosette" aria-label="View commit ${id} on GitHub" href="https://github.com/rahul2999/loop/commit/${sha}" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths.Mark}"/></svg>
      <span><small>Installed version</small>${id}</span>
    </a>
    <time datetime="${iso}" title="${timestamp}">
      <span>${day}</span> ${timestamp.slice(11)}
    </time>`;
  await vite({
    base: "./",
    logLevel: "warn",
    define: { "import.meta.env.VITE_LOOP_VERSION": JSON.stringify(sha) },
    build: {
      outDir: out,
      emptyOutDir: true,
      assetsDir: folder,
      target: "safari16",
      assetsInlineLimit: 0,
    },
  });
  const file = join(out, "index.html");
  const html = readFileSync(file, "utf8")
    .replace("Local development", version)
    .replace('data-loop-version="local"', 'data-loop-version="' + sha + '"');
  if (
    !html.includes(version) ||
    !html.includes('data-loop-version="' + sha + '"')
  )
    throw Error("Missing version placeholder");
  writeFileSync(file, html);
  const files = readdirSync(join(out, folder)).map(
    (name) => "./" + folder + "/" + name,
  );
  const assets = [
    "./index.html",
    "./manifest.webmanifest",
    "./icon.png?v=4",
    ...files,
  ];
  const release = {
    version: sha,
    date: iso,
    assets: assets.map((path) => ({
      path,
      integrity:
        "sha384-" +
        createHash("sha384")
          .update(readFileSync(join(out, path.split("?")[0])))
          .digest("base64"),
    })),
  };
  writeFileSync(join(out, "release.json"), JSON.stringify(release));
  writeFileSync(join(out, "sw.js"), readFileSync("sw.js"));
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [sha, time] = execFileSync(
    "git",
    ["show", "-s", "--format=%H %cI", "HEAD"],
    { encoding: "utf8" },
  )
    .trim()
    .split(" ");
  await build(sha, time);
}
