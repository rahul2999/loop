import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync } from "node:fs";

// This test uses an isolated browser profile and a synthetic, silent WAV.
// The production build contains neither the harness nor the test files.
const chrome = process.env.CHROME_BIN || "/usr/bin/google-chrome";
test("mobile settings, local import, playback and offline readiness", {
  skip: !existsSync(chrome),
  timeout: 50000,
}, async (t) => {
  const profile = await mkdtemp(join(tmpdir(), "loop-smoke-"));
  let finish;
  const result = new Promise((resolve) => (finish = resolve));
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path === "/result" && req.method === "POST") {
      let message = "";
      for await (const chunk of req) message += chunk;
      res.end();
      finish(message);
      return;
    }
    try {
      const name = path === "/" ? "index.html" : path.slice(1);
      if (
        !/^(src\/[\w/.-]+|index.html|sw.js|manifest.webmanifest|icon.png|tests\/gesture-check\.js)$/.test(
          name,
        ) ||
        name.includes("..")
      )
        throw Error();
      const file = await readFile(name);
      res.setHeader(
        "Content-Type",
        name.endsWith(".js")
          ? "text/javascript"
          : name.endsWith(".css")
            ? "text/css"
            : name.endsWith(".png")
              ? "image/png"
              : "text/html",
      );
      res.end(
        path === "/"
          ? String(file).replace(
              "</body>",
              '<script type="module">(' +
                exercise.toString() +
                ")()</script></body>",
            )
          : file,
      );
    } catch {
      res.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const child = spawn(
    chrome,
    [
      "--headless",
      "--window-size=390,844",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--autoplay-policy=no-user-gesture-required",
      "--user-data-dir=" + profile,
      "http://127.0.0.1:" + server.address().port + "/",
    ],
    { stdio: "ignore" },
  );
  child.on("exit", (code) => finish("Chrome exited " + code));
  child.on("error", (e) => finish(e.message));
  const timeout = setTimeout(() => finish("No browser result"), 40000);
  t.after(async () => {
    clearTimeout(timeout);
    if (child.exitCode === null) {
      const closed = once(child, "exit");
      child.kill();
      await closed;
    }
    server.closeAllConnections();
    server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  });
  assert.equal(await result, "pass");
});

