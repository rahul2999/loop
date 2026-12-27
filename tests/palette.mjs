import assert from "node:assert/strict";
import test from "node:test";
import { palette, sampleCover } from "../src/library/palette.ts";
import { validate } from "../src/settings.ts";

test("adaptive colours ignore greys and transparent pixels and bound light and dark controls", () => {
  const neutral = [121, 122, 120, 255, 255, 0, 0, 12];
  assert.equal(palette(new Uint8ClampedArray(neutral)), null);
  const red = [255, 0, 0, 255];
  const result = palette(
    new Uint8ClampedArray([...neutral, ...red, ...red, 0, 0, 255, 255]),
  );
  assert.equal(result["--art-primary"], "255 0 0");
  assert.equal(result["--art-secondary"], "0 0 255");
  assert.equal(result["--art-on-light"], "rgb(107 13 13)");
  assert.equal(result["--art-on-dark"], "rgb(254 157 157)");
  assert.equal(sampleCover(new Blob(), { naturalWidth: 0 }), undefined);
});

test("migrated artwork preferences and new switches remain independent", () => {
  const legacy = validate({ tint: false });
  assert.equal(legacy.tint, false);
  assert.equal(legacy.interactiveArt, true);
  assert.equal(legacy.importSummaries, true);
  const next = validate({
    tint: true,
    interactiveArt: false,
    importSummaries: false,
  });
  assert.equal(next.tint, true);
  assert.equal(next.interactiveArt, false);
  assert.equal(next.importSummaries, false);
});
