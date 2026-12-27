import { test, expect } from "@playwright/test";
import { openPlayer, seedTools } from "./fixtures.js";

test("search and favourites work offline and edited metadata stays local", async ({
  page,
  context,
}) => {
  const { click, tool, choose } = await seedTools(page);
  await expect(page.locator("#offline")).toContainText("ready offline");
  const network = [];
  // Chrome may request the page icon after the offline cache is ready.
  const icon = new URL("./icon.png?v=4", page.url()).href;
  page.on("request", (r) => {
    if (r.method() === "GET" && r.url() === icon) return;
    if (/^https?:/.test(r.url())) network.push(r.url());
  });
  const name = "Étude <img src=cover-check.png>";
  await click("Songs");
  await click("more0");
  await page.getByText("Song info & edit").click();
  await choose(/Edit details/);
  await tool.locator("input[name=title]").fill(name);
  await choose("Save changes");
  await click("closeOptions");
  await click("Search");
  const query = page.getByRole("searchbox");
  await query.fill("etude");
  const results = page.locator("#results");
  await expect(results).toContainText(name);
  await expect(results.locator("img")).toHaveCount(0);
  await click("song0");
  const audio = page.locator("audio");
  await expect(audio).toHaveJSProperty("paused", false);
  await page.locator("#mini .row").tap();
  await click("heart");
  await click("close");
  await expect(query).toHaveValue("etude");
  await audio.evaluate((a) => a.pause());
  expect(network).toEqual([]);
  await context.setOffline(true);
  await page.reload();
  await click("Favourites");
  await expect(page.locator("main")).toContainText(name);
  await click("song0");
  await expect(audio).toHaveJSProperty("paused", false);
  await expect(page.locator("#mini")).toContainText(name);
});

test("queue edits, clear and undo keep the current song and restore the selected order offline", async ({
  page,
  context,
}) => {
  const { click, player, audio } = await openPlayer(page);
  const source = await audio.getAttribute("src");
  await click("queue");
  const upcoming = player.locator(".editable .row");
  await expect(upcoming).toHaveText([/^B/, /^C/]);
  await click("down1");
  await expect(upcoming).toHaveText([/^C/, /^B/]);
  await click("remove1");
  await expect(upcoming).toHaveText([/^B/]);
  await player.getByText("Undo", { exact: true }).click();
  await expect(upcoming).toHaveText([/^C/, /^B/]);
  await click("clear");
  await expect(upcoming).toHaveCount(0);
  await player.getByText("Undo", { exact: true }).click();
  await expect(upcoming).toHaveText([/^C/, /^B/]);
  await expect(audio).toHaveAttribute("src", source);
  await expect(audio).toHaveJSProperty("paused", true);
  await expect(page.locator("#offline")).toContainText("ready offline");
  await context.setOffline(true);
  await page.reload();
  await page.locator("#mini .row").click();
  await click("queue");
  await expect(upcoming).toHaveText([/^C/, /^B/]);
  await click("jump1");
  await expect(player.locator(".info span")).toHaveText("C");
  await expect(audio).toHaveJSProperty("paused", false);
});

test("a bad restore and a cancelled preferences reset leave settings, favourites and audio intact", async ({
  page,
}) => {
  const { click, audio } = await openPlayer(page);
  const source = await audio.getAttribute("src");
  await click("heart");
  await click("close");
  await click("Settings");
  await page.locator('[data-section="0"]').click();
  await page.locator("[data-key=interactiveArt]").uncheck();
  await page.locator("#return").click();
  await page.locator('[data-section="6"]').click();
  page.once("dialog", (d) => d.dismiss());
  await page.locator("#reset").click();
  await click("Library");
  await page.locator("#json").setInputFiles({
    name: "incomplete.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":1,"settings":'),
  });
  await expect(page.locator("#notice")).toContainText("Restore stopped");
  await expect(page.locator("#restore")).toBeEnabled();
  await expect(audio).toHaveAttribute("src", source);
  await page.reload();
  await expect(page.locator("[data-do=Songs] small")).toHaveText("3");
  await expect(page.locator("[data-do=Favourites] small")).toHaveText("1");
  await click("Settings");
  await page.locator('[data-section="0"]').click();
  await expect(page.locator("[data-key=interactiveArt]")).not.toBeChecked();
  await page.locator("#return").click();
  await page.locator('[data-section="6"]').click();
  page.once("dialog", (d) => d.accept());
  await page.locator("#reset").click();
  await page.locator("#return").click();
  await page.locator('[data-section="0"]').click();
  await expect(page.locator("[data-key=interactiveArt]")).toBeChecked();
  await click("Library");
  await expect(page.locator("[data-do=Favourites] small")).toHaveText("1");
});

test("native local playback remains available without Media Session, audio effects or an audio session", async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const key of ["mediaSession", "audioSession"])
      Object.defineProperty(navigator, key, { value: undefined });
    for (const key of ["AudioContext", "webkitAudioContext"])
      Object.defineProperty(window, key, { value: undefined });
  });
  const { click, player, audio } = await openPlayer(page);
  await player.locator("[data-do=toggle]").click();
  await expect(audio).toHaveJSProperty("paused", false);
  await player.locator("[data-do=next]").click();
  await expect(player.locator(".info span")).toHaveText("B");
  await click("close");
  await click("Settings");
  await page.locator('[data-section="3"]').click();
  await expect(page.locator("[data-key=remote]")).toBeDisabled();
  await page.locator("#return").click();
  await page.locator('[data-section="2"]').click();
  await expect(page.locator("[data-key=eq]")).toBeDisabled();
  await expect(audio).toHaveJSProperty("paused", false);
});

test("layout keeps labelled controls reachable at large text sizes and high contrast", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ contrast: "more", colorScheme: "dark" });
  const { player, click } = await openPlayer(page);
  await page.addStyleTag({ content: ":root{font-size:200%}" });
  const controls = player.locator(
    ".controls button, .top button, .tools button",
  );
  for (const item of await controls.all()) {
    await expect(item).toHaveAccessibleName(/.+/);
    await item.scrollIntoViewIfNeeded();
    const rect = await item.boundingBox();
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.width).toBeGreaterThanOrEqual(44);
    expect(rect.height).toBeGreaterThanOrEqual(44);
    expect(rect.x + rect.width).toBeLessThanOrEqual(320);
  }
  await click("timer");
  const sheet = page.locator(".quick");
  await sheet.getByText("60 minutes", { exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(player.locator("[data-do=timer]")).toHaveText(/\d/);
});
