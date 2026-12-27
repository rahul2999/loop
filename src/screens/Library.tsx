import { createPortal } from "react-dom";
import { requestName } from "../components/PlaylistPrompt.tsx";
import { useDeferredValue, useMemo, useLayoutEffect } from "react";
import { letterStops, alphabeticalFields } from "../library/letters.ts";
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
  openSettings,
  show,
} from "../stores/navigation.ts";
import { enter } from "../gestures/motion.ts";
import { prefs, change, choices } from "../settings.ts";
import { ordered, groupBy, search } from "../library/catalog.ts";
import type { Track, TextField } from "../types/index.ts";
import { $ } from "../services/dom.ts";

import { albumId, groupName } from "../library/catalog.ts";
import { smart, pathOf } from "../library/discovery.ts";
import { collectionKey } from "../library/preferences.ts";
import { hold } from "../components/Panel.tsx";
import { daily } from "../services/journal.ts";
import {
  explore,
  Discover,
  Pins,
  Folders,
  SmartLists,
  Matches,
} from "./Explore.tsx";
import { collectionMenu, playlistImage } from "./CollectionTools.tsx";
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
  const ready = useUI((s) => s.ready);
  const selected = useUI((s) => s.settings !== null);
  return (
    <>
      {tabs.map((name) => (
        <Action
          key={name}
          id={name}
          icon={name}
          label={name}
          aria-current={!selected && tab === name}
          onClick={() => switchTab(name)}
        >
          {name}
        </Action>
      ))}
      <button
        id="menu"
        data-do="Settings"
        aria-controls="settings"
        aria-current={selected}
        disabled={!ready}
        onClick={openSettings}
      >
        <Icon name="Settings" />
        Settings
      </button>
    </>
  );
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
      <Action
        id="import"
        icon="Files"
        label="Import files"
        onClick={() => open("add")}
      >
        Import files
      </Action>
    </>
  );
}
function Recent() {
  useLoop((s) => s.history);
  const recent = prefs.history ? tracksFor(library.historyIds) : [];
  const title = recent.length ? "Recently Played" : "Recently Added";
  const items = recent.length
    ? recent
    : ordered(catalog.items, "Recently Added").slice(0, 12);
  return (
    <>
      <h2 className="shelf-heading">
        <button onClick={() => push(title)}>
          {title}
          <Icon name="Right" />
        </button>
      </h2>
      <div className="shelf">
        {items.slice(0, 20).map((t, i) => (
          <button
            key={t.id}
            data-do={"recent" + i}
            onClick={() => engine.start(items, i)}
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
      <Pins />
      <div className="group categories">
        {categories.map((name) => {
          const field = fields[name];
          const total = field
            ? new Set(
                tracks.map((t) => (field === "album" ? albumId(t) : t[field])),
              ).size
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
      <Discover />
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
function Songs({
  tracks,
  alphabetical = true,
  context,
}: {
  tracks: Track[];
  alphabetical?: boolean;
  context?: string;
}) {
  const field = alphabetical ? alphabeticalFields[prefs.sort] : undefined;
  const stops = useMemo(
    () => (field ? letterStops(tracks, (t) => t[field]) : []),
    [tracks, field],
  );
  const current = useLoop(() => q.track);
  return (
    <Rows
      count={tracks.length}
      layout="songs"
      stops={stops}
      row={(i) => {
        const t = tracks[i];
        return (
          <div className="between song" key={t.id}>
            <button
              className="row"
              data-do={"song" + i}
              aria-current={current === t || undefined}
              {...hold(() => show("options", t))}
              onClick={() => engine.start(tracks, i, false, context)}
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
      <label className="search-field">
        <Icon name="Search" />
        <input
          type="search"
          placeholder="Songs, artists, albums, playlists or genres"
          aria-label="Search songs"
          value={input}
          onChange={(e) => useUI.setState({ query: e.target.value })}
        />
      </label>
      <Matches query={query} />
      <div id="results">
        {results.length ? (
          <Songs tracks={results} />
        ) : (
          <p>No matching songs. Try another title or artist.</p>
        )}
      </div>
    </>
  );
}
function PlaylistArt({ name, songs }: { name: string; songs: Track[] }) {
  if (name === "Favourites")
    return (
      <div className="cover liked-tile">
        <Icon name="Favourite" fill />
      </div>
    );
  const custom = playlistImage(name);
  if (custom) return custom;
  if (!songs.length)
    return (
      <div className="cover">
        <Icon name="Playlists" />
      </div>
    );
  if (songs.length < 4) return <Cover t={songs[0]} />;
  return (
    <div className="mosaic">
      {songs.slice(0, 4).map((t) => (
        <Cover key={t.id} t={t} />
      ))}
    </div>
  );
}
function Content() {
  const { tab, section, group, rows } = useUI((s) => s.route);
  const tracks = catalog.items;
  useLoop((s) => (section === "Smart" ? s.history : 0));
  if (!tracks.length && tab !== "Playlists")
    return (
      <div className="empty">
        <div className="sleeve" aria-hidden="true">
          <span className="record" />
          <div>
            <Icon name="Mark" />
          </div>
        </div>
        <h2>Bring your music to Loop</h2>
        <p>Choose music from Files to build your library and listen offline.</p>
        <div className="import-actions">
          <ImportButtons />
        </div>
      </div>
    );
  if (tab === "Library" && !section) return <Home />;
  if (tab === "Search" && !section) return <Search />;
  if (!group && section === "Smart") return <SmartLists />;
  if (!group && section === "Folders") return <Folders folder="" />;
  const playlists =
      section === "Playlists" || (!section && tab === "Playlists"),
    field = fields[section];
  if (!group && (playlists || field)) {
    const groups = Array.from(
      field ? groupBy(tracks, field, section === "Albums") : collection(),
    );
    const grid = section === "Albums";
    return (
      <div
        className={
          grid ? "albums" : playlists ? "collection playlists" : "collection"
        }
      >
        <Rows
          initial={rows}
          layout={playlists ? undefined : grid ? "albums" : "groups"}
          stops={
            field
              ? letterStops(groups, ([name]) => groupName(section, name))
              : undefined
          }
          count={groups.length}
          row={(i) => {
            const [name, songs] = groups[i];
            return (
              <button
                key={name}
                className={grid ? "album" : "row"}
                data-do={"group" + i}
                {...hold(() =>
                  collectionMenu(
                    section || "Playlists",
                    name,
                    grid ? ordered(songs, "Albums") : songs,
                  ),
                )}
                onClick={() => push(section || "Playlists", name)}
              >
                {playlists ? (
                  <PlaylistArt name={name} songs={songs} />
                ) : (
                  <Cover t={songs.find((t) => t.art) || songs[0]} />
                )}
                <span>
                  {groupName(section, name)}
                  <small>
                    {grid
                      ? songs[0].albumArtist || songs[0].artist
                      : count(songs.length)}
                  </small>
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
        ? tracks.filter(
            (t) => (field === "album" ? albumId(t) : t[field]) === group,
          )
        : section === "Folders"
          ? tracks.filter((t) => pathOf(t).startsWith(group + "/"))
          : tracks;
  const sortable =
    !custom &&
    !["Albums", "Recently Added", "Recently Played", "Smart"].includes(section);
  const view =
    section === "Smart"
      ? smart(group, tracks, daily.values())
      : section === "Recently Played"
        ? tracksFor(prefs.history ? library.historyIds : [])
        : custom
          ? tracksFor(library.lists[group] || [])
          : ordered(subset, section);
  const context = group ? collectionKey(section, group) : undefined;
  return (
    <>
      {section === "Folders" && <Folders folder={group} />}
      {group && (section === "Albums" || playlists) && (
        <div className="collection-detail">
          {playlists ? (
            <PlaylistArt name={group} songs={view} />
          ) : (
            <Cover t={view.find((t) => t.art) || view[0]} />
          )}
          <div>
            <h1>{groupName(section, group)}</h1>
            {!playlists && <p>{view[0]?.albumArtist || view[0]?.artist}</p>}
          </div>
        </div>
      )}
      <div className="sortbar">
        <small>{count(view.length)}</small>
        {sortable && <Order />}
        <Action
          id="collectionMenu"
          label="Collection options"
          icon="More"
          onClick={() => collectionMenu(section, group, view)}
        />
      </div>
      {!!view.length && (
        <div className="bar">
          <Action
            id="all"
            icon="Play"
            label="Play all"
            onClick={() => engine.start(view, 0, false, context)}
          >
            Play
          </Action>
          <Action
            id="random"
            icon="Shuffle"
            label="Shuffle all"
            onClick={() => engine.start(view, 0, true, context)}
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
        <Songs tracks={view} alphabetical={sortable} context={context} />
      ) : (
        <p>
          {section === "Smart"
            ? "No songs match yet. This mix updates as you listen."
            : section === "Folders"
              ? "Open this folder again to reconnect its songs."
              : "Use the heart or song options to add tracks."}
        </p>
      )}
    </>
  );
}
export function Library() {
  const route = useUI((s) => s.route),
    { tab, section, group } = route;
  useLoop((s) => s.library);
  const title = group
    ? groupName(section, group)
    : section === "Smart"
      ? "Smart playlists"
      : section || tab;
  const detail = group && (section === "Albums" || section === "Playlists");
  useLayoutEffect(() => {
    scrollTo(0, route.y);
    const main = $("main"),
      header = $("header");
    header.classList.remove("compact-title");
    enter(main, route.motion);
    const heading = main.querySelector("h1");
    if (!heading || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        header.classList.toggle(
          "compact-title",
          entry.boundingClientRect.bottom <= header.offsetHeight + 1,
        ),
      { rootMargin: "-" + header.offsetHeight + "px 0px 0px" },
    );
    observer.observe(heading);
    return () => observer.disconnect();
  }, [route]);
  const add =
    tab === "Playlists" || (tab === "Library" && !!catalog.items.length);
  return (
    <>
      {createPortal(
        section ? (
          <Action
            id="back"
            label="Back"
            className="inline back"
            icon="Back"
            onClick={back}
          />
        ) : (
          <strong>
            <Icon name="Mark" />
            Loop
          </strong>
        ),
        $("#leading"),
      )}
      {createPortal(title, $("#small-title"))}
      {createPortal(
        !section &&
          add &&
          (tab === "Library" ? (
            <>
              <Action
                id="tools"
                label="Library tools"
                icon="More"
                onClick={explore}
              />
              <Action
                id="addMusic"
                label="Add music"
                icon="Plus"
                onClick={() => show("addMusic")}
              />
            </>
          ) : (
            <Action
              id="new"
              label="New playlist"
              icon="Plus"
              onClick={() => requestName((name) => createList(name))}
            />
          )),
        $("#trailing"),
      )}
      {!detail && (
        <div className="title">
          <h1>{title}</h1>
        </div>
      )}
      <Content key={JSON.stringify([tab, section, group])} />
    </>
  );
}
