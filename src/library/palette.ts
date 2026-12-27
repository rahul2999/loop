// Group a small sample by hue. Averaging the entire image tends to turn
// complementary colours grey, especially on illustrated album covers.
export function palette(pixels: Uint8ClampedArray) {
  const bins = Array.from({ length: 12 }, () => ({
    weight: 0,
    sum: [0, 0, 0],
  }));
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2],
      alpha = pixels[i + 3];
    const high = Math.max(r, g, b),
      spread = high - Math.min(r, g, b);
    if (alpha < 128 || spread < 18) continue;
    const hue =
      high === r
        ? (g - b) / spread
        : high === g
          ? 2 + (b - r) / spread
          : 4 + (r - g) / spread;
    const bin = bins[Math.round(2 * (hue + 6)) % 12];
    const weight = spread * alpha;
    bin.weight += weight;
    bin.sum[0] += r * weight;
    bin.sum[1] += g * weight;
    bin.sum[2] += b * weight;
  }
  const [main, other] = bins.sort((a, b) => b.weight - a.weight);
  if (!main.weight) return null;
  const average = (bin: typeof main) =>
    bin.sum.map((n) => Math.round(n / bin.weight));
  const primary = average(main);
  const secondary =
    other.weight > main.weight * 0.15 ? average(other) : primary;
  // Bound the control colours for contrast on each theme, even with white
  // highlights, very dark artwork or fluorescent covers.
  return {
    "--art-primary": primary.join(" "),
    "--art-secondary": secondary.join(" "),
    "--art-on-light":
      "rgb(" + primary.map((n) => Math.round(13 + n * 0.37)).join(" ") + ")",
    "--art-on-dark":
      "rgb(" + primary.map((n) => Math.round(157 + n * 0.38)).join(" ") + ")",
  };
}
const cache = new WeakMap<Blob, ReturnType<typeof palette>>();
export function sampleCover(picture: Blob, image: HTMLImageElement) {
  if (cache.has(picture)) return cache.get(picture);
  if (!image.naturalWidth) return;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, 16, 16);
    const colours = palette(ctx.getImageData(0, 0, 16, 16).data);
    cache.set(picture, colours);
    return colours;
  } catch {
    return null;
  }
}
