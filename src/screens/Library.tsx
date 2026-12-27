import { useDeferredValue, useMemo, useLayoutEffect } from "react";
import { Rows } from "../components/Rows.tsx";
import { Action, Cover, Details, Icon } from "../components/Shared.tsx";
import {
  catalog,
  library,
  engine,
  useLoop,
  render,
  createList,
  q,
} from "../stores/playback.ts";
import {
  useUI,
  tabs,
  push,
  back,
  switchTab,
  show,
} from "../stores/navigation.ts";
import { enter } from "../gestures/motion.ts";
import { prefs, change, choices } from "../settings.ts";
import { ordered, groupBy, search } from "../library/catalog.ts";
import type { Track, TextField } from "../types/index.ts";
import { $ } from "../services/dom.ts";

const fields: Record<string, TextField | undefined> = {
  Albums: "album",
  Artists: "artist",
  Genres: "genre",
};
const categories = [
  "Songs",
  "Albums",
  "Artists",
  "Genres",
  "Recently Added",
  "Favourites",
] as const;
const count = (n: number) =>
  n.toLocaleString() + (n === 1 ? " song" : " songs");
const tracksFor = (ids: string[]) =>
  ids.map(catalog.find).filter((t): t is Track => !!t);
export function Tabs() {
  const tab = useUI((s) => s.route.tab);
  return tabs.map((name) => (
    <Action
      key={name}
      id={name}
      icon={name}
      label={name}
      aria-current={tab === name}
      onClick={() => switchTab(name)}
    >
      {name}
    </Action>
  ));
}
export function ImportButtons() {
  const open = (id: string) => {
    $("#player").close();
    $("#" + id).click();
  };
  return (
    <>
      {!$("#browse").hidden && (
        <Action
          id="browse"
          label="Open folder"
          className="pill"
          icon="Folder"
          onClick={() => open("browse")}
        >
          Open folder
        </Action>
      )}
      <Action id="import" label="Import files" onClick={() => open("add")}>
        Import files
      </Action>
    </>
  );
}
function Recent() {
  useLoop((s) => s.history);
  const recent = prefs.history ? tracksFor(library.historyIds) : [];
  if (!recent.length) return null;
  return (
    <>
      <h2>Recently Played</h2>
      <div className="shelf">
        {recent.map((t, i) => (
          <button
            key={t.id}
            data-do={"recent" + i}
            onClick={() => engine.start(recent, i)}
          >
            <Cover t={t} />
            <span>{t.title}</span>
            <small>{t.artist}</small>
          </button>
        ))}
      </div>
    </>
  );
}
function Home() {
  const tracks = catalog.items;
  return (
    <>
      <div className="group categories">
        {categories.map((name) => {
          const field = fields[name];
          const total = field
            ? new Set(tracks.map((t) => t[field])).size
            : name === "Songs"
              ? tracks.length
              : name === "Favourites"
                ? tracks.filter((t) => t.liked).length
                : null;
          return (
            <Action
              key={name}
              className="row"
              id={name}
              label={name}
              icon={name}
              onClick={() => push(name)}
            >
              <span>{name}</span>
              <small>{total?.toLocaleString()}</small>
              <Icon name="Right" />
            </Action>
          );
        })}
      </div>
      <Recent />
    </>
  );
}
function collection() {
  const result = new Map([
    ["Favourites", catalog.items.filter((t) => t.liked)],
  ]);
  for (const [name, ids] of Object.entries(library.lists))
    result.set(name, tracksFor(ids));
  return result;
}
function Order() {
  const descending =
    ["Date added", "File size"].includes(prefs.sort) !== prefs.reverse;
  const name = descending ? "Descending" : "Ascending";
  return (
    <>
      <label>
        {prefs.sort}
        <Icon name="Down" />
        <select
          aria-label="Sort by"
          value={prefs.sort}
          onChange={(e) => {
            change({ sort: e.target.value, reverse: false });
            render();
          }}
        >
          {choices.sort.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <Action
        id="direction"
        label={"Order " + name + ". Reverse order"}
        icon={name}
        onClick={() => {
          change({ reverse: !prefs.reverse });
          render();
        }}
      />
    </>
  );
}
function Songs({ tracks }: { tracks: Track[] }) {
  const current = useLoop(() => q.track);
  return (
    <Rows
      count={tracks.length}
      virtual
      row={(i) => {
        const t = tracks[i];
        return (
          <div className="between song" key={t.id}>
            <button
              className="row"
              data-do={"song" + i}
              aria-current={current === t || undefined}
              onClick={() => engine.start(tracks, i)}
            >
              <Cover t={t} />
              <Details t={t} />
              {t.liked && <Icon name="Favourite" fill />}
            </button>
            <Action
              id={"more" + i}
              label="Song options"
              icon="More"
              onClick={() => show("options", t)}
            />
          </div>
        );
      }}
    />
  );
}
function Search() {
  const input = useUI((s) => s.query),
    query = useDeferredValue(input),
    revision = useLoop((s) => s.library);
  const sorted = useMemo(() => ordered(catalog.items), [revision]);
  const results = useMemo(() => search(sorted, query), [sorted, query]);
  return (
    <>
      <input
        type="search"
        placeholder="Songs, artists, albums or genres"
        aria-label="Search songs"
        value={input}
        onChange={(e) => useUI.setState({ query: e.target.value })}
      />
      <div id="results">
        {results.length ? (
          <Songs tracks={results} />
        ) : (
          <p>No matches. Try another title or artist.</p>
        )}
      </div>
    </>
  );
}
function Content() {
  const { tab, section, group, rows } = useUI((s) => s.route);
  const tracks = catalog.items;
  if (!tracks.length)
    return (
      <div className="empty">
        <div className="disc">
          <Icon name="Record" />
        </div>
        <h2>Add your music</h2>
        <p>Choose a folder or import songs from Files to listen offline.</p>
        <ImportButtons />
      </div>
    );
  if (tab === "Library" && !section) return <Home />;
  if (tab === "Search") return <Search />;
  const playlists = tab === "Playlists",
    field = fields[section];
  if (!group && (playlists || field)) {
    const groups = Array.from(field ? groupBy(tracks, field) : collection());
    const grid = section === "Albums";
    return (
      <div className={grid ? "albums" : "collection"}>
        <Rows
          initial={rows}
          count={groups.length}
          row={(i) => {
            const [name, songs] = groups[i];
            return (
              <button
                key={name}
                className={grid ? "album" : "row"}
                data-do={"group" + i}
                onClick={() => push(section || "Playlists", name)}
              >
                <Cover t={songs.find((t) => t.art) || songs[0]} />
                <span>
                  {name}
                  <small>{grid ? songs[0].artist : count(songs.length)}</small>
                </span>
                {!grid && <Icon name="Right" />}
              </button>
            );
          }}
        />
      </div>
    );
  }
  const custom = playlists && group !== "Favourites";
  const subset =
    (playlists && group === "Favourites") || section === "Favourites"
      ? tracks.filter((t) => t.liked)
      : field
        ? tracks.filter((t) => t[field] === group)
        : tracks;
  const view = custom
    ? tracksFor(library.lists[group])
    : ordered(subset, section);
  return (
    <>
      <div className="sortbar">
        <small>{count(view.length)}</small>
        {!custom && !["Albums", "Recently Added"].includes(section) && (
          <Order />
        )}
      </div>
      {!!view.length && (
        <div className="bar">
          <Action
            id="all"
            icon="Play"
            label="Play all"
            onClick={() => engine.start(view, 0)}
          >
            Play
          </Action>
          <Action
            id="random"
            icon="Shuffle"
            label="Shuffle all"
            onClick={() => engine.start(view, 0, true)}
          >
            Shuffle
          </Action>
        </div>
      )}
      {custom && (
        <Action
          id="edit"
          icon="Edit"
          label="Edit playlist"
          className="inline"
          onClick={() => show("edit")}
        >
          Edit playlist
        </Action>
      )}
      {view.length ? (
        <Songs tracks={view} />
      ) : (
        <p>Use the heart or song options to add tracks.</p>
      )}
    </>
  );
}
export function Library() {
  const route = useUI((s) => s.route),
    { tab, section, group } = route;
  useLoop((s) => s.library);
  useLayoutEffect(() => {
    scrollTo(0, route.y);
    enter($("main"), route.motion);
  }, [route]);
  return (
    <>
      {section && (
        <Action
          id="back"
          label="Back"
          className="inline back"
          icon="Back"
          onClick={back}
        >
          {group && tab === "Library" ? section : tab}
        </Action>
      )}
      <div className="between title">
        <h1>{group || section || tab}</h1>
        {!section &&
          !!catalog.items.length &&
          tab !== "Search" &&
          (tab === "Library" ? (
            <Action
              id="addMusic"
              label="Add music"
              icon="Plus"
              className="circle"
              onClick={() => show("addMusic")}
            />
          ) : (
            <Action
              id="new"
              label="New playlist"
              icon="Plus"
              className="circle"
              onClick={createList}
            />
          ))}
      </div>
      <Content key={JSON.stringify([tab, section, group])} />
    </>
  );
}
