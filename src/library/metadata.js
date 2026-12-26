export async function metadata(file) {
  const t = {
    title: file.name.replace(/\.[^.]+$/, ""),
    artist: "Unknown artist",
    album: "Unknown album",
    genre: "Unknown genre",
    added: Date.now(),
    id: JSON.stringify([file.name, file.size, file.lastModified]),
  };
  const header = new Uint8Array(await file.slice(0, 10).arrayBuffer());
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
    }[key];
    if (field)
      t[field] =
        new TextDecoder(
          ["windows-1252", "utf-16", "utf-16be", "utf-8"][v[0]] || "utf-8",
        )
          .decode(v.slice(1))
          .split("\0")[0]
          .trim() || t[field];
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