async function exercise() {
  const $ = (s) => document.querySelector(s);
  const wait = async (check, label) => {
    for (let i = 0; i < 200; i++) {
      if (check()) return;
      await new Promise((r) => setTimeout(r, 40));
    }
    throw Error(label + " failed. " + $("#notice").textContent);
  };
  const click = (s) => $(s).click();
  try {
    await wait(() => !$("#menu").disabled, "Startup");
    click("#menu");
    click('[data-section="0"]');
    const theme = $("[data-key=theme]");
    theme.value = "2";
    theme.dispatchEvent(new Event("change", { bubbles: true }));
    if (!document.documentElement.classList.contains("dark"))
      throw Error("Theme");
    click("#return");
    click('[data-section="5"]');
    if (!$("#full").getClientRects().length)
      throw Error("Backup control hidden");
    const settings = $("#settings");
    $("#settings-body").scrollTop = 500;
    const rect = $("#done").getBoundingClientRect();
    if (
      rect.top < 0 ||
      rect.height < 44 ||
      document.elementFromPoint(rect.x + 20, rect.y + 20) !== $("#done")
    )
      throw Error("Done hit area");
    click("#done");
    if (settings.open) throw Error("Section Done");
    click("#menu");
    click("#done");
    if (settings.open) throw Error("Settings Done");
    const b = new DataView(new ArrayBuffer(80044));
    b.setUint32(0, 0x52494646);
    b.setUint32(4, 80036, true);
    b.setUint32(8, 0x57415645);
    b.setUint32(12, 0x666d7420);
    b.setUint32(16, 16, true);
    b.setUint16(20, 1, true);
    b.setUint16(22, 1, true);
    b.setUint32(24, 8000, true);
    b.setUint32(28, 16000, true);
    b.setUint16(32, 2, true);
    b.setUint16(34, 16, true);
    b.setUint32(36, 0x64617461);
    b.setUint32(40, 80000, true);
    const input = new DataTransfer();
    input.items.add(new File([b], "silence.wav", { type: "audio/wav" }));
    $("#files").files = input.files;
    $("#files").dispatchEvent(new Event("change"));
    await wait(() => $("[data-do=Songs]"), "Import");
    const folder = new DataTransfer();
    const second = new File([b], "alpha.wav", { type: "audio/wav" });
    Object.defineProperty(second, "webkitRelativePath", {
      value: "Music/alpha.wav",
    });
    folder.items.add(second);
    $("#folder").files = folder.files;
    $("#folder").dispatchEvent(new Event("change"));
    await wait(() => $("#folder-choice").open, "Folder options");
    click('#folder-choice [value="copy"]');
    await wait(
      () =>
        $("#notice").textContent.includes("saved offline") &&
        !$("#add").disabled &&
        $("[data-do=Songs] small").textContent === "2",
      "Folder import",
    );
    const { read } = await import("/src/library/database.js");
    const copy = await read("audio", "folder:Music/alpha.wav");
    if (copy?.size !== b.byteLength) throw Error("Saved folder audio");
    click("[data-do=addMusic]");
    click("#player .done");
    if ($("#player").open) throw Error("Add music Done");
    click("[data-do=Albums]");
    if (!$(".albums .album")) throw Error("Album layout");
    click("[data-do=back]");
    click("[data-do=Songs]");
    if (!$("[data-do=song0]").textContent.includes("alpha"))
      throw Error("Song order");
    click("[data-do=direction]");
    if (!$("[data-do=song0]").textContent.includes("silence"))
      throw Error("Reverse order");
    if (document.documentElement.scrollWidth > innerWidth)
      throw Error("Overflow");
    click("[data-do=song0]");
    await wait(
      () => !$("audio").paused && $("audio").currentTime > 0,
      "Audio playback",
    );
    if (!navigator.mediaSession)
      throw Error("Chrome Media Session API unavailable");
    await wait(
      () =>
        navigator.mediaSession.metadata?.title === "silence" &&
        navigator.mediaSession.playbackState === "playing",
      "Now Playing metadata",
    );
    click("#menu");
    click('[data-section="3"]');
    if (!$("#system-actions").textContent.includes("Next"))
      throw Error("Media commands not registered");
    click("[data-key=remote]");
    if (navigator.mediaSession.metadata !== null) throw Error("Stale metadata");
    click("[data-key=remote]");
    await wait(
      () => navigator.mediaSession.metadata?.title === "silence",
      "Re-enable media controls",
    );
    click("#done");
    click("[data-do=open]");
    await wait(
      () => $(".timeline input") && !$(".timeline input").disabled,
      "Timeline",
    );
    click("#player [data-do=close]");
    await wait(() => !$("#player").open, "Collapse");
    click("[data-do=Search]");
    if (!$("input[type=search]") || $("audio").paused)
      throw Error("Tab transition");
    await wait(
      () => $("#offline").textContent.includes("ready offline"),
      "Offline setup",
    );
    click("[data-do=Library]");
    const { checkGestures } = await import("/tests/gesture-check.js");
    await checkGestures(wait);
    $("audio").pause();
    await wait(
      () => navigator.mediaSession.playbackState === "paused",
      "Media pause",
    );
    // Open two fresh app documents on the same database. The first repairs a
    // legacy missing cover. The second must render the persisted cover again.
    const { write } = await import("/src/library/database.js");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 4;
    const png = await new Promise((resolve) => canvas.toBlob(resolve));
    const header = new TextEncoder().encode("image/png");
    const size = 1 + header.length + 3 + png.size;
    const sync = (n) =>
      new Uint8Array([n >> 21, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
    const tagged = new File(
      [
        "ID3",
        new Uint8Array([4, 0, 0]),
        sync(size + 10),
        "APIC",
        sync(size),
        new Uint8Array([0, 0, 0]),
        header,
        new Uint8Array([0, 3, 0]),
        png,
      ],
      "art.mp3",
      { type: "audio/mpeg" },
    );
    const old = {
      id: "old",
      title: "Art",
      artist: "Test",
      album: "Demo",
      genre: "Other",
      added: 1,
      size: tagged.size,
    };
    await write([
      ["tracks", "old", old],
      ["audio", "old", tagged],
    ]);
    for (let pass = 0; pass < 2; pass++) {
      const frame = document.createElement("iframe");
      frame.height = "640";
      frame.src = "/index.html?reopen=" + pass;
      document.body.prepend(frame);
      await wait(
        () => frame.contentDocument?.querySelector("[data-do=Songs]"),
        "Reopening library",
      );
      const doc = frame.contentDocument;
      doc.querySelector("[data-do=Songs]").click();
      const row = Array.from(doc.querySelectorAll(".song")).find((el) =>
        el.textContent.includes("Art"),
      );
      await wait(
        () => row?.querySelector("img")?.naturalWidth === 4,
        "Restored cover " + pass,
      );
      const record = await read("tracks", "old");
      if (record.picture?.size !== png.size || record.art !== undefined)
        throw Error("Cover was not saved independently");
      frame.remove();
    }
    await fetch("/result", { method: "POST", body: "pass" });
  } catch (e) {
    await fetch("/result", { method: "POST", body: e.stack || String(e) });
  }
}
