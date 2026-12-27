import { requestName } from "../components/PlaylistPrompt.tsx";
import { useLayoutEffect, useRef, useState } from "react";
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

import { panel, undo, DragHandle } from "../components/Panel.tsx";
import { renameExtras } from "../services/collection.ts";
import { info, savePlaylist, resumeSong } from "./CollectionTools.tsx";
import { Lyrics } from "./Lyrics.tsx";
import { clock } from "../services/transport.ts";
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
  const [limit, more] = useState(80);
  useLoop((s) => s.library);
  const route = useUI((s) => s.route);
  const name = route.group,
    lists = library.lists,
    ids = lists[name];
  function rename() {
    requestName((next) => {
      if (next === name) return;
      lists[next] = ids;
      delete lists[name];
      renameExtras(name, next);
      useUI.setState({ route: { ...route, group: next } });
      save();
      render();
    }, name);
  }
  function edit(i: number, action: EditAction) {
    if (action === "remove") {
      const [id] = ids.splice(i, 1);
      undo("Removed from playlist", () => {
        if (!ids.includes(id)) {
          ids.splice(i, 0, id);
          save();
          render();
        }
      });
    } else {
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
      {ids.slice(0, limit).map((id, i) => {
        const t = catalog.find(id);
        return (
          <div key={id} className="between editable" data-move={i}>
            <DragHandle
              index={i}
              move={(a, b) => {
                ids.splice(b, 0, ...ids.splice(a, 1));
                save();
                render();
              }}
            />
            <div className="row">
              {t ? (
                <>
                  <Cover t={t} />
                  <Details t={t} />
                </>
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
      {ids.length > limit && (
        <button className="wide" onClick={() => more(limit + 100)}>
          Show more · {ids.length - limit}
        </button>
      )}
      <Action
        id="deletePlaylist"
        label="Delete playlist"
        className="danger"
        onClick={() => {
          requestName(
            () => {
              delete lists[name];
              renameExtras(name);
              player.close();
              switchTab("Playlists");
              save();
              render();
            },
            name,
            true,
          );
        }}
      >
        Delete playlist
      </Action>
    </>
  );
}
let toastTimer: number;
function toast(text: string) {
  const box = player.querySelector<HTMLElement>(".player-toast") || $("#toast");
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
    t.size ? (t.size / 1048576).toFixed(1) + "\u00a0MB" : "",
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
    playerBack(true);
  }
  function enqueue(action: "next" | "end") {
    q.edit(action, 0, t);
    queueChanged();
    playerBack(true);
    toast(action === "next" ? "Playing next" : "Added to queue");
  }
  const fav = t.liked ? "Remove from Favourites" : "Add to Favourites";
  return (
    <>
      <div className="song-summary">
        <Cover t={t} />
        <div>
          <h2>{t.title}</h2>
          <p>{details}</p>
        </div>
        <Action
          icon="Remove"
          id="closeOptions"
          label={fromPlayer ? "Back to player" : "Close"}
          onClick={() => playerBack()}
        />
      </div>
      <div className="group">
        <Action
          id="like"
          icon="Favourite"
          label={fav}
          className="row"
          onClick={() => {
            like(t);
            playerBack(true);
          }}
        >
          {fav}
        </Action>
        {q.track && (
          <>
            <Action
              id="insert"
              icon="PlayNext"
              label="Play Next"
              className="row"
              onClick={() => enqueue("next")}
            >
              Play Next
            </Action>
            <Action
              id="append"
              icon="Append"
              label="Add to Queue"
              className="row"
              onClick={() => enqueue("end")}
            >
              Add to Queue
            </Action>
          </>
        )}
      </div>
      <div className="group song-extras">
        <button className="row" onClick={() => info(t)}>
          <Icon name="Edit" />
          Song info & edit
        </button>
        <button
          className="row"
          onClick={() =>
            panel("Lyrics", <Lyrics track={t} follow={fromPlayer} />)
          }
        >
          <Icon name="Songs" />
          Lyrics
        </button>
        {q.track && q.track !== t && (
          <button
            className="row"
            onClick={() => {
              engine.playOnce(t);
              playerBack(true);
            }}
          >
            <Icon name="Play" />
            Play once & return
          </button>
        )}
        {resumeSong(t)}
        {q.track === t && (
          <button
            className="row"
            onClick={() => {
              engine.mark();
              playerBack(true);
            }}
          >
            <Icon name="Repeat" />
            {engine.range[0] === undefined
              ? "Set loop start A"
              : engine.range[1] === undefined
                ? "Set end B · A at " + clock(engine.range[0])
                : "Clear A–B loop"}
          </button>
        )}
      </div>
      <h2>Add to playlist</h2>
      <div className="group">
        <Action
          id="create"
          label="New playlist"
          className="row"
          icon="Plus"
          onClick={() => requestName((name) => add(createList(name)))}
        >
          New playlist
        </Action>
        {Object.keys(library.lists).map((name, i) => (
          <Action
            icon="Playlists"
            id={"list" + i}
            key={name}
            label={"Add to " + name}
            className="row"
            onClick={() => add(name)}
          >
            {name}
          </Action>
        ))}
      </div>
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
function changeQueue(action: EditAction | "clear", index = -1) {
  const old = q.items.slice(),
    original = q.original?.slice() || null,
    current = q.items[q.index];
  q.edit(action, index);
  queueChanged();
  if (action === "clear" || action === "remove") {
    const after = q.items.slice();
    undo(action === "clear" ? "Queue cleared" : "Song removed", () => {
      if (
        q.items[q.index] !== current ||
        after.length !== q.items.length ||
        after.some((e, i) => e !== q.items[i])
      )
        return;
      q.items = old;
      q.original = original;
      queueChanged();
    });
  }
}
function Queue() {
  const [limit, more] = useState(80);
  const t = q.track;
  if (!t) return null;
  const start = q.index + 1;
  return (
    <>
      <Back />
      <div className="tool-line">
        <h1>Queue</h1>
        <button onClick={() => savePlaylist(q.items.map((e) => e.track))}>
          Save as playlist
        </button>
      </div>
      {q.once && (
        <button className="wide" onClick={() => engine.step(1)}>
          Return to previous queue
        </button>
      )}
      <div className="row queued">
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
              changeQueue("clear");
            }}
          >
            Clear
          </Action>
        )}
      </div>
      {start >= q.items.length && (
        <p>Choose Play Next or Add to Queue from a song’s menu.</p>
      )}
      {q.items.slice(start, start + limit).map(({ track }, offset) => {
        const i = start + offset;
        return (
          <div key={i} className="between editable" data-move={i}>
            <DragHandle
              index={i}
              move={(a, b) => {
                q.move(a, b);
                queueChanged();
              }}
            />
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
                changeQueue(action, i);
              }}
            />
          </div>
        );
      })}
      {q.items.length - start > limit && (
        <button className="wide" onClick={() => more(limit + 100)}>
          Show more · {q.items.length - start - limit}
        </button>
      )}
    </>
  );
}
function Timer() {
  return (
    <>
      <div className="sheet-heading">
        <h1>Sleep timer</h1>
        <Action
          id="open"
          label="Back to player"
          icon="Remove"
          onClick={() => show("playing")}
        />
      </div>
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
// Keep Now Playing mounted beneath the menu, including its cover and focus target.
function PlayerMenu({ track }: { track?: Track }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    enter(dialog, "sheet");
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="quick"
      data-mode={track ? "options" : "timer"}
      aria-label={track ? "Song options" : "Sleep timer"}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        playerBack();
      }}
      onClick={(e) => outside(e.currentTarget, e.nativeEvent)}
    >
      {track ? <Options t={track} fromPlayer /> : <Timer />}
    </dialog>
  );
}

