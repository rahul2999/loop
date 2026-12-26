import { storage } from "./ui/storage.js";
import { backups } from "./ui/backups.js";
import { prefs } from "./settings.js";
import { settings } from "./ui/settings.js";
import { accept } from "./library/formats.js";
import { createPlayer } from "./player/controller.js";
import { paint as draw, controls, time } from "./ui/player.js";
import { renderLibrary, groups, view, categories, desc } from "./ui/library.js";
import { icon, esc, cover, btn } from "./ui/icons.js";
import { metadata } from "./library/metadata.js";
import { requestDB, read, write } from "./library/database.js";
import { folderId, isAudio } from "./library/playlist.js";
const sources = new Map();
let favourites = new Set();
const $ = (s) => document.querySelector(s),
  audio = $("audio"),
  player = $("#player");
const notice = (s) => ($("#notice").textContent = s);
let db,
  tracks = [],
  tab = "Library",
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
  db = requestDB.result;
  const state = await read("state", 0);
  if (state) ({ lists, historyIds } = state);
  const r = db.transaction("tracks").objectStore("tracks").getAll();
  r.onsuccess = () => {
    favourites = new Set(
      state?.favourites ?? r.result.filter((t) => t.liked).map((t) => t.id),
    );
    tracks = r.result.map((t) =>
      hydrate({ ...t, liked: favourites.has(t.id) }),
    );
    render();
    engine.restore(find);
    for (const b of document.querySelectorAll("header button"))
      b.disabled = false;
  };
};
function hydrate(t) {
  return { ...t, art: t.picture ? URL.createObjectURL(t.picture) : null };
}
$("header strong").insertAdjacentHTML("afterbegin", icon("Mark"));
$("#files").accept = accept;

