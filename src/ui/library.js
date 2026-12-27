import { choices, change, prefs } from "../settings.js";
import { groupBy, ordered, search } from "../library/catalog.js";
import { icon, esc, btn, cover } from "./icons.js";

const $ = (s) => document.querySelector(s);
let query = "",
  observer,
  frame,
  current;
export let view = [],
  groups = [];
export const categories = [
  "Songs",
  "Albums",
  "Artists",
  "Genres",
  "Recently Added",
  "Favourites",
];
const fields = { Albums: "album", Artists: "artist", Genres: "genre" };
export const desc = (t) =>
  "<span>" + esc(t.title) + "<small>" + esc(t.artist) + "</small></span>";
const count = (n) => n.toLocaleString() + (n === 1 ? " song" : " songs");
function song(t, i) {
  const active = current === t ? ' aria-current="true"' : "";
  return (
    '<div class="between song"><button class="row" data-do="song' +
    i +
    '"' +
    active +
    ">" +
    cover(t) +
    desc(t) +
    (t.liked ? icon("Favourite", true) : "") +
    "</button>" +
    btn("more" + i, "Song options", icon("More")) +
    "</div>"
  );
}
export function markCurrent(track) {
  if (current === track) return;
  current = track;
  for (const element of document.querySelectorAll(".song .row")) {
    const i = Number(element.dataset.do.slice(4));
    if (view[i] === current) element.setAttribute("aria-current", "true");
    else element.removeAttribute("aria-current");
  }
}
// Append only visible batches. Queue actions always use the complete view.
function batches(parent, items, row, initial = 60) {
  observer?.disconnect();
  let offset = 0;
  const more = document.createElement("button");
  more.className = "load-more";
  more.textContent = "Show more";
  parent.append(more);
  function append() {
    const end = Math.min(offset ? offset + 60 : initial, items.length);
    const html = [];
    while (offset < end) {
      html.push(row(items[offset], offset));
      offset++;
    }
    more.insertAdjacentHTML("beforebegin", html.join(""));
    if (offset === items.length) {
      observer?.disconnect();
      more.remove();
    }
  }
  more.onclick = append;
  if ("IntersectionObserver" in window) {
    observer = new IntersectionObserver(
      (entries) => {
        if (more.isConnected && entries.some((e) => e.isIntersecting)) append();
      },
      { rootMargin: "400px" },
    );
    observer.observe(more);
  }
  append();
}
function home(main, tracks, recent) {
  const totals = {
    Songs: tracks.length,
    Favourites: tracks.filter((t) => t.liked).length,
  };
  for (const [title, key] of Object.entries(fields))
    totals[title] = new Set(tracks.map((t) => t[key])).size;
  const rows = categories
    .map((k) =>
      btn(
        k,
        k,
        icon(k) +
          "<span>" +
          k +
          "</span><small>" +
          (totals[k]?.toLocaleString() ?? "") +
          "</small>" +
          icon("Right"),
        'class="row"',
      ),
    )
    .join("");
  main.insertAdjacentHTML(
    "beforeend",
    '<div class="group categories">' + rows + "</div>",
  );
  if (!recent.length) return;
  const tiles = recent
    .map(
      (t, i) =>
        '<button data-do="recent' +
        i +
        '">' +
        cover(t) +
        "<span>" +
        esc(t.title) +
        "</span><small>" +
        esc(t.artist) +
        "</small></button>",
    )
    .join("");
  main.insertAdjacentHTML(
    "beforeend",
    '<h2>Recently Played</h2><div class="shelf">' + tiles + "</div>",
  );
}
function empty(main) {
  main.insertAdjacentHTML(
    "beforeend",
    '<div class="empty"><div class="disc">' +
      icon("Record") +
      "</div><h2>Add your music</h2><p>Choose a folder or import songs from Files to listen offline.</p>" +
      ($("#browse").hidden
        ? ""
        : '<button class="pill" data-do="browse">' +
          icon("Folder") +
          "Open folder</button>") +
      '<button data-do="import">Import files</button></div>',
  );
}
function collection(main, items, grid, initial) {
  groups = [...items.keys()];
  const list = document.createElement("div");
  list.className = grid ? "albums" : "collection";
  main.append(list);
  batches(
    list,
    groups,
    (name, i) => {
      const songs = items.get(name);
      const text = grid ? songs[0].artist : count(songs.length);
      return (
        '<button class="' +
        (grid ? "album" : "row") +
        '" data-do="group' +
        i +
        '">' +
        cover(songs.find((t) => t.art) || songs[0] || {}) +
        "<span>" +
        esc(name) +
        "<small>" +
        esc(text) +
        "</small></span>" +
        (grid ? "" : icon("Right")) +
        "</button>"
      );
    },
    initial,
  );
}
function toolbar(main, total, sortable, state) {
  const bar = document.createElement("div");
  bar.className = "sortbar";
  bar.innerHTML = "<small>" + count(total) + "</small>";
  main.append(bar);
  if (!sortable) return;
  const numeric = ["Date added", "File size"].includes(prefs.sort);
  const descending = numeric !== prefs.reverse;
  const label = descending ? "Descending" : "Ascending";
  bar.insertAdjacentHTML(
    "beforeend",
    "<label>" +
      esc(prefs.sort) +
      icon("Down") +
      '<select aria-label="Sort by">' +
      choices.sort
        .map(
          (k) =>
            "<option " +
            (k === prefs.sort ? "selected" : "") +
            ">" +
            k +
            "</option>",
        )
        .join("") +
      "</select></label>" +
      btn(
        "direction",
        "Order " + label + ". Reverse order",
        icon(descending ? "Descending" : "Ascending"),
      ),
  );
  bar.querySelector("select").onchange = (e) => {
    change({ sort: e.target.value, reverse: false });
    renderLibrary(state);
  };
  bar.querySelector("button").onclick = () => {
    change({ reverse: !prefs.reverse });
    renderLibrary(state);
  };
}
function results(main, items) {
  main.insertAdjacentHTML(
    "beforeend",
    '<input type="search" aria-label="Search songs" placeholder="Songs, artists, albums or genres"><div id="results"></div>',
  );
  const input = main.querySelector("input"),
    output = $("#results");
  input.value = query;
  function update() {
    view = search(items, query);
    output.replaceChildren();
    if (view.length) batches(output, view, song);
    else output.innerHTML = "<p>No matches. Try another title or artist.</p>";
  }
  input.oninput = () => {
    query = input.value;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  };
  update();
}
export function renderLibrary(state, initial = 60) {
  const { tracks, find, lists, tab, section, group, historyIds } = state;
  observer?.disconnect();
  cancelAnimationFrame(frame);
  if (!$("nav").children.length)
    $("nav").innerHTML = ["Library", "Playlists", "Search"]
      .map((k) => btn(k, k, icon(k) + k))
      .join("");
  for (const b of $("nav").children)
    b.setAttribute("aria-current", String(b.dataset.do === tab));
  const main = $("main");
  const route = JSON.stringify([tab, section, group]);
  const visible =
    main.dataset.route === route ? main.querySelectorAll(".song").length : 0;
  main.dataset.route = route;
  const heading = group || section || tab;
  const back = section
    ? btn(
        "back",
        "Back",
        icon("Back") + (group && tab === "Library" ? section : tab),
        'class="inline back"',
      )
    : "";
  const action =
    !section && tracks.length && tab !== "Search"
      ? btn(
          tab === "Library" ? "addMusic" : "new",
          tab === "Library" ? "Add music" : "New playlist",
          icon("Plus"),
          'class="circle"',
        )
      : "";
  main.innerHTML =
    back +
    '<div class="between title"><h1>' +
    esc(heading) +
    "</h1>" +
    action +
    "</div>";
  if (!tracks.length) return empty(main);
  if (tab === "Library" && !section)
    return home(main, tracks, historyIds.map(find).filter(Boolean));
  if (tab === "Search") return results(main, ordered(tracks));
  const playlists = tab === "Playlists",
    key = fields[section];
  if (playlists && !group) {
    const items = new Map([["Favourites", tracks.filter((t) => t.liked)]]);
    for (const [name, ids] of Object.entries(lists))
      items.set(name, ids.map(find).filter(Boolean));
    return collection(main, items, false, initial);
  }
  if (key && !group)
    return collection(
      main,
      groupBy(tracks, key),
      section === "Albums",
      initial,
    );
  const custom = playlists && group !== "Favourites";
  const favourites =
    (playlists && group === "Favourites") || section === "Favourites";
  const subset = favourites
    ? tracks.filter((t) => t.liked)
    : key
      ? tracks.filter((t) => t[key] === group)
      : tracks;
  view = custom
    ? lists[group].map(find).filter(Boolean)
    : ordered(subset, section);
  toolbar(
    main,
    view.length,
    !custom && !["Albums", "Recently Added"].includes(section),
    state,
  );
  if (view.length)
    main.insertAdjacentHTML(
      "beforeend",
      '<div class="bar">' +
        btn("all", "Play all", icon("Play") + "Play") +
        btn("random", "Shuffle all", icon("Shuffle") + "Shuffle") +
        "</div>",
    );
  if (custom)
    main.insertAdjacentHTML(
      "beforeend",
      btn(
        "edit",
        "Edit playlist",
        icon("Edit") + "Edit playlist",
        'class="inline"',
      ),
    );
  if (view.length) batches(main, view, song, Math.max(60, visible));
  else
    main.insertAdjacentHTML(
      "beforeend",
      "<p>Use the heart or song options to add tracks.</p>",
    );
}
