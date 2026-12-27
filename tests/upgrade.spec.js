import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

test("checking and declining never switches the installed version, even after closing all tabs", async ({
  page,
  context,
}, info) => {
  const next = "b".repeat(40);
  const folder = info.outputPath("next");
  execFileSync(process.execPath, [
    "--input-type=module",
    "-e",
    "import {build} from './scripts/build.mjs';await build('" +
      next +
      "','2026-12-28T01:02:03Z'," +
      JSON.stringify(folder) +
      ")",
  ]);
  let root = "dist",
    broken = false,
    downloads = 0;
  const server = createServer((req, res) => {
    const path =
      new URL(req.url, "http://localhost").pathname.slice(6) || "index.html";
    const file = join(root, path);
    if (
      !req.url.startsWith("/loop/") ||
      path.includes("..") ||
      !existsSync(file)
    ) {
      res.writeHead(404).end();
      return;
    }
    if (path.startsWith("releases/")) downloads++;
    const type =
      {
        js: "text/javascript",
        css: "text/css",
        html: "text/html",
        png: "image/png",
      }[path.split(".").pop()] || "application/json";
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", "no-store");
    res.end(broken && path.endsWith(".css") ? "truncated" : readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/loop/";
  const about = async () => {
    await page.goto(url);
    await expect(page.locator("#offline")).toContainText("ready offline");
    await page.locator("#menu").click();
    await page.locator('[data-section="6"]').click();
  };
  const version = () => page.locator("html").getAttribute("data-loop-version");
  try {
    await about();
    const initial = await version();
    root = folder;
    downloads = 0;
    await page.locator("#check").click();
    await expect(page.locator("#update")).toContainText(next.slice(0, 8));
    await page.locator("#later").click();
    await page.close();
    page = await context.newPage();
    await about();
    expect(await version()).toBe(initial);
    expect(downloads).toBe(0);
    broken = true;
    await page.locator("#check").click();
    await page.locator("#install").click();
    await expect(page.locator("#release-title")).toContainText("incomplete");
    broken = false;
    await context.setOffline(true);
    await about();
    expect(await version()).toBe(initial);
    await context.setOffline(false);
    await page.locator("#check").click();
    await page.locator("#install").click();
    await expect(page.locator("#restart")).toBeVisible();
    expect(await version()).toBe(initial);
    await context.setOffline(true);
    await page.locator("#restart").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-loop-version",
      next,
    );
    await expect(page.locator("#offline")).toContainText("ready offline");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
