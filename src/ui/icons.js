const paths = {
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
  Play: "M6 3v18l15-9z",
  Pause: "M5 4h4v16H5zM15 4h4v16h-4z",
  Next: "M4 5v14l12-7zM19 5v14",
  Previous: "M20 5v14L8 12zM5 5v14",
  Collapse: "M3 8l9 9 9-9",
  Favourite: "M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z",
  Shuffle:
    "M3 5h3c6 0 6 14 12 14h3m-3-3 3 3-3 3M3 19h3q2 0 4-4M14 9q2-4 4-4h3m-3-3 3 3-3 3",
  Repeat: "M3 10V6h17l-3-3m3 3-3 3M21 14v4H4l3 3m-3-3 3-3",
};
const icon = (k, fill = false) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="' +
  (k === "More" ? 3.4 : 1.75) +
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
const cover = (t, cls = "") =>
  '<div class="cover ' +
  cls +
  '">' +
  (t.art ? '<img alt="" src="' + t.art + '">' : icon("Record")) +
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
