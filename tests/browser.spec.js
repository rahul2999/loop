import { test, expect } from "@playwright/test";
import { checkGestures } from "./gesture-check.js";

test("mobile settings, local import, playback, gestures and offline readiness", async ({
  page,
  context,
}) => {
  page.on("pageerror", (error) => console.error(error));
  await page.goto("/");
  await page.evaluate("window.checkGestures=" + checkGestures.toString());
  await page.evaluate(exercise);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("[data-do=Songs] small")).toHaveText("3");
  await expect(page.locator("#mini")).toContainText("alpha");
  await expect(page.locator("audio")).toHaveJSProperty("paused", true);
  await page.locator("#mini [data-do=toggle]").click();
  await expect(page.locator("audio")).toHaveJSProperty("paused", false);
  await page.locator("#mini [data-do=open]").click();
  const slider = page.locator(".timeline input");
  await expect(slider).toBeEnabled();
  await slider.click({ position: { x: 128, y: 20 } });
  await expect
    .poll(() => page.locator("audio").evaluate((a) => a.currentTime))
    .toBeGreaterThan(1.25);
  await page.locator("[data-do=heart]").click();
  await expect(page.locator("[data-do=heart]")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.evaluate(() => {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
    window.dispatchEvent(new Event("pageshow"));
  });
  await expect
    .poll(() => page.evaluate(() => navigator.mediaSession.metadata?.title))
    .toBe("alpha");
  await expect(page.locator("audio")).toHaveJSProperty("paused", false);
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
  const click = async (selector) => {
    const el = $(selector);
    if (!el) throw Error("Missing " + selector);
    el.click();
    await Promise.resolve();
  };
  await wait(() => !$("#menu").disabled, "Startup");
  await click("#menu");
  await click('[data-section="0"]');
  const theme = $("[data-key=theme]");
  theme.value = "2";
  theme.dispatchEvent(new Event("change", { bubbles: true }));
  await Promise.resolve();
  if (!document.documentElement.classList.contains("dark"))
    throw Error("Theme");
  await click("#return");
  await click('[data-section="5"]');
  if (!$("#full").getClientRects().length) throw Error("Backup control hidden");
  const settings = $("#settings");
  $("#settings-body").scrollTop = 500;
  const rect = $("#done").getBoundingClientRect();
  if (
    rect.top < 0 ||
    rect.height < 44 ||
    document.elementFromPoint(rect.x + 20, rect.y + 20) !== $("#done")
  )
    throw Error("Done hit area");
  await click("#done");
  if (settings.open) throw Error("Section Done");
  await click("#menu");
  await click("#done");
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
  await click('#folder-choice [value="copy"]');
  await wait(
    () =>
      $("#notice").textContent.includes("saved offline") &&
      !$("#add").disabled &&
      $("[data-do=Songs] small").textContent === "2",
    "Folder import",
  );
  const db = await new Promise((resolve) => {
    const req = indexedDB.open("loop");
    req.onsuccess = () => resolve(req.result);
  });
  const read = (name, id) =>
    new Promise((resolve) => {
      const req = db.transaction(name).objectStore(name).get(id);
      req.onsuccess = () => resolve(req.result);
    });
  const write = (entries) =>
    new Promise((resolve) => {
      const tx = db.transaction(["tracks", "audio"], "readwrite");
      for (const [name, id, value] of entries)
        tx.objectStore(name).put(value, id);
      tx.oncomplete = resolve;
    });
  const copy = await read("audio", "folder:Music/alpha.wav");
  if (copy?.size !== b.byteLength) throw Error("Saved folder audio");
  await click("[data-do=addMusic]");
  await click("#player .done");
  if ($("#player").open) throw Error("Add music Done");
  await click("[data-do=Albums]");
  if (!$(".albums .album")) throw Error("Album layout");
  await click("[data-do=back]");
  await click("[data-do=Songs]");
  if (!$("[data-do=song0]").textContent.includes("alpha"))
    throw Error("Song order");
  await click("[data-do=direction]");
  if (!$("[data-do=song0]").textContent.includes("silence"))
    throw Error("Reverse order");
  if (document.documentElement.scrollWidth > innerWidth)
    throw Error("Overflow");
  await click("[data-do=song0]");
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
  await click("#menu");
  await click('[data-section="3"]');
  if (!$("#system-actions").textContent.includes("Next"))
    throw Error("Media commands not registered");
  await click("[data-key=remote]");
  if (navigator.mediaSession.metadata !== null) throw Error("Stale metadata");
  await click("[data-key=remote]");
  await wait(
    () => navigator.mediaSession.metadata?.title === "silence",
    "Re-enable media controls",
  );
  await click("#done");
  await click("[data-do=open]");
  await wait(
    () => $(".timeline input") && !$(".timeline input").disabled,
    "Timeline",
  );
  await click("#player [data-do=close]");
  await wait(() => !$("#player").open, "Collapse");
  await click("[data-do=Search]");
  if (!$("input[type=search]") || $("audio").paused)
    throw Error("Tab transition");
  await wait(
    () => $("#offline").textContent.includes("ready offline"),
    "Offline setup",
  );
  await click("[data-do=Library]");
  await window.checkGestures(wait);
  $("audio").pause();
  await wait(
    () => navigator.mediaSession.playbackState === "paused",
    "Media pause",
  );
  // Open two fresh app documents on the same database. The first repairs a
  // legacy missing cover. The second must render the persisted cover again.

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
    await wait(() => doc.querySelector(".song"), "Reopen Songs");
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
}

test("large pre-migration library, search, settings and playlists survive a reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#menu")).toBeEnabled();
  await page.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const req = indexedDB.open("loop");
      req.onsuccess = () => resolve(req.result);
    });
    const tx = db.transaction(["state", "tracks"], "readwrite");
    for (let i = 0; i < 1500; i++) {
      const id = String(i);
      tx.objectStore("tracks").put(
        {
          id,
          title: "Song " + id,
          artist: "Artist",
          album: "Album",
          genre: "Genre",
          added: i,
          size: 0,
          artworkVersion: 1,
        },
        id,
      );
    }
    tx.objectStore("state").put(
      { favourites: ["2"], lists: { Archive: ["2", "1"] }, historyIds: ["1"] },
      0,
    );
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
    localStorage.setItem(
      "loop.preferences.v1",
      JSON.stringify({ compact: true, theme: "Dark" }),
    );
  });
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("[data-do=Favourites] small")).toHaveText("1");
  const click = async (name) =>
    page.locator('[data-do="' + name + '"]').click();
  await click("Songs");
  await expect(page.locator(".song").first()).toBeVisible();
  expect(await page.locator(".song").count()).toBeLessThan(70);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(page.locator("[data-do=song1499]")).toBeVisible();
  await click("Search");
  await page.locator("input[type=search]").fill("Song 1432");
  await expect(page.locator(".song")).toHaveCount(1);
  await click("Playlists");
  await click("group1");
  await expect(page.locator("main h1")).toHaveText("Archive");
  await click("edit");
  await click("down0");
  await page.locator("#player .done").click();
  await expect(page.locator("[data-do=song0]")).toContainText("Song 1");
  await page.reload();
  await click("Playlists");
  await click("group1");
  await expect(page.locator("[data-do=song0]")).toContainText("Song 1");
  await expect(page.locator("[data-do=song1]")).toContainText("Song 2");
});
