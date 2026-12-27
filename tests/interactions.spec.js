import { test, expect } from "@playwright/test";
import { openPlayer, seedTools } from "./fixtures.js";

async function neutral(dialog, name) {
  await expect(dialog).toHaveAccessibleName(name);
  await expect(dialog).toBeFocused();
  await expect(dialog).toHaveCSS("outline-style", "none");
  await expect(dialog.locator("button:focus")).toHaveCount(0);
}

test("Now Playing, Queue and quick menus start unhighlighted and retain visible keyboard focus", async ({
  page,
}) => {
  const { click, player, audio } = await openPlayer(page);
  const src = await audio.getAttribute("src");
  const collapse = player.locator("[data-do=close]");
  await neutral(player, "Now Playing");
  await page.keyboard.press("Tab");
  await expect(collapse).toBeFocused();
  await expect(collapse).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  const open = page.locator("#mini .row");
  await expect(open).toBeFocused();
  await page.keyboard.press("Enter");
  await neutral(player, "Now Playing");
  await click("queue");
  await neutral(player, "Queue");
  await page.keyboard.press("Escape");
  await neutral(player, "Now Playing");
  for (const [action, title] of [
    ["options", "Song options"],
    ["timer", "Sleep timer"],
  ]) {
    const trigger = player.locator("[data-do=" + action + "]");
    await trigger.focus();
    await trigger.press("Enter");
    const menu = page.locator("dialog.quick");
    await neutral(menu, title);
    await page.keyboard.press("Tab");
    await expect(
      menu.getByRole("button", { name: "Back to player" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  }
  await expect(audio).toHaveAttribute("src", src);
  await expect(audio).toHaveJSProperty("paused", true);
});

test("touch opens library dialogs and nested details without selecting an action", async ({
  page,
}) => {
  const { click, choose, tool } = await seedTools(page);
  const player = page.locator("#player");
  await page.locator("[data-do=addMusic]").tap();
  await neutral(player, "Add music");
  await player.locator(".done").tap();
  await click("tools");
  await neutral(tool, "Library tools");
  await choose("Listening modes");
  await neutral(tool, "Listening modes");
  await page.keyboard.press("Escape");
  await neutral(tool, "Library tools");
  await choose("Close");
  await expect(tool).toBeHidden();
  await click("Songs");
  await click("more0");
  await neutral(player, "Song options");
  await page.getByText("Song info & edit").tap();
  await neutral(tool, "Song information");
  await choose(/Edit details/);
  await neutral(tool, "Edit details");
  await tool.locator("input[name=title]").focus();
  await expect(tool.locator("input[name=title]")).toBeFocused();
  await choose("Back");
  await neutral(tool, "Song information");
  await choose("Close");
  await expect(player).toBeVisible();
  await click("closeOptions");
  await expect(player).toBeHidden();
});

// Use real touch input so the browser can scroll, cancel, or synthesise a click.
async function touchDriver(page) {
  const driver = await page.context().newCDPSession(page);
  const touch = (type, x, y) =>
    driver.send("Input.dispatchTouchEvent", {
      type: "touch" + type,
      touchPoints: x === undefined ? [] : [{ x, y }],
    });
  async function start(target, dx, dy = 0) {
    const box = await target.boundingBox();
    const x = box.x + Math.min(24, box.width / 2),
      y = box.y + box.height / 2;
    await touch("Start", x, y);
    await touch("Move", x + dx / 2, y + dy / 2);
    await touch("Move", x + dx, y + dy);
  }
  return {
    start,
    end: () => touch("End"),
    cancel: () => touch("Cancel"),
    detach: () => driver.detach(),
  };
}
async function settled(panel) {
  await expect(panel).toBeVisible();
  await expect
    .poll(() =>
      panel.evaluate(
        (node) =>
          node.getAnimations().filter((a) => a.playState === "running").length,
      ),
    )
    .toBe(0);
}
test("right swipes follow the finger, spring back on cancel and close only the top level", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Uses Chromium's touch input driver");
  const { click, tool, choose } = await seedTools(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await click("tools");
  const touch = await touchDriver(page);
  await settled(tool);
  const title = tool.locator("h1");
  await touch.start(title, 82);
  await expect
    .poll(async () => (await tool.boundingBox()).x)
    .toBeCloseTo(82, 0);
  await touch.cancel();
  await settled(tool);
  await expect(tool).toHaveCSS("transform", "none");
  await touch.start(title, 21);
  await touch.end();
  await settled(tool);
  await expect(title).toHaveText("Library tools");
  await choose("Perfect Length");
  await settled(tool);
  await touch.start(tool.getByRole("spinbutton"), 145);
  await touch.end();
  await expect(title).toHaveText("Perfect Length");
  await touch.start(title, 165);
  await touch.end();
  await expect(title).toHaveText("Library tools");
  await settled(tool);
  await touch.start(title, 155);
  await touch.end();
  await expect(tool).toBeHidden();
  await expect(page.locator(".categories")).toBeVisible();
  await touch.detach();
});

test("a sheet over Now Playing can be swiped away without collapsing the player or changing the song", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Uses Chromium's touch input driver");
  const { click, player, audio } = await openPlayer(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const touch = await touchDriver(page);
  const before = await audio.getAttribute("src");
  for (const action of ["options", "timer"]) {
    await click(action);
    const sheet = page.locator("dialog.quick");
    await settled(sheet);
    const x = (await sheet.boundingBox()).x;
    await touch.start(
      sheet.locator(action === "timer" ? "h1" : ".song-summary"),
      140,
    );
    await expect
      .poll(async () => (await sheet.boundingBox()).x - x)
      .toBeCloseTo(140, 0);
    await expect(player).toHaveCSS("transform", "none");
    await touch.end();
    await expect(sheet).toBeHidden();
    await expect(player).toBeVisible();
    await expect(audio).toHaveAttribute("src", before);
    await expect(audio).toHaveJSProperty("paused", true);
  }
  await touch.start(player.locator(".player-heading"), 155);
  await touch.end();
  await expect(player).toBeHidden();
  await touch.detach();
});
test("Reduce Motion skips drag transforms and vertical motion keeps the tool open", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Uses Chromium's touch input driver");
  const { click, tool } = await seedTools(page);
  await click("tools");
  const touch = await touchDriver(page);
  const title = tool.locator("h1");
  await touch.start(title, 4, 100);
  await touch.end();
  await expect(tool).toBeVisible();
  await touch.start(title, 150);
  await expect(tool).toHaveCSS("transform", "none");
  await touch.end();
  await expect(tool).toBeHidden();
  await touch.detach();
});

test("reopening in the same turn as a native dialog close keeps the requested screen", async ({
  page,
}) => {
  const { player, audio } = await openPlayer(page);
  const src = await audio.getAttribute("src");
  // The browser queues the close event after the dialog restores focus.
  // Activate the returned control before that event has had a chance to run.
  await page.evaluate(() => {
    const node = document.querySelector("#player");
    node.close();
    document.querySelector("#mini .row").click();
  });
  await neutral(player, "Now Playing");
  await page.evaluate(() => {
    document.querySelector("#player").close();
    document.querySelector("[data-do=more0]").click();
  });
  await neutral(player, "Song options");
  await expect(page.locator("dialog.quick")).toHaveCount(0);
  await expect(audio).toHaveAttribute("src", src);
});
