import { test, expect } from "@playwright/test";
import { checkGestures } from "./gesture-check.js";

test("Settings opens on its title and only highlights rows during keyboard navigation", async ({
  page,
}) => {
  await page.goto("/");
  const menu = page.locator("#menu");
  const title = page.locator("#settings-title");
  const appearance = page.getByRole("button", { name: "Appearance" });
  await menu.tap();
  await expect(title).toBeFocused();
  await expect(page.locator("#settings button:focus")).toHaveCount(0);
  await expect(page.locator("#settings").getByText("Done")).toHaveCount(0);
  await appearance.tap();
  await expect(title).toHaveText("Appearance");
  await page.locator("#return").tap();
  await expect(title).toHaveText("Settings");
  await expect(title).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(title).toBeFocused();
  await expect(title).toHaveCSS("outline-style", "none");
  await page.keyboard.press("Tab");
  await expect(appearance).toBeFocused();
  await expect(appearance).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(title).toHaveText("Appearance");
  await page.keyboard.press("Escape");
  await expect(title).toHaveText("Settings");
  await expect(title).toBeFocused();
});

test("mobile settings, local import, playback, gestures and offline readiness", async ({
  page,
  context,
}) => {
  page.on("pageerror", (error) => console.error(error));
  await page.goto("/");
  await page.evaluate("window.checkGestures=" + checkGestures.toString());
  await page.evaluate(prepareAudio);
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

function prepareAudio() {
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
  window.silentWav = b;
}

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
  $("#settings-body").scrollTop = 500;
  const rect = $("#return").getBoundingClientRect();
  if (
    rect.top < 0 ||
    rect.height < 44 ||
    !document.elementFromPoint(rect.x + 20, rect.y + 20)?.closest("#return")
  )
    throw Error("Settings back button hit area");
  await click("#return");
  await click('nav [data-do="Library"]');
  if (!$("#settings").hidden) throw Error("Return to Library");
  const b = window.silentWav;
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
  function checkTrackCommands() {
    const actions = $("#system-actions").textContent.split(" · ");
    for (const command of ["Previous", "Next", "Scrub"])
      if (!actions.includes(command)) throw Error("Missing " + command);
    if (actions.includes("Forward") || actions.includes("Rewind"))
      throw Error("Relative skip commands can displace track buttons");
  }
  checkTrackCommands();
  await click("[data-key=remote]");
  if (navigator.mediaSession.metadata !== null) throw Error("Stale metadata");
  await click("[data-key=remote]");
  await wait(
    () => navigator.mediaSession.metadata?.title === "silence",
    "Re-enable media controls",
  );
  checkTrackCommands();
  await click('nav [data-do="Library"]');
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

test("playlist dialogs validate names and return to the correct screen", async ({
  page,
}) => {
  await page.goto("/");
  const click = (name) => page.locator('[data-do="' + name + '"]').click();
  await click("Playlists");
  await click("new");
  const prompt = page.locator("#playlist-prompt");
  const input = prompt.getByRole("textbox", { name: "Playlist name" });
  const create = prompt.getByRole("button", { name: "Create" });
  await expect(input).toBeFocused();
  await expect(create).toBeDisabled();
  await input.fill(" Favourites ");
  await expect(create).toBeDisabled();
  await input.fill(" Late nights ");
  await create.click();
  await click("group1");
  await expect(page.locator("main h1")).toHaveText("Late nights");
  await click("edit");
  const rename = page.locator("[data-do=rename]");
  await expect(rename).toHaveCSS("padding-left", "16px");
  await expect(page.locator("[data-do=deletePlaylist]")).toHaveCSS(
    "padding-left",
    "16px",
  );
  await click("rename");
  await expect(input).toHaveValue("Late nights");
  await input.fill("Sunday");
  await input.press("Enter");
  await expect(page.locator("#player h1")).toHaveText("Sunday");
  await click("deletePlaylist");
  await prompt.getByText("Cancel").click();
  await expect(page.locator("#player h1")).toHaveText("Sunday");
  await click("deletePlaylist");
  await prompt.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator("main h1")).toHaveText("Playlists");
  await expect(page.locator(".playlists .row")).toHaveCount(1);
});

test("phone safe areas, short menus and the pinned Library title", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#menu")).toBeEnabled();
  await page.evaluate(prepareAudio);
  await page.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const req = indexedDB.open("loop");
      req.onsuccess = () => resolve(req.result);
    });
    const ids = Array.from({ length: 30 }, (_, i) => String(i + 1));
    const tx = db.transaction(["tracks", "state", "audio"], "readwrite");
    tx.objectStore("audio").put(
      new File([window.silentWav], "song.wav", { type: "audio/wav" }),
      ids[0],
    );
    for (const id of ids)
      tx.objectStore("tracks").put(
        {
          id,
          title: "Track " + id,
          artist: "Artist",
          album: "Album",
          genre: "Genre",
          added: +id,
          size: 0,
          artworkVersion: 1,
        },
        id,
      );
    tx.objectStore("state").put(
      { favourites: [], lists: {}, historyIds: ids.slice(0, 4) },
      0,
    );
    tx.objectStore("state").put(
      { ids, index: 0, position: 0, repeat: 0 },
      "playback",
    );
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
  });
  await page.reload();
  const click = (name) => page.locator('[data-do="' + name + '"]').click();
  const player = page.locator("#player");
  for (const [width, height, top, bottom] of [
    [320, 568, 0, 0],
    [375, 812, 54, 34],
    [390, 844, 54, 34],
    [430, 932, 59, 34],
  ]) {
    await page.setViewportSize({ width, height });
    await page.addStyleTag({
      content: ":root{--safe-top:" + top + "px;--safe-bottom:" + bottom + "px}",
    });
    await expect(page.locator("#mini .row")).toBeVisible();
    if (height >= 812) {
      const label = await page.locator(".shelf small").first().boundingBox();
      expect(label.y + label.height).toBeLessThan(
        (await page.locator("#mini").boundingBox()).y,
      );
    }
    await page.locator("#mini .row").click();
    await expect(player).toBeVisible();
    expect(
      await player.evaluate((p) => p.scrollHeight - p.clientHeight),
    ).toBeLessThanOrEqual(1);
    const tools = await page.locator(".tools").boundingBox();
    expect(tools.y + tools.height).toBeLessThanOrEqual(height - bottom);
    await click("close");
  }
  await page.locator("#mini .row").click();
  await click("timer");
  const menu = page.locator("dialog.quick");
  await expect(menu).toBeVisible();
  expect((await menu.boundingBox()).y).toBeGreaterThan(200);
  await page.mouse.click(130, 125);
  await expect(menu).toBeHidden();
  await expect(player).toBeVisible();
  await click("options");
  await click("create");
  await page.getByRole("textbox", { name: "Playlist name" }).fill("Runs");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(menu).toBeHidden();
  await expect(player.locator(".hero")).toBeVisible();
  await expect(player.locator(".player-toast")).toHaveText("Added to Runs");
  await click("close");
  await page.locator(".shelf-heading button").click();
  await expect(page.locator("main h1")).toHaveText("Recently Played");
  await click("back");
  await click("Songs");
  await page.evaluate(() => scrollTo(0, 320));
  await expect(page.locator("header")).toHaveClass(/compact-title/);
  await expect(page.locator("#small-title")).toHaveText("Songs");
  await click("Settings");
  await click("Library");
  await expect(page.locator("nav [aria-current=true]")).toHaveText("Library");
  expect(await page.evaluate(() => scrollY)).toBe(320);
  await click("back");
  await expect(page.locator("header")).not.toHaveClass(/compact-title/);
});

