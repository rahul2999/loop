import { gestures } from "./ui/gestures.js";
import { enter, dismiss, pulse, trackMotion } from "./ui/motion.js";
import { connectCovers } from "./ui/covers.js";
import { storage } from "./ui/storage.js";
import { backups } from "./ui/backups.js";
import { prefs } from "./settings.js";
import { settings } from "./ui/settings.js";
import { imports } from "./ui/imports.js";
import { Catalog } from "./library/catalog.js";
import { createPlayer } from "./player/controller.js";
import { paint as draw, controls, time } from "./ui/player.js";
import {
  renderLibrary,
  groups,
  view,
  categories,
  desc,
  markCurrent,
} from "./ui/library.js";
import { icon, esc, cover, btn } from "./ui/icons.js";
import { requestDB, read, write } from "./library/database.js";
const catalog = new Catalog();
const { find, sources } = catalog;
let favourites = new Set();
const $ = (s) => document.querySelector(s),
  audio = $("audio"),
  player = $("#player");
const notice = (s) => ($("#notice").textContent = s);
let tab = "Library",
  section = "",
  group = "",
  historyIds = [],
  lists = {};
function save() {
  write([
    ["state", 0, { lists, historyIds, favourites: [...favourites] }],
  ]).catch(() => notice("Could not save changes. Check available storage."));
}
requestDB.onerror = () =>
  notice("Local storage unavailable. Try reopening Loop.");
requestDB.onsuccess = async () => {
  const db = requestDB.result;
  const state = await read("state", 0);
  if (state) ({ lists, historyIds } = state);
  const r = db.transaction("tracks").objectStore("tracks").getAll();
  r.onerror = () => notice("Could not load your saved music.");
  r.onsuccess = async () => {
    favourites = new Set(
      state?.favourites ?? r.result.filter((t) => t.liked).map((t) => t.id),
    );
    for (const record of r.result)
      catalog.put({ ...record, liked: favourites.has(record.id) });
    render();
    $("#menu").disabled = false;
    upgradeArtwork();
    await importer.reconnect();
    await engine.restore(find);
  };
};
$("header strong").insertAdjacentHTML("afterbegin", icon("Mark"));
const main = $("main"),
  historyStack = [];
function render(initial = 60) {
  renderLibrary(
    {
      tracks: catalog.items,
      find,
      lists,
      tab,
      section,
      group,
      historyIds: prefs.history ? historyIds : [],
    },
    initial,
  );
}
function push(nextSection, nextGroup = "") {
  historyStack.push({
    section,
    group,
    y: scrollY,
    rows: main.querySelectorAll("[data-do^=group]").length,
  });
  section = nextSection;
  group = nextGroup;
  render();
  scrollTo(0, 0);
  enter(main);
}
function back() {
  if (!section) return;
  const previous = historyStack.pop();
  section = previous?.section || "";
  group = previous?.group || "";
  render(Math.max(60, previous?.rows || 0));
  scrollTo(0, previous?.y || 0);
  enter(main, "back");
}
function switchTab(next) {
  const changed = tab !== next;
  historyStack.length = 0;
  tab = next;
  section = group = "";
  render();
  scrollTo(0, 0);
  if (changed) enter(main, "tab");
}

const engine = createPlayer({
  audio,
  sources,
  onTime: time,
  onChange: paint,
  onError: (message) => {
    player.close();
    notice(message);
  },
  onPlay: (t) => {
    if (!prefs.history || historyIds[0] === t.id) return;
    historyIds = [t.id, ...historyIds.filter((id) => id !== t.id)].slice(0, 20);
    save();
    if (tab === "Library" && !section) render();
  },
});
const q = engine.queue;
const upgradeArtwork = connectCovers(catalog, engine);
let lastTrack, lastIndex;
function paint() {
  const changed = lastTrack && q.track && lastTrack !== q.track;
  const direction = q.index < lastIndex ? -1 : 1;
  lastIndex = q.index;
  lastTrack = q.track;
  draw(engine);
  markCurrent(q.track);
  if (changed && player.open && player.dataset.mode === "playing")
    trackMotion($(".hero"), $(".info"), direction);
}
let toastTimer;
function toast(message) {
  const box = $("#toast");
  box.textContent = message;
  box.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("visible"), 2100);
}
const snapshot = () => ({
  version: 1,
  settings: { ...prefs },
  historyIds: prefs.history ? historyIds : [],
  playlists: Object.entries(lists).map(([name, tracks]) => ({ name, tracks })),
  favourites: [...favourites],
});
const { busy, stats, remove, refresh } = storage({
  engine,
  catalog,
  notice,
  render,
  paint,
  reset() {
    historyStack.length = 0;
    section = group = "";
  },
});
const importer = imports({
  engine,
  catalog,
  busy,
  notice,
  render,
  snapshot,
  liked: (id) => favourites.has(id),
});
backups({
  engine,
  notice,
  busy,
  items: () => catalog.items,
  snapshot,
  resolve: (t) => sources.get(t.id) || read("audio", t.id),
  async add(t, file) {
    const old = find(t.id);
    if (old && !sources.has(t.id)) return false;
    await write([
      ["tracks", t.id, t],
      ["audio", t.id, file],
    ]);
    catalog.put({ ...t, liked: favourites.has(t.id) });
    return true;
  },
  apply(merged, recent, queue, added) {
    if (!merged) {
      render();
      return;
    }
    lists = merged.lists;
    merged.favourites.forEach((id) => favourites.add(id));
    catalog.items.forEach((t) => (t.liked = favourites.has(t.id)));
    if (recent && prefs.history)
      historyIds = [...new Set([...historyIds, ...recent])].slice(0, 20);
    if (queue && !engine.queue.track && engine.queue.restore(queue, find))
      engine.load(false, prefs.remember ? queue.position : 0);
    save();
    render();
    paint();
    const missing = new Set(
      [...favourites, ...Object.values(lists).flat()].filter((id) => !find(id)),
    );
    notice(
      added +
        " imported · Playlists merged · " +
        missing.size +
        " tracks unavailable.",
    );
  },
});
function sheetHeader(extra = "") {
  return (
    '<form method="dialog" class="top sheet-top">' +
    extra +
    '<button type="submit" class="done">Done</button></form>'
  );
}
let selected,
  fromPlayer = false;
