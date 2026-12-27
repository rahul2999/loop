import { useLayoutEffect } from "react";
import { Action, Cover, Details, Icon } from "../components/Shared.tsx";
import { NowPlaying } from "./NowPlaying.tsx";
import { ImportButtons } from "./Library.tsx";
import {
  useLoop,
  library,
  catalog,
  like,
  save,
  render,
  engine,
  q,
  queueChanged,
  createList,
} from "../stores/playback.ts";
import {
  player,
  playerBack,
  show,
  useUI,
  switchTab,
} from "../stores/navigation.ts";
import { enter } from "../gestures/motion.ts";
import { $ } from "../services/dom.ts";
import type { Track } from "../types/index.ts";

function Header({ rename }: { rename?: () => void }) {
  return (
    <form method="dialog" className="top sheet-top">
      {rename && (
        <Action id="rename" type="button" label="Rename" onClick={rename}>
          Rename
        </Action>
      )}
      <button type="submit" className="done">
        Done
      </button>
    </form>
  );
}
type EditAction = "up" | "down" | "remove";
function Edit({
  i,
  first,
  last,
  edit,
}: {
  i: number;
  first: boolean;
  last: boolean;
  edit: (action: EditAction) => void;
}) {
  return (
    <>
      <Action
        label="Move up"
        icon="Up"
        id={"up" + i}
        disabled={first}
        onClick={() => edit("up")}
      />
      <Action
        label="Move down"
        icon="Down"
        id={"down" + i}
        disabled={last}
        onClick={() => edit("down")}
      />
      <Action
        label="Remove"
        icon="Remove"
        id={"remove" + i}
        onClick={() => edit("remove")}
      />
    </>
  );
}
function Playlist() {
  useLoop((s) => s.library);
  const route = useUI((s) => s.route);
  const name = route.group,
    lists = library.lists,
    ids = lists[name];
  function rename() {
    const next = prompt("Rename playlist", name)?.trim();
    if (!next || next === name) return;
    if (next in lists || next === "Favourites") {
      alert("Choose a different playlist name.");
      return;
    }
    lists[next] = ids;
    delete lists[name];
    useUI.setState({ route: { ...route, group: next } });
    save();
    render();
  }
  function edit(i: number, action: EditAction) {
    if (action === "remove") ids.splice(i, 1);
    else {
      const n = i + (action === "up" ? -1 : 1);
      if (n < 0 || n >= ids.length) return;
      [ids[n], ids[i]] = [ids[i], ids[n]];
    }
    save();
    render();
  }
  if (!ids) return null;
  return (
    <>
      <Header rename={rename} />
      <h1>{name}</h1>
      {ids.map((id, i) => {
        const t = catalog.find(id);
        return (
          <div key={id} className="between editable">
            <div className="row">
              {t ? (
                <Details t={t} />
              ) : (
                <span>
                  Unavailable<small>Reconnect folder</small>
                </span>
              )}
            </div>
            <Edit
              i={i}
              first={!i}
              last={i === ids.length - 1}
              edit={(action) => edit(i, action)}
            />
          </div>
        );
      })}
      <Action
        id="deletePlaylist"
        label="Delete playlist"
        className="danger"
        onClick={() => {
          if (
            confirm("Delete “" + name + "”? Your music will stay in Library.")
          ) {
            delete lists[name];
            player.close();
            switchTab("Playlists");
            save();
            render();
          }
        }}
      >
        Delete playlist
      </Action>
    </>
  );
}
let toastTimer: number;
function toast(text: string) {
  const box = $("#toast");
  box.textContent = text;
  box.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => box.classList.remove("visible"), 2100);
}
function Options({ t, fromPlayer }: { t: Track; fromPlayer: boolean }) {
  const details = [
    t.artist,
    t.album,
    t.genre,
    t.number ? "Track " + t.number : "",
    t.size ? (t.size / 1048576).toFixed(1) + " MB" : "",
    catalog.sources.has(t.id) ? "Linked folder" : "Offline copy",
  ]
    .filter(Boolean)
    .join(" · ");
  function add(name?: string) {
    if (name) {
      const list = library.lists[name];
      if (list.includes(t.id)) toast("Already in " + name);
      else {
        list.push(t.id);
        save();
        render();
        toast("Added to " + name);
      }
    }
    player.close();
  }
  function enqueue(action: "next" | "end") {
    q.edit(action, 0, t);
    queueChanged();
    player.close();
    toast(action === "next" ? "Playing next" : "Added to queue");
  }
  const fav = t.liked ? "Remove from Favourites" : "Add to Favourites";
  return (
    <>
      <Action
        id="close"
        label={fromPlayer ? "Back to player" : "Close"}
        onClick={() => playerBack()}
      >
        {fromPlayer ? "‹ Now Playing" : "‹ Close"}
      </Action>
      <h2>{t.title}</h2>
      <p>{details}</p>
      <div className="group">
        <Action
          id="like"
          label={fav}
          className="row"
          onClick={() => {
            like(t);
            player.close();
          }}
        >
          {fav}
        </Action>
        {q.track && (
          <>
            <Action
              id="insert"
              label="Play Next"
              className="row"
              onClick={() => enqueue("next")}
            >
              Play Next
            </Action>
            <Action
              id="append"
              label="Add to Queue"
              className="row"
              onClick={() => enqueue("end")}
            >
              Add to Queue
            </Action>
          </>
        )}
      </div>
      <h2>Add to playlist</h2>
      {Object.keys(library.lists).map((name, i) => (
        <Action
          id={"list" + i}
          key={name}
          label={"Add to " + name}
          className="row"
          onClick={() => add(name)}
        >
          {name}
        </Action>
      ))}
      <Action
        id="create"
        label="New playlist"
        onClick={() => add(createList())}
      >
        + New playlist
      </Action>
    </>
  );
}
function Back() {
  return (
    <Action
      id="open"
      label="Back to player"
      icon="Back"
      className="inline"
      onClick={() => show("playing")}
    >
      Now Playing
    </Action>
  );
}
function Queue() {
  const t = q.track;
  if (!t) return null;
  const start = q.index + 1;
  return (
    <>
      <Back />
      <h1>Queue</h1>
      <div className="row">
        <Cover t={t} />
        <Details t={t} />
      </div>
      <div className="between">
        <h2>Up Next</h2>
        {start < q.items.length && (
          <Action
            id="clear"
            label="Clear upcoming songs"
            onClick={() => {
              q.edit("clear");
              queueChanged();
            }}
          >
            Clear
          </Action>
        )}
      </div>
      {start >= q.items.length && (
        <p>Choose Play Next or Add to Queue from a song’s menu.</p>
      )}
      {q.items.slice(start).map(({ track }, offset) => {
        const i = start + offset;
        return (
          <div key={i} className="between editable">
            <Action
              id={"jump" + i}
              label={"Play " + track.title}
              className="row"
              onClick={() => {
                q.index = i;
                engine.load();
                show("playing");
              }}
            >
              <Cover t={track} />
              <Details t={track} />
            </Action>
            <Edit
              i={i}
              first={!offset}
              last={i === q.items.length - 1}
              edit={(action) => {
                q.edit(action, i);
                queueChanged();
              }}
            />
          </div>
        );
      })}
    </>
  );
}
function Timer() {
  return (
    <>
      <Back />
      <h1>Sleep timer</h1>
      <div className="group">
        {[0, -1, 15, 30, 45, 60].map((m) => {
          const label =
            m === 0 ? "Off" : m === -1 ? "End of track" : m + " minutes";
          return (
            <Action
              key={m}
              id={"sleep" + (m === -1 ? "End" : m)}
              label={label}
              className="row"
              onClick={() => {
                engine.sleep(m);
                show("playing");
              }}
            >
              <span>{label}</span>
              {m === engine.deadline && <Icon name="Check" />}
            </Action>
          );
        })}
      </div>
      {engine.deadline > 0 && (
        <p>
          Stops at{" "}
          {new Date(engine.deadline).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      )}
    </>
  );
}
export function Sheets() {
  const sheet = useUI((s) => s.sheet),
    selected = useUI((s) => s.selected),
    fromPlayer = useUI((s) => s.fromPlayer);
  useLoop((s) => (sheet ? s.playback : 0));
  useLayoutEffect(() => {
    if (!sheet) return;
    const opening = !player.open;
    player.dataset.mode = sheet;
    if (opening) player.showModal();
    player.scrollTop = 0;
    enter(
      player,
      opening
        ? sheet === "playing"
          ? "expand"
          : "sheet"
        : sheet === "playing"
          ? "back"
          : "forward",
    );
  }, [sheet]);
  switch (sheet) {
    case "playing":
      return <NowPlaying />;
    case "edit":
      return <Playlist />;
    case "queue":
      return <Queue />;
    case "timer":
      return <Timer />;
    case "options":
      return selected ? <Options t={selected} fromPlayer={fromPlayer} /> : null;
    case "addMusic":
      return (
        <>
          <Header />
          <h1>Add music</h1>
          <div className="group">
            <ImportButtons />
          </div>
        </>
      );
    default:
      return null;
  }
}