test("About shows the linked commit and UTC date offline without a false update alert", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.locator("#offline")).toContainText("ready offline");
  await expect(page.locator("#update")).toBeEmpty();
  await context.setOffline(true);
  await page.reload();
  await page.locator("#menu").click();
  await page.locator('[data-section="6"]').click();
  const link = page.locator("#about .rosette");
  const sha = (await link.getAttribute("href")).split("/").pop();
  expect(sha).toMatch(/^[a-f0-9]{40}$/);
  await expect(link).toContainText(sha.slice(0, 8));
  const stamp = page.locator("#about time");
  const iso = await stamp.getAttribute("datetime");
  await expect(stamp).toContainText(iso.slice(11, 19) + " UTC");
  await expect(stamp).toHaveAttribute(
    "title",
    iso.slice(0, 19).replace("T", " ") + " UTC",
  );
  await page.setViewportSize({ width: 320, height: 568 });
  expect(
    await page
      .locator("#settings-body")
      .evaluate((p) => p.scrollWidth <= p.clientWidth),
  ).toBe(true);
});

test("jump by initial on virtual songs, albums and artists without changing playback", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#menu")).toBeEnabled();
  await page.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const req = indexedDB.open("loop");
      req.onsuccess = () => resolve(req.result);
    });
    const tx = db.transaction(["tracks"], "readwrite");
    for (let i = 0; i < 26 * 21; i++) {
      const letter = String.fromCharCode(65 + Math.floor(i / 21));
      const id = String(i + 1);
      tx.objectStore("tracks").put(
        {
          id,
          title: letter + " Song " + ((i % 21) + 1),
          artist: letter + " Artist " + ((i % 21) + 1),
          album: letter + " Album " + ((i % 21) + 1),
          genre: "Pop",
          size: 100,
          added: i,
          artworkVersion: 1,
        },
        id,
      );
    }
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
  });
  await page.reload();
  const click = (name) => page.locator('[data-do="' + name + '"]').click();
  const rail = page.getByRole("slider", { name: "Jump to letter" });
  const first = page.locator(".letter-index span").first();
  const item = (text) =>
    page.getByRole("button", { name: new RegExp("^" + text + " ") });
  async function touch(letter) {
    const rect = await rail
      .getByText(letter, { exact: true })
      .first()
      .boundingBox();
    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
  }
  await click("Songs");
  await expect(rail).toBeVisible();
  await page.touchscreen.tap(...(await touch("P")));
  await expect(item("P Song 1")).toBeInViewport();
  await page.mouse.move(...(await touch("C")));
  await page.mouse.down();
  await page.mouse.move(...(await touch("W")));
  await expect(rail.locator("b")).toHaveText("W");
  await page.mouse.up();
  await expect(item("W Song 1")).toBeInViewport();
  expect(await page.locator(".song").count()).toBeLessThan(60);
  await page.evaluate(() => scrollTo(0, 0));
  await click("direction");
  await expect(first).toHaveText("Z");
  await rail.press("m");
  await expect(item("M Song 21")).toBeInViewport();
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByLabel("Sort by").selectOption("Date added");
  await expect(rail).toHaveCount(0);
  await click("back");
  await click("Albums");
  await rail.press("v");
  await expect(item("V Album 1")).toBeInViewport();
  await item("V Album 1").click();
  await expect(rail).toHaveCount(0);
  await click("back");
  await expect(item("V Album 1")).toBeInViewport();
  await click("back");
  await click("Artists");
  await rail.press("t");
  await expect(item("T Artist 1")).toBeInViewport();
  await click("back");
  await click("Recently Added");
  await expect(rail).toHaveCount(0);
  await expect(page.locator("audio")).toHaveJSProperty("paused", true);
});

