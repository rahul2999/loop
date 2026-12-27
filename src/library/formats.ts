// File providers often send empty or generic MIME types. Keep original files intact.
const types: Record<string, string> = {
  mp3: "audio/mpeg",
  mp2: "audio/mpeg",
  mp1: "audio/mpeg",
  mpa: "audio/mpeg",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  m4a: "audio/mp4",
  m4b: "audio/mp4",
  m4r: "audio/mp4",
  mp4a: "audio/mp4",
  alac: "audio/mp4",
  aac: "audio/aac",
  adts: "audio/aac",
  ac3: "audio/ac3",
  eac3: "audio/eac3",
  wav: "audio/wav",
  wave: "audio/wav",
  aiff: "audio/aiff",
  aif: "audio/aiff",
  aifc: "audio/aiff",
  flac: "audio/flac",
  caf: "audio/x-caf",
  oga: "audio/ogg",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  webm: "audio/webm",
  weba: "audio/webm",
  mka: "audio/x-matroska",
  mkv: "video/x-matroska",
  "3gp": "audio/3gpp",
  "3g2": "audio/3gpp2",
  amr: "audio/amr",
  wma: "audio/x-ms-wma",
  au: "audio/basic",
};
export const accept = [
  "audio/*",
  ...Object.keys(types).map((k) => "." + k),
].join(",");
type Source = { name?: string; type?: string };
function type(file: Source) {
  const ext = file.name?.split(".").pop()?.toLowerCase();
  return ext && Object.hasOwn(types, ext) ? types[ext] : null;
}
export function isAudio(file: Source) {
  return !!type(file) || /^audio\//i.test(file.type || "");
}
export async function playable(file: Blob & Source) {
  const mime = type(file);
  if (mime === "audio/aiff" && file.size <= 128 * 1024 * 1024) {
    const converted = await aiffToWave(file);
    if (converted) return converted;
  }
  return mime && mime !== file.type ? file.slice(0, file.size, mime) : file;
}
// Convert integer PCM AIFF / AIFF-C without resampling. Read chunks in small
// slices so we never need a second large contiguous buffer on mobile.
async function aiffToWave(file: Blob) {
  const read = async (start: number, n: number) =>
    new DataView(await file.slice(start, start + n).arrayBuffer());
  const tag = (v: DataView, i: number) =>
    String.fromCharCode(...new Uint8Array(v.buffer, i, 4));
  if (file.size < 12) return;
  const header = await read(0, 12),
    kind = tag(header, 8);
  if (tag(header, 0) !== "FORM" || !["AIFF", "AIFC"].includes(kind)) return;
  let channels,
    rate,
    bits,
    frames,
    offset,
    end,
    little = false;
  for (let i = 12, count = 0; i + 8 <= file.size && count++ < 256; ) {
    const chunk = await read(i, 8),
      id = tag(chunk, 0),
      len = chunk.getUint32(4);
    i += 8;
    if (i + len > file.size) return;
    if (id === "COMM" && len >= (kind === "AIFF" ? 18 : 22)) {
      const c = await read(i, Math.min(len, 22));
      channels = c.getUint16(0);
      frames = c.getUint32(2);
      bits = c.getUint16(6);
      rate = Math.round(c.getUint32(10) * 2 ** (c.getUint16(8) - 16383 - 31));
      if (kind === "AIFC") {
        const codec = tag(c, 18);
        if (!["NONE", "twos", "sowt"].includes(codec)) return;
        little = codec === "sowt";
      }
    }
    if (id === "SSND" && len >= 8) {
      offset = i + 8 + (await read(i, 4)).getUint32(0);
      end = i + len;
    }
    if (offset && channels) break;
    i += len + (len % 2);
  }
  if (
    !offset ||
    !channels ||
    channels > 8 ||
    !frames ||
    !rate ||
    !bits ||
    !end ||
    !(rate >= 1000 && rate <= 384000) ||
    ![8, 16, 24, 32].includes(bits)
  )
    return;
  const width = bits / 8,
    length = frames * channels * width;
  if (offset + length > end) return;
  const h = new DataView(new ArrayBuffer(44));
  h.setUint32(0, 0x52494646);
  h.setUint32(4, 36 + length + (length % 2), true);
  h.setUint32(8, 0x57415645);
  h.setUint32(12, 0x666d7420);
  h.setUint32(16, 16, true);
  h.setUint16(20, 1, true);
  h.setUint16(22, channels, true);
  h.setUint32(24, rate, true);
  h.setUint32(28, rate * channels * width, true);
  h.setUint16(32, channels * width, true);
  h.setUint16(34, bits, true);
  h.setUint32(36, 0x64617461);
  h.setUint32(40, length, true);
  const parts: BlobPart[] = [h],
    stride = 262144 * width;
  for (let i = 0; i < length; i += stride) {
    const bytes = new Uint8Array(
      (await read(offset + i, Math.min(length - i, stride))).buffer,
    );
    if (width === 1) for (let j = 0; j < bytes.length; j++) bytes[j] ^= 128;
    else if (!little)
      for (let j = 0; j < bytes.length; j += width)
        bytes.subarray(j, j + width).reverse();
    parts.push(new Blob([bytes]));
  }
  if (length % 2) parts.push(new Uint8Array(1));
  return new Blob(parts, { type: "audio/wav" });
}
