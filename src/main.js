import { renderLibrary, groups, view, categories, desc } from "./ui/library.js";
import { icon, esc, cover, btn } from "./ui/icons.js";
import { metadata } from "./library/metadata.js";
import { requestDB, read, write } from "./library/database.js";
import { mergeBackup, folderId, isAudio } from "./library/playlist.js";
const sources = new Map();
let favourites = new Set();
const $ = (s) => document.querySelector(s),
  audio = $("audio"),
  player = $("#player");
const notice = (s) => ($("#notice").textContent = s);
let db,
  tracks = [],
  queue = [],
  current,
  tab = "Library",
  section = "",
  group = "",
  repeat = 0,
  shuffle = false,
  historyIds = [],
  future = [],
  lists = {},
  loading = 0;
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
    for (const b of document.querySelectorAll("header button,.actions button"))
      b.disabled = false;
  };
};
function hydrate(t) {
  return { ...t, art: t.picture ? URL.createObjectURL(t.picture) : null };
}
$("header strong").insertAdjacentHTML("afterbegin", icon("Mark"));
$("#menu").innerHTML = icon("More");
$("#menu").onclick = () => $(".actions").showModal();
$(".actions").onclick = (e) => {
  if (e.target.closest("button")) $(".actions").close();
};
$("#add").onclick = () => db && $("#files").click();
$("#files").onchange = async (e) => {
  const files = Array.from(e.target.files);
  e.target.value = "";
  $("#add").disabled = true;
  let n = 0,
    d = 0,
    f = 0;
  for (const file of files) {
    notice("Importing " + (n + d + f + 1) + " of " + files.length);
    try {
      const t = await metadata(file);
      if (tracks.some((x) => x.id === t.id)) {
        d++;
        continue;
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
  $("#add").disabled = false;
  notice(n + " added · " + d + " duplicates · " + f + " failed");
  render();
};
const find = (id) => tracks.find((t) => t.id === id);
function render() {
  renderLibrary({ tracks, find, lists, tab, section, group, historyIds });
}
const session = navigator.mediaSession;
const toggle = () => (audio.paused ? resume() : audio.pause());
function resume() {
  audio.play().catch((e) => {
    if (e.name !== "AbortError") {
      player.close();
      notice("Could not play this file. Try another track or tap Play.");
    }
  });
}
async function play(t) {
  if (!t) return;
  const token = ++loading;
  const file = sources.get(t.id) || (await read("audio", t.id));
  if (token !== loading) return;
  if (!file) {
    notice("Missing audio. Import the file again.");
    return;
  }
  current = t;
  URL.revokeObjectURL(audio.src);
  audio.src = URL.createObjectURL(file);
  resume();
  paint();
  if (session && window.MediaMetadata)
    session.metadata = new MediaMetadata({
      title: t.title,
      artist: t.artist,
      album: t.album,
      artwork: t.art ? [{ src: t.art, type: t.picture.type }] : [],
    });
}
function step(delta) {
  const i = queue.indexOf(current);
  if (delta < 0 && (audio.currentTime > 3 || i === 0)) {
    audio.currentTime = 0;
    return;
  }
  const next = queue[i + delta] || (repeat === 1 ? queue[0] : null);
  if (next) play(next);
  else {
    audio.pause();
    audio.currentTime = 0;
  }
}
audio.onended = () => (repeat === 2 ? resume() : step(1));
audio.onplaying = () => {
  historyIds = [
    current.id,
    ...historyIds.filter((id) => id !== current.id),
  ].slice(0, 20);
  save();
  if (tab === "Library" && !section) render();
};
audio.onpause = audio.onplay = paint;
function paint() {
  if (!current) return;
  const t = current,
    action = audio.paused ? "Play" : "Pause";
  $("#mini").innerHTML =
    btn("open", "Now Playing", cover(t) + desc(t), 'class="row"') +
    btn("toggle", action) +
    btn("next", "Next");
  if (session) session.playbackState = audio.paused ? "paused" : "playing";
  if (!player.open || player.dataset.mode !== "playing") return;
  player.innerHTML =
    '<div class="top">' +
    btn("close", "Collapse") +
    "<b>Now Playing</b>" +
    btn("options", "Song options", icon("More")) +
    "</div>" +
    cover(t, "hero") +
    '<div class="between"><div class="info">' +
    desc(t) +
    "</div>" +
    btn(
      "heart",
      "Favourite",
      icon("Favourite", t.liked),
      'aria-pressed="' + !!t.liked + '"',
    ) +
    '</div><input aria-label="Seek" type="range" min="0" step=".1"><div class="between"><small id="elapsed"></small><small id="remaining"></small></div><div class="controls">' +
    btn(
      "shuffle",
      "Shuffle",
      icon("Shuffle"),
      'aria-pressed="' + shuffle + '"',
    ) +
    btn("prev", "Previous") +
    btn("toggle", action, icon(action), 'class="primary"') +
    btn("next", "Next") +
    btn(
      "repeat",
      "Repeat",
      repeat === 2 ? "↻ 1" : icon("Repeat"),
      'aria-pressed="' + !!repeat + '"',
    ) +
    "</div><center>" +
    btn("queue", "Queue", icon("Queue") + "Queue") +
    "</center>";
  const rail = $("input[type=range]");
  rail.oninput = () => {
    audio.currentTime = Number(rail.value);
  };
  time();
}
const clock = (s) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function time() {
  const rail = $("input[type=range]");
  if (!rail) return;
  const d = audio.duration,
    pos = audio.currentTime;
  rail.disabled = !Number.isFinite(d);
  rail.max = d || 0;
  rail.value = pos;
  $("#elapsed").textContent = clock(pos);
  $("#remaining").textContent = d ? "−" + clock(Math.max(0, d - pos)) : "–:––";
}
audio.ontimeupdate = audio.ondurationchange = time;
if (session)
  for (const [key, fn] of Object.entries({
    play: resume,
    pause: () => audio.pause(),
    nexttrack: () => step(1),
    previoustrack: () => step(-1),
    seekto: (e) => (audio.currentTime = e.seekTime),
  })) {
    try {
      session.setActionHandler(key, fn);
    } catch {}
  }
const folder = $("#folder");
$("#browse").hidden = !("webkitdirectory" in folder);
$("#browse").onclick = () => db && folder.click();
folder.onchange = async () => {
  const files = Array.from(folder.files).filter(isAudio);
  folder.value = "";
  if (!files.length) return notice("No audio found. Try Import files.");
  $("#browse").disabled = true;
  let failed = 0;
  for (const [index, file] of files.entries()) {
    notice("Opening " + (index + 1) + " of " + files.length);
    const id = folderId(file);
    try {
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
  $("#browse").disabled = false;
  notice(
    files.length -
      failed +
      " available this session. Reopen the folder after restarting Loop." +
      (failed ? " " + failed + " unreadable." : ""),
  );
  render();
};
$("#export").onclick = () => {
  const data = {
    version: 1,
    playlists: Object.entries(lists).map(([name, tracks]) => ({
      name,
      tracks,
    })),
    favourites: [...favourites],
  };
  const link = document.createElement("a");
  link.download = "Loop-playlists.json";
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
};
$("#restore").onclick = () => $("#json").click();
$("#json").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    if (file.size > 5000000) throw Error();
    const merged = mergeBackup(JSON.parse(await file.text()), lists);
    lists = merged.lists;
    merged.favourites.forEach((id) => favourites.add(id));
    tracks.forEach((t) => (t.liked = favourites.has(t.id)));
    save();
    render();
    const missing = new Set(
      [...favourites, ...Object.values(lists).flat()].filter((id) => !find(id)),
    );
    notice(
      "Playlists merged. " +
        missing.size +
        " tracks unavailable. Reopen matching folders or import files.",
    );
  } catch {
    notice("Choose a valid Loop JSON backup under 5 MB.");
  }
};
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
    queue = a.startsWith("song")
      ? [...view]
      : historyIds.map(find).filter(Boolean);
    shuffle = false;
    play(queue[i]);
    return;
  }
  if (a.startsWith("more") || a === "options") {
    selected = a === "options" ? current : view[i];
    show(
      "options",
      btn("close", "Close", "‹ Close") +
        "<h2>" +
        esc(selected.title) +
        "</h2>" +
        btn(
          "like",
          "Favourite",
          selected.liked ? "Remove from Favourites" : "Add to Favourites",
          'class="row"',
        ) +
        "<h2>Add to playlist</h2>" +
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
    }
    player.close();
    return;
  }
  if (a.startsWith("jump")) {
    play(queue[i]);
    show("playing");
    return;
  }
  switch (a) {
    case "browse":
      $("#browse").click();
      break;
    case "import":
      $("#add").click();
      break;
    case "new":
      createList();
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
      toggle();
      break;
    case "prev":
      step(-1);
      break;
    case "next":
      step(1);
      break;
    case "heart":
      like(current);
      break;
    case "repeat":
      repeat = (repeat + 1) % 3;
      paint();
      break;
    case "shuffle": {
      const start = queue.indexOf(current) + 1;
      if (!shuffle) {
        future = queue.slice(start);
        for (let j = queue.length - 1; j > start; j--) {
          const k = start + Math.floor(Math.random() * (j - start + 1));
          [queue[j], queue[k]] = [queue[k], queue[j]];
        }
      } else
        queue.splice(
          start,
          Infinity,
          ...future.filter((t) => queue.slice(start).includes(t)),
          ...queue.slice(start).filter((t) => !future.includes(t)),
        );
      shuffle = !shuffle;
      paint();
      break;
    }
    case "queue":
      show(
        "queue",
        btn("open", "Now Playing", "‹ Now Playing") +
          "<h2>Queue</h2>" +
          queue
            .map((t, j) =>
              btn(
                "jump" + j,
                "Play track",
                (t === current ? "▶ " : "") + esc(t.title),
                'class="row"',
              ),
            )
            .join(""),
      );
      break;
  }
};
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => notice("Offline launch unavailable. Reopen while connected."));