function outside(dialog: HTMLDialogElement, e: MouseEvent) {
  if (e.target !== dialog) return;
  const box = dialog.getBoundingClientRect();
  if (
    e.clientY < box.top ||
    e.clientX < box.left ||
    e.clientX > box.right ||
    e.clientY > box.bottom
  )
    playerBack();
}

export function Sheets() {
  const sheet = useUI((s) => s.sheet),
    selected = useUI((s) => s.selected),
    fromPlayer = useUI((s) => s.fromPlayer);
  useLoop((s) => (sheet ? s.playback : 0));
  const overlay = sheet === "timer" || (sheet === "options" && fromPlayer);
  const screen = overlay ? "playing" : sheet;
  useLayoutEffect(() => {
    if (!screen) return;
    const opening = !player.open;
    player.dataset.mode = screen;
    if (opening) player.showModal();
    player.scrollTop = 0;
    enter(
      player,
      opening
        ? screen === "playing"
          ? "expand"
          : "sheet"
        : screen === "playing"
          ? "back"
          : "forward",
    );
    const click = (e: MouseEvent) => outside(player, e);
    player.addEventListener("click", click);
    return () => player.removeEventListener("click", click);
  }, [screen]);
  switch (screen) {
    case "playing":
      return (
        <>
          <NowPlaying />
          {overlay && <PlayerMenu track={selected} />}
        </>
      );
    case "edit":
      return <Playlist />;
    case "queue":
      return <Queue />;
    case "options":
      return selected ? <Options t={selected} fromPlayer={fromPlayer} /> : null;
    case "addMusic":
      return (
        <>
          <form method="dialog" className="sheet-heading">
            <h1>Add music</h1>
            <button className="done" aria-label="Done" type="submit">
              <Icon name="Remove" />
            </button>
          </form>
          <div className="group import-actions">
            <ImportButtons />
          </div>
        </>
      );
    default:
      return null;
  }
}
