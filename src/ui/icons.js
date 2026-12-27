const paths = {
  AirPlay:
    "M3 10a9 9 0 1 1 16.2 5.4M3 10q0 3 1.8 5.4M8 13a5 5 0 1 1 8 0M12 14l-6 7h12Z",
  Ascending: "M4 7l4-4 4 4M8 3v18M14 7h2m-2 5h5m-5 5h7",
  Descending: "M4 17l4 4 4-4M8 3v18M14 7h7m-7 5h5m-5 5h2",
  Favourites: "M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z",
  Settings:
    "M10 2h4l.6 2.6 2 .9 2.3-1.3 2.5 3.6-1.9 2 .3 2.2 1.9 1.8-1.8 4-2.7-.4-1.7 1.4-.3 2.8H9l-.5-2.8-1.8-1.4-2.7.4-1.8-4 2-1.8.3-2.2-1.9-2 2.5-3.6 2.3 1.3 2-.9ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0",
  Appearance: "M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Zm0 4v12a6 6 0 0 0 0-12Z",
  Sound: "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",
  Controls:
    "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0M17 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0",
  Timer: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",
  Up: "M6 15l6-6 6 6",
  Down: "M6 9l6 6 6-6",
  Remove: "M6 6l12 12M6 18 18 6",
  Edit: "M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4",
  Plus: "M5 12h14M12 5v14",
  Mark: "M12 12C8 5 2 5 2 12S8 19 12 12 22 5 22 12 16 19 12 12Z",
  Folder: "M2 7V5q0-1 1-1h6l2 2h9q2 0 2 2v10q0 2-2 2H4q-2 0-2-2ZM2 9h20",
  More: "M5 12h.3m6.5 0h.3m6.5 0h.3",
  Right: "M9 6l6 6-6 6",
  Queue: "M3 6h18M3 12h18M3 18h10",
  Record:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 12q0-5 5-7M19 12q0 5-5 7",
  Library: "M3 4h3v16H3zM10 4v16M14 5l3-1 5 15-3 1z",
  Playlists:
    "M3 5h12M3 10h9M3 15h6M18 17V6l4 2M18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  Search: "M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  Songs:
    "M10 17V5l10-2v12M10 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  Albums:
    "M5 6h14q2 0 2 2v11q0 2-2 2H5q-2 0-2-2V8q0-2 2-2M6 2h12M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  Artists: "M4 21v-2q0-5 8-5t8 5v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  Genres: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  "Recently Added": "M12 2v14m-6-6 6 6 6-6M4 21h16",
  Play: "M6 4.6Q6 2.6 7.8 3.6L20.4 10.8Q22.4 12 20.4 13.2L7.8 20.4Q6 21.4 6 19.4Z",
  Pause:
    "M4.8 4.5Q4.8 3.5 5.8 3.5H8.5Q9.5 3.5 9.5 4.5V19.5Q9.5 20.5 8.5 20.5H5.8Q4.8 20.5 4.8 19.5ZM14.5 4.5Q14.5 3.5 15.5 3.5H18.2Q19.2 3.5 19.2 4.5V19.5Q19.2 20.5 18.2 20.5H15.5Q14.5 20.5 14.5 19.5Z",
  Next: "M2 5Q2 3.5 3.4 4.3L13.8 11Q15.3 12 13.8 13L3.4 19.7Q2 20.5 2 19ZM18 5Q18 4 19 4H20Q21 4 21 5V19Q21 20 20 20H19Q18 20 18 19Z",
  Previous:
    "M22 5Q22 3.5 20.6 4.3L10.2 11Q8.7 12 10.2 13L20.6 19.7Q22 20.5 22 19ZM6 5Q6 4 5 4H4Q3 4 3 5V19Q3 20 4 20H5Q6 20 6 19Z",
  Back: "M15 5l-7 7 7 7",
  Check: "M5 12l4 4L19 6",
  Collapse: "M3 8l9 9 9-9",
  Favourite: "M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z",
  Shuffle:
    "M3 5h3c6 0 6 14 12 14h3m-3-3 3 3-3 3M3 19h3q2 0 4-4M14 9q2-4 4-4h3m-3-3 3 3-3 3",
  Repeat: "M3 11V9q0-4 4-4h13m-3-3 3 3-3 3M21 13v2q0 4-4 4H4m3-3-3 3 3 3",
};
const icon = (k, fill = false) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="' +
  (k === "More"
    ? 3.4
    : ["Play", "Pause", "Next", "Previous"].includes(k)
      ? 1
      : 1.85) +
  '" stroke-linejoin="round" stroke-linecap="round" fill="' +
  (fill || ["Play", "Pause", "Next", "Previous"].includes(k)
    ? "currentColor"
    : "none") +
  '"><path d="' +
  paths[k] +
  '"/></svg>';
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function coverContent(t, cls) {
  const source = t.coverSource || t;
  if (!source.art) return icon("Record");
  const loading = cls ? "eager" : "lazy";
  return (
    '<img loading="' +
    loading +
    '" decoding="async" width="100" height="100" alt="" src="' +
    source.art +
    '">'
  );
}
const cover = (t, cls = "") =>
  '<div class="cover ' +
  cls +
  '" data-cover="' +
  (t.coverKey || 0) +
  '">' +
  coverContent(t, cls) +
  "</div>";
const btn = (action, label, html = icon(label), attrs = "") =>
  '<button data-do="' +
  action +
  '" aria-label="' +
  label +
  '" ' +
  attrs +
  ">" +
  html +
  "</button>";

export { icon, esc, cover, btn };