$("#add").onclick = () => db && $("#files").click();
$("#files").onchange = async (e) => {
  const files = Array.from(e.target.files).filter(isAudio);
  e.target.value = "";
  if (!files.length)
    return notice(
      "Choose a supported audio file or video with an audio track.",
    );
  busy(true);
  let n = 0,
    d = 0,
    f = 0;
  for (const file of files) {
    notice("Importing " + (n + d + f + 1) + " of " + files.length);
    try {
      const t = { ...(await metadata(file)), size: file.size };
      if (find(t.id)) {
        if (prefs.duplicates) {
          d++;
          continue;
        }
        t.id += ":" + crypto.randomUUID();
      }
      await write([
        ["tracks", t.id, t],
        ["audio", t.id, file],
      ]);
      tracks.push(hydrate({ ...t, liked: favourites.has(t.id) }));
      n++;
    } catch {
      f++;
    }
  }
  busy(false);
  notice(n + " added · " + d + " duplicates · " + f + " failed");
  render();
};
const find = (id) => tracks.find((t) => t.id === id);
function render() {
  renderLibrary({
    tracks,
    find,
    lists,
    tab,
    section,
    group,
    historyIds: prefs.history ? historyIds : [],
  });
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
    if (!prefs.history) return;
    historyIds = [t.id, ...historyIds.filter((id) => id !== t.id)].slice(0, 20);
    save();
    if (tab === "Library" && !section) render();
  },
});
const q = engine.queue;
function paint() {
  draw(engine);
}
let toastTimer;
function toast(message) {
  const box = $("#toast");
  box.textContent = message;
  box.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("visible"), 2100);
}
const folder = $("#folder");
$("#browse").hidden = !("webkitdirectory" in folder);
$("#browse").onclick = () => db && folder.click();
folder.onchange = async () => {
  const files = Array.from(folder.files).filter(isAudio);
  folder.value = "";
  if (!files.length) return notice("No audio found. Try Import files.");
  busy(true);
  let failed = 0;
  for (const [index, file] of files.entries()) {
    notice("Opening " + (index + 1) + " of " + files.length);
    const id = folderId(file);
    try {
      if (find(id) && !sources.has(id)) continue;
      const item = hydrate({
        ...(await metadata(file)),
        id,
        liked: favourites.has(id),
      });
      sources.set(id, file);
      const old = find(id);
      if (old) {
        if (old.art) URL.revokeObjectURL(old.art);
        Object.assign(old, item);
      } else tracks.push(item);
    } catch {
      failed++;
    }
  }
  busy(false);
  engine.restore(find);
  notice(
    files.length -
      failed +
      " available this session. Reopen the folder after restarting Loop." +
      (failed ? " " + failed + " unreadable." : ""),
  );
  render();
};
const { busy, stats, remove, refresh } = storage({
  engine,
  tracks: () => tracks,
  setTracks: (value) => {
    tracks = value;
    section = group = "";
  },
  sources,
  notice,
  render,
  paint,
  hydrate,
});
backups({
  engine,
  notice,
  busy,
  items: () => tracks,
  snapshot: () => ({
    version: 1,
    settings: { ...prefs },
    historyIds: prefs.history ? historyIds : [],
    playlists: Object.entries(lists).map(([name, tracks]) => ({
      name,
      tracks,
    })),
    favourites: [...favourites],
  }),
  resolve: (t) => sources.get(t.id) || read("audio", t.id),
  async add(t, file) {
    const old = find(t.id);
    if (old && !sources.has(t.id)) return false;
    await write([
      ["tracks", t.id, t],
      ["audio", t.id, file],
    ]);
    if (old) {
      sources.delete(t.id);
      if (old.art) URL.revokeObjectURL(old.art);
      Object.assign(old, hydrate(t));
    } else tracks.push(hydrate(t));
    return true;
  },
  apply(merged, recent, queue, added) {
    if (!merged) {
      render();
      return;
    }
    lists = merged.lists;
    merged.favourites.forEach((id) => favourites.add(id));
    tracks.forEach((t) => (t.liked = favourites.has(t.id)));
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
let selected;
function show(mode, html = "") {
  player.dataset.mode = mode;
  player.innerHTML = html;
  if (!player.open) player.showModal();
  player.scrollTop = 0;
  paint();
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
  if (["Library", "Playlists", "Search"].includes(a)) {
    tab = a;
    section = group = "";
    render();
    scrollTo(0, 0);
    return;
  }
  if (categories.includes(a)) {
    section = a;
    render();
    return;
  }
  if (a.startsWith("group")) {
    group = groups[i];
    section = section || "Playlists";
    render();
    return;
  }
  if (a === "back") {
    if (group && tab === "Library") group = "";
    else group = section = "";
    render();
    return;
  }

  if (a.startsWith("song") || a.startsWith("recent")) {
    engine.start(
      a.startsWith("song") ? view : historyIds.map(find).filter(Boolean),
      i,
    );
    return;
  }
  if (a.startsWith("more") || a === "options") {
    selected = a === "options" ? q.track : view[i];
    const option = (action, title) => btn(action, title, title, 'class="row"');
    show(
      "options",
      btn("close", "Close", "‹ Close") +
        "<h2>" +
        esc(selected.title) +
        '</h2><div class="group">' +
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
    case "browse":
      $("#browse").click();
      break;
    case "import":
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
      player.close();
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
    '<div class="top">' +
      btn("close", "Done", "Done") +
      btn("rename", "Rename", "Rename") +
      "</div><h1>" +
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

settings({
  stats,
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
let swipe;
player.addEventListener(
  "touchstart",
  (e) => {
    swipe =
      prefs.swipe && e.touches.length === 1 && e.target.closest(".hero")
        ? e.touches[0]
        : null;
  },
  { passive: true },
);
player.addEventListener("touchend", (e) => {
  if (!swipe) return;
  const dx = e.changedTouches[0].clientX - swipe.clientX,
    dy = e.changedTouches[0].clientY - swipe.clientY;
  swipe = null;
  if (Math.abs(dx) > Math.max(55, 2 * Math.abs(dy)))
    engine.step(dx < 0 ? 1 : -1);
});
