export async function metadata(file) {
  const t = {
    size: file.size,
    modified: file.lastModified,
    title: file.name.replace(/\.[^.]+$/, ""),
    artist: "Unknown artist",
    album: "Unknown album",
    genre: "Unknown genre",
    added: Date.now(),
    id: JSON.stringify([file.name, file.size, file.lastModified]),
  };
  const header = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  if (String.fromCharCode(...header.slice(4, 8)) === "ftyp")
    return mp4(file, t);
  if (
    header.length < 10 ||
    header[0] !== 73 ||
    header[1] !== 68 ||
    header[2] !== 51
  )
    return t;
  const end = Math.min(
    2097152,
    10 + header.slice(6).reduce((n, b) => n * 128 + (b & 127), 0),
  );
  const b = new Uint8Array(await file.slice(0, end).arrayBuffer());
  const str = (a) => new TextDecoder().decode(a);
  if (str(b.slice(0, 3)) !== "ID3" || ![3, 4].includes(b[3])) return t;
  const size = (i, m) => b.slice(i, i + 4).reduce((s, n) => s * m + n, 0);
  for (let i = 10; i < Math.min(b.length - 10, 10 + size(6, 128)); ) {
    const key = str(b.slice(i, i + 4)),
      len = size(i + 4, b[3] === 4 ? 128 : 256);
    if (!len || i + 10 + len > b.length) break;
    const v = b.subarray(i + 10, i + 10 + len);
    i += 10 + len;
    const field = {
      TIT2: "title",
      TPE1: "artist",
      TALB: "album",
      TCON: "genre",
      TRCK: "number",
      TPOS: "disc",
    }[key];
    if (typeof field === "string")
      t[field] =
        new TextDecoder(
          ["windows-1252", "utf-16", "utf-16be", "utf-8"][v[0]] || "utf-8",
        )
          .decode(v.slice(1))
          .split("\0")[0]
          .trim() || t[field];
    if (field === "disc" || field === "number")
      t[field] = parseInt(t[field], 10) || null;
    if (key === "APIC") {
      const end = v.indexOf(0, 1),
        mime = str(v.slice(1, end));
      const start = v.indexOf(0, end + 2) + 1;
      if (start > end + 2 && ["image/jpeg", "image/png"].includes(mime))
        t.picture = new Blob([v.slice(start)], { type: mime });
    }
  }
  return t;
}

// Skip mdat by offset, including for files with a trailing moov. Bound both
// the number of boxes and the data read from untrusted metadata.
async function mp4(file, t) {
  let budget = 512,
    remaining = 2097152;
  const fields = {
    "©nam": "title",
    "©ART": "artist",
    "©alb": "album",
    "©gen": "genre",
    trkn: "number",
    disk: "disc",
  };
  async function walk(start, end, path) {
    for (let i = start; i + 8 <= end && --budget > 0; ) {
      const h = new DataView(await file.slice(i, i + 16).arrayBuffer());
      const key = String.fromCharCode(...new Uint8Array(h.buffer, 4, 4));
      let size = h.getUint32(0),
        body = i + 8;
      if (size === 1 && h.byteLength === 16) {
        size = Number(h.getBigUint64(8));
        body += 8;
      }
      const next = i + (size || end - i);
      if (next < body || next > end) return;
      if (path === "ilst" && (Object.hasOwn(fields, key) || key === "covr"))
        await walk(body, next, key);
      else if (
        key === "data" &&
        next - body > 8 &&
        next - body - 8 <= remaining
      ) {
        const v = file.slice(body + 8, next);
        remaining -= v.size;
        if (path === "covr") {
          const format = new DataView(
            await file.slice(body, body + 4).arrayBuffer(),
          ).getUint32(0);
          if (format === 13 || format === 14)
            t.picture = v.slice(
              0,
              v.size,
              format === 13 ? "image/jpeg" : "image/png",
            );
        } else if ((path === "trkn" || path === "disk") && v.size >= 4) {
          t[fields[path]] = new DataView(
            await v.slice(0, 4).arrayBuffer(),
          ).getUint16(2);
        } else if (
          Object.hasOwn(fields, path) &&
          v.size < 65536 &&
          path !== "trkn" &&
          path !== "disk"
        )
          t[fields[path]] =
            (await v.text()).replaceAll("\0", "").trim() || t[fields[path]];
      } else if (
        (path === "" && key === "moov") ||
        (path === "moov" && key === "udta") ||
        (["moov", "udta"].includes(path) && key === "meta") ||
        (path === "meta" && key === "ilst")
      ) {
        await walk(body + (key === "meta" ? 4 : 0), next, key);
      }
      i = next;
    }
  }
  await walk(0, file.size, "");
  return t;
}
