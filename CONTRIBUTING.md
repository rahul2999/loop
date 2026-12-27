# Contributing

Start with the [design](docs/design.md) and [roadmap](docs/feature-roadmap.md). Use Node.js 24 and run `npm ci` in a Git checkout. After changes run the following checks.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

You can also set `CHROME_BIN` to an existing Chrome executable and skip the browser download. Run `npm run format` for Biome formatting. Use the [local server](README.md#development) for manual checks. Keep the library database, local preferences and backup formats compatible with existing listeners. Review [playback and energy checks](docs/playback.md) before changing the player.

Test with short synthetic files and record your browser and operating system.

Keep changes focused. Check relative links in the GitHub preview and run `git diff --check` before staging or `git diff --cached --check` afterwards. Describe what changed and which checks you ran. Use fictional metadata and original test material. Remove private information from screenshots and logs.
