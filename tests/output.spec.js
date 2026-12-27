import { test, expect } from "@playwright/test";
import { openPlayer } from "./fixtures.js";

function installPicker() {
  window.WebKitPlaybackTargetAvailabilityEvent = class {};
  window.picks = [];
  HTMLMediaElement.prototype.webkitShowPlaybackTargetPicker = function () {
    window.picks.push(this.src);
    if (window.blocked) throw new DOMException("Denied", "NotAllowedError");
  };
}
test("AirPlay stays in place throughout discovery, route changes and a track switch", async ({
  page,
}) => {
  await page.addInitScript(installPicker);
  const { click, player, audio } = await openPlayer(page);
  const button = player.locator("[data-do=route]");
  await expect(button).toHaveAccessibleName("Choose AirPlay output");
  const first = await audio.getAttribute("src");
  const initial = await button.boundingBox();
  expect(initial.width).toBeGreaterThanOrEqual(44);
  await button.tap();
  for (const availability of ["not-available", "available", "not-available"]) {
    await audio.evaluate(
      (a, availability) =>
        a.dispatchEvent(
          Object.assign(new Event("webkitplaybacktargetavailabilitychanged"), {
            availability,
          }),
        ),
      availability,
    );
    await expect(button).toBeVisible();
    expect(await button.boundingBox()).toEqual(initial);
  }
  for (const wireless of [true, false]) {
    await audio.evaluate((a, value) => {
      a.webkitCurrentPlaybackTargetIsWireless = value;
      a.dispatchEvent(
        new Event("webkitcurrentplaybacktargetiswirelesschanged"),
      );
    }, wireless);
    await expect(button).toHaveAttribute("aria-pressed", String(wireless));
    await expect(button).toHaveAccessibleName(
      wireless ? /AirPlay active/ : /Choose AirPlay/,
    );
    await expect(audio).toHaveJSProperty("paused", true);
  }
  await player.locator("[data-do=next]").click();
  await expect(audio).not.toHaveAttribute("src", first);
  await expect(audio).toHaveJSProperty("paused", false);
  const second = await audio.getAttribute("src");
  await button.tap();
  expect(await page.evaluate(() => window.picks)).toEqual([first, second]);
  await click("close");
  await page.locator("#mini .row").tap();
  await expect(button).toBeVisible();
});

test("a refused AirPlay picker leaves Now Playing open and can be retried", async ({
  page,
}) => {
  await page.addInitScript(installPicker);
  const { click, player, audio } = await openPlayer(page);
  const before = await audio.getAttribute("src");
  await page.evaluate(() => {
    window.blocked = true;
  });
  await click("route");
  await expect(player.locator(".player-toast.visible")).toContainText(
    "Control Centre",
  );
  await expect(audio).toHaveAttribute("src", before);
  await expect(audio).toHaveJSProperty("paused", true);
  await page.evaluate(() => {
    window.blocked = false;
  });
  await click("route");
  expect(await page.evaluate(() => window.picks)).toEqual([before, before]);
});
test("an iPhone without a picker still has output guidance and reachable tools at narrow widths", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgent", {
      value: "Mozilla/5.0 (iPhone; CPU iPhone OS) AppleWebKit",
    });
    Object.defineProperty(
      HTMLMediaElement.prototype,
      "webkitShowPlaybackTargetPicker",
      { value: undefined },
    );
  });
  const { player } = await openPlayer(page);
  const hint = player.getByRole("button", {
    name: "AirPlay in Control Centre",
  });
  await hint.tap();
  await expect(player.locator(".player-toast.visible")).toContainText(
    "AirPlay",
  );
  for (const [width, height] of [
    [320, 568],
    [375, 812],
    [430, 932],
  ]) {
    await page.setViewportSize({ width, height });
    const tools = await player
      .locator(".tools button")
      .evaluateAll((nodes) =>
        nodes.map((n) => n.getBoundingClientRect().toJSON()),
      );
    expect(tools).toHaveLength(3);
    for (const [index, r] of tools.entries()) {
      expect(r.width).toBeGreaterThanOrEqual(44);
      expect(r.height).toBeGreaterThanOrEqual(44);
      expect(r.top).toEqual(tools[0].top);
      expect(r.bottom).toBeLessThanOrEqual(height);
      if (index) expect(r.left).toBeGreaterThan(tools[index - 1].right);
    }
  }
});
test("a desktop browser without AirPlay has no unusable route button", async ({
  page,
}) => {
  const { player } = await openPlayer(page);
  await expect(player.locator("[data-do=route]")).toHaveCount(0);
  await expect(player.locator(".tools button")).toHaveCount(2);
});
