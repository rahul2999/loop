import { execFileSync } from "node:child_process";
import { mkdirSync, cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function build(sha, instant, out = "dist") {
  if (!/^[0-9a-f]{40}$/.test(sha))
    throw Error("Expected the source commit SHA");
  const iso = new Date(instant).toISOString();
  const timestamp = iso.slice(0, 19).replace("T", " ") + " UTC";
  const folder = "releases/" + sha;
  const cache = "loop-shell-" + sha;
  const read = (path) => readFileSync(path, "utf8");
  const write = (path, value) => writeFileSync(join(out, path), value);
  const version =
    '<a aria-label="View commit ' +
    sha.slice(0, 8) +
    ' on GitHub" href="https://github.com/rahul2999/loop/commit/' +
    sha +
    '" target="_blank" rel="noopener noreferrer">' +
    sha.slice(0, 8) +
    '</a><time datetime="' +
    iso +
    '">' +
    timestamp +
    "</time>";
  mkdirSync(join(out, folder), { recursive: true });
  cpSync("src", join(out, folder, "src"), { recursive: true });
  for (const asset of ["icon.png", "manifest.webmanifest"])
    cpSync(asset, join(out, asset));
  const html = read("index.html")
    .replace("Local development", version)
    .replaceAll('"src/', '"' + folder + "/src/");
  if (!html.includes(version)) throw Error("Missing version placeholder");
  write("index.html", html);
  for (const path of ["sw.js", "src/offline.js"]) {
    const code = read(path)
      .replaceAll("loop-shell-local", cache)
      .replaceAll("src/", folder + "/src/");
    if (!code.includes(cache)) throw Error("Missing cache name");
    write(path === "sw.js" ? path : folder + "/" + path, code);
  }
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
  build(sha, time);
}
