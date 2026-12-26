const $ = (s) => document.querySelector(s),
  audio = $("audio"),
  player = $("#player");
const paths = {
  Library: "M4 4v16M9 4v16M14 5l6 15",
  Playlists:
    "M3 5h12M3 10h9M3 15h6M18 17V6l4 2M18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  Search: "M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  Songs:
    "M10 17V5l10-2v12M10 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  Albums: "M3 5h18v16H3zM6 2h12M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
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
  '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="' +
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
  (t.art ? '<img alt="" src="' + t.art + '">' : icon("Songs")) +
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
const notice = (s) => ($("#notice").textContent = s);
let db,
  tracks = [],
  queue = [],
  current,
  tab = "Library",
  section = "",
  group = "",
  query = "",
  repeat = 0,
  shuffle = false,
  historyIds = [],
  future = [],
  view = [],
  lists = {},
  loading = 0;
const requestDB = indexedDB.open("loop", 1);
requestDB.onupgradeneeded = () => {
  for (const k of ["tracks", "audio", "state"])
    requestDB.result.createObjectStore(k);
};
const read = (k, id) =>
  new Promise((resolve, reject) => {
    const r = db.transaction(k).objectStore(k).get(id);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
function write(entries) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      entries.map((x) => x[0]),
      "readwrite",
    );
    for (const [k, id, v] of entries) tx.objectStore(k).put(v, id);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}
function save() {
  write([["state", 0, { lists, historyIds }]]).catch(() =>
    notice("Could not save changes. Check available storage."),
  );
}
requestDB.onerror = () =>
  notice("Local storage unavailable. Try reopening Loop.");
requestDB.onsuccess = async () => {
  db = requestDB.result;
  const state = await read("state", 0);
  if (state) ({ lists, historyIds } = state);
  const r = db.transaction("tracks").objectStore("tracks").getAll();
  r.onsuccess = () => {
    tracks = r.result.map(hydrate);
    render();
  };
};
function hydrate(t) {
  return { ...t, art: t.picture ? URL.createObjectURL(t.picture) : null };
}
async function metadata(file) {
  const t = {
    title: file.name.replace(/\.[^.]+$/, ""),
    artist: "Unknown artist",
    album: "Unknown album",
    genre: "Unknown genre",
    added: Date.now(),
    id: JSON.stringify([file.name, file.size, file.lastModified]),
  };
  const b = new Uint8Array(await file.slice(0, 2097152).arrayBuffer());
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
      tracks.push(hydrate(t));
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
const desc = (t) =>
  "<span>" + esc(t.title) + "<small>" + esc(t.artist) + "</small></span>";
const song = (t, i) =>
  '<div class="between"><button class="row" data-do="song' +
  i +
  '">' +
  cover(t) +
  desc(t) +
  "</button>" +
  btn("more" + i, "Song options", "•••") +
  "</div>";
const categories = ["Songs", "Albums", "Artists", "Genres", "Recently Added"];
let groups = [];
function render() {
  $("nav").innerHTML = ["Library", "Playlists", "Search"]
    .map((k) => btn(k, k, icon(k) + k, 'aria-current="' + (tab === k) + '"'))
    .join("");
  const main = $("main");
  main.innerHTML =
    (section ? btn("back", "Back", "‹ Back") : "") +
    "<h1>" +
    esc(group || section || tab) +
    "</h1>";
  if (!tracks.length) {
    main.innerHTML +=
      '<div class="empty">' +
      icon("Songs") +
      '<h2>Your library is empty</h2><p>Loop saves a copy on this device.<br>Keep your originals.</p><button class="pill" data-do="import">Import music</button></div>';
    return;
  }
  if (tab === "Library" && !section) {
    const recent = historyIds.map(find).filter(Boolean);
    main.innerHTML +=
      '<div class="group">' +
      categories
        .map((k) =>
          btn(k, k, icon(k) + "<span>" + k + "</span>›", 'class="row"'),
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
      main.innerHTML +=
        '<button class="pill" data-do="new">+ New playlist</button>';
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
        section === "Recently Added"
          ? b.added - a.added
          : a.title.localeCompare(b.title),
      );
  main.innerHTML +=
    view.map(song).join("") ||
    "<p>Use the heart or song options to add tracks.</p>";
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
  const file = await read("audio", t.id);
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
    btn("options", "Song options", "•••") +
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
    btn("queue", "Queue", "☷　Queue") +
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
  write([["tracks", t.id, t]]).catch(() => notice("Could not save favourite"));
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
