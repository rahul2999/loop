import { compare } from "../settings.js";
import { icon, esc, btn, cover } from "./icons.js";
const $ = (s) => document.querySelector(s);
let query = "",
  view = [];
const desc = (t) =>
  "<span>" + esc(t.title) + "<small>" + esc(t.artist) + "</small></span>";
const song = (t, i) =>
  '<div class="between"><button class="row" data-do="song' +
  i +
  '">' +
  cover(t) +
  desc(t) +
  "</button>" +
  btn("more" + i, "Song options", icon("More")) +
  "</div>";
const categories = ["Songs", "Albums", "Artists", "Genres", "Recently Added"];
let groups = [];
function renderLibrary({
  tracks,
  find,
  lists,
  tab,
  section,
  group,
  historyIds,
}) {
  if (!$("nav").children.length)
    $("nav").innerHTML = ["Library", "Playlists", "Search"]
      .map((k) => btn(k, k, icon(k) + k, 'aria-current="' + (tab === k) + '"'))
      .join("");
  for (const button of $("nav").children)
    button.setAttribute("aria-current", String(button.dataset.do === tab));
  const main = $("main");
  main.innerHTML =
    (section ? btn("back", "Back", "‹ Back") : "") +
    "<h1>" +
    esc(group || section || tab) +
    "</h1>";
  if (!tracks.length) {
    main.innerHTML +=
      '<div class="empty">' +
      '<div class="disc">' +
      icon("Record") +
      "</div><h2>Add your music</h2><p>Open a folder for this session or keep offline copies in Loop.</p>" +
      ($("#browse").hidden
        ? ""
        : '<button class="pill" data-do="browse">' +
          icon("Folder") +
          "Open folder</button>") +
      '<button data-do="import">Import files</button></div>';
    return;
  }
  if (tab === "Library" && !section) {
    const recent = historyIds.map(find).filter(Boolean);
    main.innerHTML +=
      '<div class="group">' +
      categories
        .map((k) =>
          btn(
            k,
            k,
            icon(k) + "<span>" + k + "</span>" + icon("Right"),
            'class="row"',
          ),
        )
        .join("") +
      "</div>" +
      (recent.length
        ? '<h2>Recently Played</h2><div class="shelf">' +
          recent
            .map(
              (t, i) =>
                '<button data-do="recent' +
                i +
                '">' +
                cover(t) +
                esc(t.title) +
                "<small>" +
                esc(t.artist) +
                "</small></button>",
            )
            .join("") +
          "</div>"
        : "");
    return;
  }
  if (tab === "Search") {
    main.innerHTML +=
      '<input type="search" aria-label="Search songs" placeholder="Songs, artists or albums"><div id="results"></div>';
    const input = $("input[type=search]");
    input.value = query;
    input.oninput = () => {
      query = input.value;
      view = tracks.filter((t) =>
        [t.title, t.artist, t.album]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
      );
      $("#results").innerHTML = view.map(song).join("") || "<p>No matches</p>";
    };
    input.oninput();
    return;
  }
  const key = { Albums: "album", Artists: "artist", Genres: "genre" }[section];
  if ((key || tab === "Playlists") && !group) {
    const pl = tab === "Playlists";
    groups = pl
      ? ["Favourites", ...Object.keys(lists)]
      : [...new Set(tracks.map((t) => t[key]))].sort();
    if (pl)
      main.innerHTML += btn(
        "new",
        "New playlist",
        icon("Plus") + "New playlist",
        'class="inline"',
      );
    main.innerHTML += groups
      .map((g, i) => {
        const items = pl
          ? g === "Favourites"
            ? tracks.filter((t) => t.liked)
            : lists[g].map(find).filter(Boolean)
          : tracks.filter((t) => t[key] === g);
        return (
          '<button class="row" data-do="group' +
          i +
          '">' +
          cover(items[0] || {}) +
          "<span>" +
          esc(g) +
          "<small>" +
          items.length +
          " songs</small></span>›</button>"
        );
      })
      .join("");
    return;
  }
  view = group
    ? key
      ? tracks.filter((t) => t[key] === group)
      : group === "Favourites"
        ? tracks.filter((t) => t.liked)
        : lists[group].map(find).filter(Boolean)
    : [...tracks].sort((a, b) =>
        section === "Recently Added" ? b.added - a.added : compare(a, b),
      );
  if (view.length)
    main.innerHTML +=
      '<div class="bar">' +
      btn("all", "Play all", icon("Play") + "Play") +
      btn("random", "Shuffle all", icon("Shuffle") + "Shuffle") +
      "</div>";
  if (tab === "Playlists" && group !== "Favourites")
    main.innerHTML += btn(
      "edit",
      "Edit playlist",
      icon("Edit") + "Edit playlist",
      'class="inline"',
    );
  main.innerHTML +=
    view.map(song).join("") ||
    "<p>Use the heart or song options to add tracks.</p>";
}

export { renderLibrary, groups, view, categories, desc };
