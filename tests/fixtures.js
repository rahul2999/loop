import { expect } from "@playwright/test";

// Generate only silent PCM in memory. No music or user files are needed.
export function prepareAudio() {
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

export async function seedTools(page) {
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

export async function openPlayer(page) {
  const library = await seedTools(page);
  await library.click("Songs");
  await library.click("song0");
  const audio = page.locator("audio");
  await expect(audio).toHaveJSProperty("paused", false);
  await audio.evaluate((el) => el.pause());
  await page.locator("#mini .row").tap();
  const player = page.locator("#player");
  await expect(player).toBeVisible();
  return { ...library, audio, player };
}