test("Settings actions share row insets and clear the dock on small phones", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const menu = page.locator("nav #menu");
  await expect(menu).toBeEnabled();
  await expect(page.locator("header #menu")).toHaveCount(0);
  await expect(page.locator("nav button")).toHaveText([
    "Library",
    "Playlists",
    "Search",
    "Settings",
  ]);
  await page.evaluate(prepareAudio);
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(
      new File([window.silentWav], "test.wav", { type: "audio/wav" }),
    );
    const files = document.querySelector("#files");
    files.files = transfer.files;
    files.dispatchEvent(new Event("change"));
  });
  await page.locator("[data-do=Songs]").click();
  await page.locator("[data-do=song0]").click();
  await expect(page.locator("#mini .row")).toBeVisible();
  await menu.click();
  await expect(page.locator("nav [aria-current=true]")).toHaveText("Settings");
  await expect(page.locator("#stage")).toHaveJSProperty("inert", true);
  for (const [width, height, colorScheme, fontSize] of [
    [320, 568, "light", "100%"],
    [320, 568, "dark", "200%"],
    [390, 844, "dark", "100%"],
    [430, 932, "light", "100%"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
    await page.addStyleTag({
      content: `:root{--safe-top: 54px; --safe-bottom: 34px; font-size: ${fontSize}}`,
    });
    const tabs = await page
      .locator("nav button")
      .evaluateAll((buttons) =>
        buttons.map((b) => b.getBoundingClientRect().width),
      );
    expect(Math.max(...tabs) - Math.min(...tabs)).toBeLessThanOrEqual(1);
    expect(Math.min(...tabs)).toBeGreaterThanOrEqual(44);
    for (const [section, selector, reference] of [
      [4, "#history", "#pages label"],
      [5, "#remove", "#restore"],
    ]) {
      const entry = page.locator('[data-section="' + section + '"]');
      await entry.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await entry.click();
      await page
        .locator("#settings-body")
        .evaluate((el) => (el.scrollTop = el.scrollHeight));
      const geometry = (el) => {
        const { x, width, height, bottom } = el.getBoundingClientRect();
        return {
          x,
          width,
          height,
          bottom,
          inset: getComputedStyle(el).paddingLeft,
        };
      };
      const action = await page.locator(selector).evaluate(geometry);
      const row = await page.locator(reference).first().evaluate(geometry);
      expect(action).toMatchObject({
        x: row.x,
        width: row.width,
        inset: row.inset,
      });
      expect(action.height).toBeGreaterThanOrEqual(44);
      expect(action.bottom).toBeLessThan(
        (await page.locator("#mini").boundingBox()).y,
      );
      expect(
        await page
          .locator("#settings-body")
          .evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0);
      await menu.click();
      await expect(page.locator("#settings-title")).toHaveText("Settings");
    }
  }
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.locator("#mini .row").click();
  await expect(page.locator("#player")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#player")).toBeHidden();
  await expect(page.locator("#settings")).toBeVisible();
  await page.locator('[data-do="Library"]').click();
  await expect(page.locator("#settings")).toBeHidden();
  await expect(page.locator("main h1")).toHaveText("Songs");
  await expect(page.locator("#stage")).toHaveJSProperty("inert", false);
  await menu.click();
  await page.locator('[data-section="2"]').click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#settings-title")).toHaveText("Settings");
  await page.locator("nav [data-do=Search]").click();
  await expect(page.locator("nav [aria-current=true]")).toHaveText("Search");
  await expect(page.getByRole("searchbox")).toBeEditable();
  await page.emulateMedia({ contrast: "more", reducedMotion: "reduce" });
  for (const selector of ["nav", "#mini"])
    await expect(page.locator(selector)).toHaveCSS("backdrop-filter", "none");
});

test("remote Play resumes the same source and position without reopening Loop", async ({
  page,
}) => {
  // Use the browser's actual media element and metadata. Simulate only the
  // platform events and command routing that desktop Chrome cannot drive.
  await page.addInitScript(() => {
    const audioSession = Object.assign(new EventTarget(), {
      state: "active",
      type: "auto",
    });
    Object.defineProperty(navigator, "audioSession", { value: audioSession });
    const session = navigator.mediaSession;
    const register = session.setActionHandler.bind(session);
    const commands = new Map();
    session.setActionHandler = (action, handler) => {
      register(action, handler);
      commands.set(action, handler);
    };
    window.remote = {
      commands,
      change(state) {
        audioSession.state = state;
        audioSession.dispatchEvent(new Event("statechange"));
      },
    };
  });
  await page.goto("/");
  await expect(page.locator("#menu")).toBeEnabled();
  await page.evaluate(prepareAudio);
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(
      new File([window.silentWav], "Handoff.wav", { type: "audio/wav" }),
    );
    const input = document.querySelector("#files");
    input.files = transfer.files;
    input.dispatchEvent(new Event("change"));
  });
  await page.locator("[data-do=Songs]").click();
  await page.locator("[data-do=song0]").click();
  await page.waitForFunction(
    () => navigator.mediaSession.playbackState === "playing",
  );
  const before = await page.evaluate(async () => {
    const audio = document.querySelector("audio");
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    audio.currentTime = 1.5;
    await new Promise((resolve) =>
      audio.addEventListener("seeked", resolve, { once: true }),
    );
    window.remote.change("interrupted");
    audio.pause();
    await new Promise((resolve) =>
      audio.addEventListener("pause", resolve, { once: true }),
    );
    window.remote.commands.clear();
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
    window.remote.change("inactive");
    return {
      src: audio.src,
      position: audio.currentTime,
      paused: audio.paused,
      state: navigator.mediaSession.playbackState,
      title: navigator.mediaSession.metadata?.title,
    };
  });
  expect(before).toMatchObject({
    paused: true,
    state: "paused",
    title: "Handoff",
  });
  await page.evaluate(() =>
    window.remote.commands.get("play")({ action: "play" }),
  );
  await page.waitForFunction(
    (pos) =>
      document.querySelector("audio").currentTime > pos &&
      navigator.mediaSession.playbackState === "playing",
    before.position,
  );
  expect(await page.evaluate(() => document.hidden)).toBe(true);
  await expect(page.locator("audio")).toHaveJSProperty("src", before.src);
  await page.evaluate(() => {
    window.remote.change("active");
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.locator("#menu").click();
  await page.locator('[data-section="3"]').click();
  await expect(page.locator("#last-action")).toContainText("Play");
  await expect(page.locator("#last-action small")).toHaveText(/\d/);
});

async function seedTools(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#menu")).toBeEnabled();
  await page.evaluate(prepareAudio);
  await page.evaluate(() => {
    const dt = new DataTransfer();
    for (const name of ["A.wav", "B.wav", "C.wav"])
      dt.items.add(new File([window.silentWav], name, { type: "audio/wav" }));
    const input = document.querySelector("#files");
    input.files = dt.files;
    input.dispatchEvent(new Event("change"));
  });
  await expect(page.locator("[data-do=Songs] small")).toHaveText("3");
  return {
    click: (name) =>
      page
        .locator('[data-do="' + name + '"]')
        .first()
        .click(),
    tool: page.locator("dialog.tool"),
    choose: (name) =>
      page.locator("dialog.tool").getByRole("button", { name }).first().click(),
  };
}
test("Loop tools edit tags and timed lyrics, pin a collection and check duplicates offline", async ({
  page,
  context,
}) => {
  const { click, tool, choose } = await seedTools(page);
  await click("Songs");
  await click("more0");
  await page.getByText("Song info & edit").click();
  await choose(/Edit details/);
  await tool.locator("input[name=title]").fill("A revised");
  await tool.locator("input[name=artist]").fill("Test artist");
  await choose(/Save changes/);
  await page.getByText("Lyrics", { exact: true }).click();
  await tool.locator("input[type=file]").setInputFiles({
    name: "A.lrc",
    mimeType: "text/plain",
    buffer: Buffer.from("[00:00.50]Line one\n[00:03.20]Line two"),
  });
  await expect(tool.getByText("Line two")).toBeVisible();
  await choose("Close");
  await click("closeOptions");
  await click("back");
  await click("Artists");
  await page.getByRole("button", { name: "Test artist 1 song" }).click();
  await click("collectionMenu");
  await choose("Pin to Library");
  await click("Library");
  await expect(page.locator(".pins")).toContainText("Test artist");
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".pins")).toContainText("Test artist");
  await click("tools");
  await choose(/Library health/);
  await expect(tool).toContainText("Exact duplicates · 1");
  await choose("Back");
  await choose("Close");
  await click("Songs");
  await click("more0");
  await page.getByText("Lyrics", { exact: true }).click();
  await choose("Line two");
  await expect(page.locator("#mini")).toContainText("A revised");
  await expect
    .poll(() => page.locator("audio").evaluate((a) => a.currentTime))
    .toBeGreaterThan(3);
});
test("Play Once returns to the saved queue, A–B repeat can be cleared and Replay survives a reload", async ({
  page,
}) => {
  const { click, choose, tool } = await seedTools(page);
  await click("Songs");
  await click("song0");
  const media = page.locator("audio");
  await expect(media).toHaveJSProperty("paused", false);
  await click("more2");
  await page.getByText("Play once & return").click();
  await expect(page.locator("#mini")).toContainText("C");
  await expect(media).toHaveJSProperty("paused", false);
  await expect
    .poll(() => media.evaluate((a) => a.currentTime))
    .toBeGreaterThan(0);
  await page.locator("#mini [data-do=next]").click();
  await expect(page.locator("#mini")).toContainText("A");
  await page.locator("#mini [data-do=toggle]").click();
  await expect(media).toHaveJSProperty("paused", true);
  await page.locator("#mini .row").click();
  await expect(page.locator(".player-heading")).toContainText("1 of 3");
  await media.evaluate((a) => (a.currentTime = 1));
  await click("options");
  await page.getByText("Set loop start A").click();
  await media.evaluate((a) => (a.currentTime = 3));
  await click("options");
  await page.getByText(/Set end B/).click();
  await expect(page.locator(".player-heading")).toContainText(
    "A 0:01 · B 0:03",
  );
  await media.evaluate((a) => (a.currentTime = 4));
  await expect.poll(() => media.evaluate((a) => a.currentTime)).toBe(1);
  await click("options");
  await page.getByText("Clear A–B loop").click();
  await expect(page.locator(".player-heading")).toContainText("1 of 3");
  await page.reload();
  await click("tools");
  await choose("Loop Replay");
  await expect(tool.locator(".replay-card")).toContainText("2 songs");
});
test("multi-select, offline status, undo and playlist artwork work in nested sheets", async ({
  page,
}) => {
  const { click, tool, choose } = await seedTools(page);
  page.on("dialog", (d) => d.accept());
  await click("tools");
  await choose("Select songs");
  await choose("Select all");
  await choose("Actions · 3");
  await choose("New playlist");
  const prompt = page.locator("#playlist-prompt");
  await prompt.getByRole("textbox").fill("Walking");
  await prompt.getByRole("button", { name: "Create" }).click();
  await click("Playlists");
  await click("group1");
  await click("collectionMenu");
  await choose("Check offline availability");
  await expect(tool).toContainText("Available offline");
  await expect(tool).toContainText("3 / 3");
  await choose("Back");
  await choose("Playlist artwork");
  await choose("Generate minimalist cover");
  await choose("Save artwork");
  await expect(page.locator(".collection-detail img")).toHaveAttribute(
    "src",
    /^data:image\/jpeg/,
  );
  await click("collectionMenu");
  await choose("Select songs");
  await tool.locator(".choose").first().click();
  await choose("Actions · 1");
  await choose("Remove from Loop");
  await expect(page.locator(".sortbar")).toContainText("2 songs");
  await page.locator(".undo button").click();
  await expect(page.locator(".sortbar")).toContainText("3 songs");
});
test("verified backups include audio, changes omit unchanged files and the base restores", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "showSaveFilePicker", { value: undefined }),
  );
  const { click } = await seedTools(page);
  page.on("dialog", (d) => d.accept());
  await click("Settings");
  await page.locator('[data-section="5"]').click();
  await page.locator("#incremental").click();
  await expect(page.locator("#backup-status")).toContainText(
    "Verify a saved full backup",
  );
  const pack = async (button) => {
    await page.locator(button).click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#save-backup").click(),
    ]);
    const path = await download.path();
    await page.locator("#verify-file").setInputFiles(path);
    return path;
  };
  const full = await pack("#full");
  await expect(page.locator("#backup-status")).toContainText(
    "Verified 3 songs",
  );
  const delta = await pack("#incremental");
  await expect(page.locator("#backup-status")).toContainText(
    "Verified 0 songs",
  );
  await page.locator("#remove").click();
  await expect(page.locator("#notice")).toContainText(
    "Imported copies removed",
  );
  await click("Settings");
  await page.locator('[data-section="5"]').click();
  await page.locator("#json").setInputFiles(delta);
  await expect(page.locator("#notice")).toContainText(
    "required songs are missing",
  );
  await page.locator("#json").setInputFiles(full);
  await expect(page.locator("#notice")).toContainText("3 imported");
  await page.locator("#json").setInputFiles(delta);
  await expect(page.locator("#notice")).toContainText("0 imported");
  await page.reload();
  await expect(page.locator("[data-do=Songs] small")).toHaveText("3");
});
test("saved EQ, listening modes, an opt-in session log and Perfect Length work offline", async ({
  page,
  context,
}) => {
  const { click, tool, choose } = await seedTools(page);
  await click("Settings");
  await page.locator('[data-section="2"]').click();
  await page.getByText("Custom equaliser", { exact: true }).click();
  await tool.getByRole("slider").first().press("ArrowRight");
  await tool.getByPlaceholder("Preset name").fill("Test EQ");
  await choose("Save preset");
  await choose("Reset to flat");
  await choose("Test EQ");
  await expect(tool).toContainText("+1 dB");
  await choose("Close");
  await page.locator("#return").click();
  await page.locator('[data-section="3"]').click();
  await page.getByText("View local log").click();
  const enabled = tool.getByRole("checkbox");
  await expect(enabled).not.toBeChecked();
  await enabled.check();
  await choose("Close");
  await click("Library");
  await click("tools");
  await choose("Listening modes");
  await choose(/Travel/);
  await expect(tool.getByLabel("Offline copies only")).toBeChecked();
  await choose("Apply Travel");
  await expect(page.locator("audio")).toHaveJSProperty("paused", false);
  await page.locator("#mini [data-do=toggle]").click();
  await click("Settings");
  await page.locator('[data-section="3"]').click();
  await page.getByText("View local log").click();
  await expect(tool).toContainText("Started");
  await enabled.uncheck();
  await expect(tool.locator("dd")).toHaveCount(0);
  await choose("Close");
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("[data-do=Songs] small")).toHaveText("3");
  await click("tools");
  await choose("Perfect Length");
  await tool.getByRole("spinbutton").fill("1");
  await choose("Create mix");
  await expect(tool).toContainText("0:15");
  await choose("Play mix");
  await expect(page.locator("audio")).toHaveJSProperty("paused", false);
  await click("Settings");
  await page.locator('[data-section="2"]').click();
  await page.getByText("Custom equaliser", { exact: true }).click();
  await expect(tool.getByText("Test EQ")).toBeVisible();
});