function playerBack(swiped = false) {
  if (!player.open) return;
  const mode = player.dataset.mode;
  if (
    mode === "queue" ||
    mode === "timer" ||
    (mode === "options" && fromPlayer)
  )
    show("playing");
  else if (swiped) player.close();
  else dismiss(player);
}
player.oncancel = (e) => {
  e.preventDefault();
  playerBack();
};
function show(mode, html = "") {
  const previous = player.open ? player.dataset.mode : null;
  if (mode === "options") fromPlayer = previous === "playing";
  player.dataset.mode = mode;
  player.innerHTML = html;
  if (!player.open) player.showModal();
  player.scrollTop = 0;
  paint();
  if (previous !== mode) {
    const effect = previous
      ? mode === "playing"
        ? "back"
        : "forward"
      : mode === "playing"
        ? "expand"
        : "sheet";
    enter(player, effect);
  }
}
function createList() {
  const name = prompt("Playlist name")?.trim();
  if (!name || name in lists || name === "Favourites") return;
  lists[name] = [];
  save();
  render();
  return name;
}
function like(t) {
  t.liked = !t.liked;
  if (t.liked) favourites.add(t.id);
  else favourites.delete(t.id);
  save();
  render();
  paint();
}
document.onclick = (e) => {
  const a = e.target.closest("button")?.dataset.do;
  if (!a) return;
  const i = Number(a.match(/\d+$/)?.[0]);
  if (["Library", "Playlists", "Search"].includes(a)) return switchTab(a);
  if (categories.includes(a)) return push(a);
  if (a.startsWith("group")) return push(section || "Playlists", groups[i]);
  if (a === "back") return back();

  if (a.startsWith("song") || a.startsWith("recent")) {
    engine.start(
      a.startsWith("song") ? view : historyIds.map(find).filter(Boolean),
      i,
    );
    return;
  }
  if (a.startsWith("more") || a === "options") {
    selected = a === "options" ? q.track : view[i];
    const details = [
      selected.artist,
      selected.album,
      selected.genre,
      selected.number ? "Track " + selected.number : "",
      selected.size ? (selected.size / 1048576).toFixed(1) + " MB" : "",
      sources.has(selected.id) ? "Linked folder" : "Offline copy",
    ]
      .filter(Boolean)
      .map(esc)
      .join(" · ");
    const option = (action, title) => btn(action, title, title, 'class="row"');
    show(
      "options",
      btn(
        "close",
        a === "options" ? "Back to player" : "Close",
        a === "options" ? "‹ Now Playing" : "‹ Close",
      ) +
        "<h2>" +
        esc(selected.title) +
        "</h2><p>" +
        details +
        '</p><div class="group">' +
        option(
          "like",
          selected.liked ? "Remove from Favourites" : "Add to Favourites",
        ) +
        (q.track
          ? option("insert", "Play Next") + option("append", "Add to Queue")
          : "") +
        "</div><h2>Add to playlist</h2>" +
        Object.keys(lists)
          .map((k, j) =>
            btn("list" + j, "Add to playlist", esc(k), 'class="row"'),
          )
          .join("") +
        btn("create", "New playlist", "+ New playlist"),
    );
    return;
  }
  if (a.startsWith("list") || a === "create") {
    const k = a === "create" ? createList() : Object.keys(lists)[i];
    if (k && !lists[k].includes(selected.id)) {
      lists[k].push(selected.id);
      save();
      render();
      toast("Added to " + k);
    } else if (k) toast("Already in " + k);
    player.close();
    return;
  }
  if (a.startsWith("jump")) {
    q.index = i;
    engine.load();
    show("playing");
    return;
  }
  if (a.startsWith("sleep")) {
    engine.sleep(a === "sleepEnd" ? -1 : i);
    show("playing");
    return;
  }
  const edit = a.match(/^(up|down|remove)\d+$/)?.[1];
  if (edit) {
    if (player.dataset.mode === "edit") {
      const ids = lists[group];
      if (edit === "remove") ids.splice(i, 1);
      else {
        const other = i + (edit === "up" ? -1 : 1);
        if (other < 0 || other >= ids.length) return;
        [ids[other], ids[i]] = [ids[i], ids[other]];
      }
      save();
      render();
      editPlaylist();
    } else {
      q.edit(edit, i);
      engine.save();
      paint();
    }
    return;
  }
  switch (a) {
    case "all":
    case "random":
      engine.start(view, 0, a === "random");
      break;
    case "addMusic":
      show(
        "addMusic",
        sheetHeader() +
          '<h1>Add music</h1><div class="group">' +
          ($("#browse").hidden
            ? ""
            : btn(
                "browse",
                "Open folder",
                icon("Folder") + "Open folder",
                'class="row"',
              )) +
          btn(
            "import",
            "Import files",
            icon("Songs") + "Import files",
            'class="row"',
          ) +
          "</div>",
      );
      break;
    case "browse":
      player.close();
      $("#browse").click();
      break;
    case "import":
      player.close();
      $("#add").click();
      break;
    case "new":
      createList();
      break;
    case "edit":
      editPlaylist();
      break;
    case "rename": {
      const name = prompt("Rename playlist", group)?.trim();
      if (!name || name === group) return;
      if (name in lists || name === "Favourites") {
        alert("Choose a different playlist name.");
        return;
      }
      lists[name] = lists[group];
      delete lists[group];
      group = name;
      save();
      render();
      editPlaylist();
      break;
    }
    case "deletePlaylist":
      if (confirm("Delete “" + group + "”? Your music will stay in Library.")) {
        delete lists[group];
        historyStack.length = 0;
        group = section = "";
        player.close();
        save();
        render();
      }
      break;
    case "like":
      like(selected);
      player.close();
      break;
    case "open":
      show("playing");
      break;
    case "close":
      playerBack();
      break;
    case "toggle":
      engine.toggle();
      break;
    case "prev":
      engine.step(-1);
      break;
    case "next":
      engine.step(1);
      break;
    case "heart":
      like(q.track);
      pulse($("#player [data-do=heart] svg"));
      break;
    case "repeat":
      q.repeat = (q.repeat + 1) % 3;
      engine.save();
      paint();
      break;
    case "shuffle":
      q.toggleShuffle();
      engine.save();
      paint();
      break;
    case "queue":
      show("queue");
      break;
    case "timer":
      show("timer");
      break;
    case "route":
      if (!engine.output.show()) {
        player.close();
        notice("Choose an audio output in Control Centre.");
      }
      break;
    case "insert":
    case "append":
      q.edit(a === "insert" ? "next" : "end", 0, selected);
      engine.save();
      player.close();
      toast(a === "insert" ? "Playing next" : "Added to queue");
      break;
    case "clear":
      q.edit("clear");
      engine.save();
      paint();
      break;
  }
};
function editPlaylist() {
  const ids = lists[group];
  const scroll = player.open ? player.scrollTop : 0;
  show(
    "edit",
    sheetHeader(btn("rename", "Rename", "Rename", 'type="button"')) +
      "<h1>" +
      esc(group) +
      "</h1>" +
      ids
        .map((id, i) => {
          const t = find(id);
          return (
            '<div class="between editable"><div class="row">' +
            (t
              ? desc(t)
              : "<span>Unavailable<small>Reconnect folder</small></span>") +
            "</div>" +
            controls(i, i === 0, i === ids.length - 1) +
            "</div>"
          );
        })
        .join("") +
      btn(
        "deletePlaylist",
        "Delete playlist",
        "Delete playlist",
        'class="danger"',
      ),
  );
  player.scrollTop = scroll;
}
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => notice("Offline launch unavailable. Reopen while connected."));

const settingsBack = settings({
  engine,
  stats() {
    importer.controls();
    stats();
  },
  remove,
  refresh,
  apply() {
    engine.configure();
    render();
    paint();
  },
  clear() {
    historyIds = [];
    save();
    render();
  },
});
gestures({
  player,
  settings: $("#settings"),
  libraryBack: back,
  playerBack,
  settingsBack,
  expand: () => show("playing"),
  skip: (direction) => engine.step(direction),
});