test("folder rescan reports moved tracks and can reassign favourites without deleting the old copy", async ({
  page,
}) => {
  const { click, choose, tool } = await seedTools(page);
  const scan = async (name) => {
    await page.evaluate((name) => {
      const dt = new DataTransfer(),
        file = new File([window.silentWav], name, { type: "audio/wav" });
      Object.defineProperty(file, "webkitRelativePath", {
        value: "Collection/Folder/" + name,
      });
      dt.items.add(file);
      const input = document.querySelector("#folder");
      input.files = dt.files;
      input.dispatchEvent(new Event("change"));
    }, name);
    await expect(page.locator("#folder-preview")).toContainText("New · 1");
  };
  await scan("Before.wav");
  await page.getByText("Keep offline", { exact: true }).click();
  await expect(page.locator("[data-do=Songs] small")).toHaveText("4");
  await click("tools");
  await choose(/Folders/);
  await page.getByRole("button", { name: /Collection 1 song/ }).click();
  await click("more0");
  await click("like");
  await click("Library");
  await scan("After.wav");
  await expect(page.locator("#folder-preview")).toContainText("Missing · 1");
  await page.getByText("Keep offline", { exact: true }).click();
  await expect(page.locator("[data-do=Songs] small")).toHaveText("5");
  await click("tools");
  await choose(/Library health/);
  await choose(/Before.wav/);
  page.on("dialog", (d) => d.accept());
  await tool.locator(".choose").filter({ hasText: "After" }).click();
  await expect(tool).toBeHidden();
  await expect(page.locator("[data-do=Favourites] small")).toHaveText("1");
  await page.reload();
  await click("Favourites");
  await expect(page.locator("[data-do=song0]")).toContainText("After");
});

test("import summaries expire, can be dismissed and leave warnings enabled when muted", async ({
  page,
}) => {
  await page.clock.install();
  const { click } = await seedTools(page);
  const banner = page.locator("#notification");
  await expect(banner).toContainText("3 saved offline");
  const dismiss = page.getByRole("button", { name: "Dismiss notification" });
  expect((await dismiss.boundingBox()).width).toBeGreaterThanOrEqual(44);
  await dismiss.click();
  await expect(banner).toBeHidden();
  await expect(page.locator("#notice")).toBeEmpty();
  const add = (name) =>
    page.evaluate((name) => {
      const dt = new DataTransfer();
      dt.items.add(new File([window.silentWav], name, { type: "audio/wav" }));
      const input = document.querySelector("#files");
      input.files = dt.files;
      input.dispatchEvent(new Event("change"));
    }, name);
  await add("D.wav");
  await expect(banner).toContainText("1 saved offline");
  await page.clock.fastForward(5000);
  await expect(banner).toBeHidden();
  await click("Settings");
  await page.locator('[data-section="4"]').click();
  await page.locator("[data-key=importSummaries]").uncheck();
  await click("Library");
  await add("E.wav");
  await expect(page.locator("[data-do=Songs] small")).toHaveText("5");
  await expect(banner).toBeHidden();
  await page.locator("#folder").dispatchEvent("change");
  await expect(banner).toContainText("No audio files");
  await dismiss.click();
  await expect(banner).toBeHidden();
});

test("a delayed seek cannot pull the thumb back after a small scrub or a rapid reversal", async ({
  page,
}) => {
  const { click } = await seedTools(page);
  await click("Songs");
  await click("song0");
  const media = page.locator("audio");
  await expect(media).toHaveJSProperty("paused", false);
  await media.evaluate((a) => a.pause());
  await page.locator("#mini .row").click();
  const slider = page.locator(".timeline input");
  await expect(slider).toBeEnabled();
  // Simulate a decoder that still exposes the previous position for one event.
  await media.evaluate((a) => {
    window.reported = 25;
    window.seeks = [];
    window.awaiting = false;
    Object.defineProperties(a, {
      duration: { configurable: true, value: 100 },
      currentTime: {
        configurable: true,
        get: () => window.reported,
        set(v) {
          window.awaiting = true;
          window.seeks.push(v);
        },
      },
      seeking: { configurable: true, get: () => window.awaiting },
    });
    a.dispatchEvent(new Event("durationchange"));
  });
  await expect(slider).toHaveValue("25");
  const box = await slider.boundingBox();
  const x = (f) => box.x + 7 + (box.width - 14) * f,
    y = box.y + 22;
  for (const [from, to, count] of [
    [0.25, 0.3, 1],
    [0.3, 0.26, 2],
  ]) {
    await page.mouse.move(x(from), y);
    await page.mouse.down();
    await page.mouse.move(x(to), y, { steps: 4 });
    await expect
      .poll(async () => Number(await slider.inputValue()))
      .toBeCloseTo(100 * to, 0);
    const preview = await slider.inputValue();
    await page.mouse.up();
    await media.dispatchEvent("timeupdate");
    await expect(slider).toHaveValue(preview);
    const seeks = await page.evaluate(() => window.seeks);
    expect(seeks).toHaveLength(count);
    expect(seeks.at(-1)).toBeCloseTo(Number(preview), 1);
  }
  await media.evaluate((a) => {
    window.reported = window.seeks.at(-1);
    window.awaiting = false;
    a.dispatchEvent(new Event("seeked"));
  });
  await expect
    .poll(async () => Number(await slider.inputValue()))
    .toBeCloseTo(26, 0);
  await slider.press("ArrowRight");
  await expect
    .poll(async () => Number(await slider.inputValue()))
    .toBeCloseTo(31, 0);
});

test("song status and details stay compact, artwork colours and movement can be set independently", async ({
  page,
}) => {
  const { click, tool, choose } = await seedTools(page);
  await click("Songs");
  await click("more0");
  await expect(page.getByRole("img", { name: "Saved offline" })).toBeVisible();
  await page.getByText("Song info & edit").click();
  await expect(tool.locator(".track-metrics")).toContainText("WAV");
  await expect(tool.locator(".track-heading")).toContainText("Saved offline");
  await expect(tool.getByText("A.wav", { exact: true }).first()).toBeHidden();
  await tool.locator(".track-file summary").click();
  await expect(tool.locator(".track-file")).toContainText("A.wav");
  await choose(/Edit details/);
  await tool.locator("input[type=file]").evaluate(async (input) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#eb6542";
    ctx.fillRect(0, 0, 64, 64);
    const image = await new Promise((resolve) => canvas.toBlob(resolve));
    const dt = new DataTransfer();
    dt.items.add(new File([image], "cover.png", { type: "image/png" }));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(tool.getByAltText("New cover")).toBeVisible();
  await choose(/Save changes/);
  await click("closeOptions");
  await click("song0");
  await expect(page.locator("audio")).toHaveJSProperty("paused", false);
  await page.locator("audio").evaluate((a) => a.pause());
  const mini = page.locator("#mini"),
    player = page.locator("#player"),
    hero = player.locator(".hero");
  await expect(mini).toHaveAttribute("data-adaptive", "");
  await mini.locator(".row").click();
  await expect(player).toHaveCSS("background-image", /radial-gradient/);
  await expect(hero).toHaveAttribute("data-interactive", "true");
  await expect(hero.locator(".art-face")).toHaveCSS("transform", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(hero.locator(".art-face")).toHaveCSS(
    "transform",
    /matrix\(0\.94/,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await hero.tap();
  await expect(player.locator(".controls")).toBeHidden();
  const rect = await hero.boundingBox();
  expect(rect.x + rect.width / 2).toBeCloseTo(page.viewportSize().width / 2, 0);
  await hero.tap();
  await click("close");
  await click("Settings");
  await page.locator('[data-section="0"]').click();
  await page.locator("[data-key=interactiveArt]").uncheck();
  await expect(mini).toHaveAttribute("data-adaptive", "");
  await page.locator("[data-key=tint]").uncheck();
  await expect(mini).not.toHaveAttribute("data-adaptive", "");
  await page.reload();
  await mini.locator(".row").click();
  await expect(hero.locator("img")).toBeVisible();
  await expect(hero).not.toHaveAttribute("data-interactive", "true");
  await expect(player).toHaveCSS("background-image", "none");
  await hero.tap();
  await expect(player.locator(".controls")).toBeHidden();
  await hero.tap();
  await expect(player.locator(".controls")).toBeVisible();
  await click("close");
  await click("Settings");
  await page.locator('[data-section="0"]').click();
  await page.locator("[data-key=tint]").check();
  await expect(mini).toHaveAttribute("data-adaptive", "");
  await mini.locator("[data-do=next]").click();
  await expect(mini).not.toHaveAttribute("data-adaptive", "");
});

test("a linked long title fits a small menu and missing files never show the offline icon", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const { click, tool } = await seedTools(page);
  await page.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const request = indexedDB.open("loop");
      request.onsuccess = () => resolve(request.result);
    });
    const tx = db.transaction("audio", "readwrite");
    tx.objectStore("audio").clear();
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
    const dt = new DataTransfer();
    const name = "Z".repeat(120) + ".wav";
    const file = new File([window.silentWav], name, { type: "audio/wav" });
    Object.defineProperty(file, "webkitRelativePath", {
      value: "Music/" + name,
    });
    dt.items.add(file);
    const input = document.querySelector("#folder");
    input.files = dt.files;
    input.dispatchEvent(new Event("change"));
  });
  await page.locator("#folder-choice [value=session]").click();
  await expect(page.locator("[data-do=Songs] small")).toHaveText("4");
  await click("Songs");
  await click("more3");
  const summary = page.locator(".song-summary");
  await expect(
    summary.getByRole("img", { name: "Linked folder" }),
  ).toBeVisible();
  expect(await summary.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await click("closeOptions");
  await click("more0");
  await expect(
    summary.getByRole("img", { name: "File unavailable" }),
  ).toBeVisible();
  await page.getByText("Song info & edit").click();
  await expect(tool.getByRole("alert")).toContainText("Reconnect");
});

test("touch scrubbing cancels cleanly and a fine drag makes exactly one seek", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Uses Chromium's touch input driver");
  const { click } = await seedTools(page);
  await click("Songs");
  await click("song0");
  const media = page.locator("audio");
  await expect(media).toHaveJSProperty("paused", false);
  await media.evaluate((a) => {
    a.pause();
    a.currentTime = 1;
  });
  await page.locator("#mini .row").click();
  const slider = page.locator(".timeline input");
  await expect(slider).toHaveValue("1");
  await expect(media).toHaveJSProperty("seeking", false);
  await media.evaluate((a) => {
    window.seeks = [];
    a.addEventListener("seeking", () => window.seeks.push(a.currentTime));
    window.nativeChanges = 0;
    document
      .querySelector(".timeline input")
      .addEventListener("change", () => window.nativeChanges++);
  });
  const driver = await page.context().newCDPSession(page);
  const rect = await slider.boundingBox();
  const touch = (type, fraction, dy = 0) =>
    driver.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        fraction === undefined
          ? []
          : [
              {
                x: rect.x + 7 + (rect.width - 14) * fraction,
                y: rect.y + 22 + dy,
              },
            ],
    });
  await touch("touchStart", 0.2);
  await touch("touchMove", 0.6);
  await expect(slider).toHaveValue("3");
  await touch("touchCancel");
  await expect(slider).toHaveValue("1");
  await touch("touchStart", 0.2);
  await touch("touchMove", 0.7, 120);
  await expect(slider).toHaveValue("1.1");
  expect(await page.evaluate(() => window.seeks)).toEqual([]);
  await touch("touchEnd");
  await expect(media).toHaveJSProperty("seeking", false);
  await expect.poll(() => page.evaluate(() => window.seeks.length)).toBe(1);
  expect(await page.evaluate(() => window.nativeChanges)).toBe(0);
  await expect(slider).toHaveValue("1.1");
  await driver.detach();
});
