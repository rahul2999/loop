import { memo, useState } from "react";
import { panel, RowButton, visit, hold } from "../components/Panel.tsx";
import { groupName, normalise, albumId, ordered } from "../library/catalog.ts";
import { smartNames, pathOf } from "../library/discovery.ts";
import { catalog, library, useLoop } from "../stores/playback.ts";
import { pins } from "../services/journal.ts";
import { Icon } from "../components/Shared.tsx";
import {
  collectionMenu,
  LibraryHealth,
  selectSongs,
  StorageBreakdown,
} from "./CollectionTools.tsx";
import { ListeningModes, PerfectLength } from "./Listening.tsx";
import { Replay } from "./Replay.tsx";
import type { Track } from "../types/index.ts";

export function explore() {
  panel(
    "Library tools",
    <>
      <div className="tool-group">
        <RowButton onClick={() => visit("Folders")}>
          Folders<small>Browse by location in Files</small>
        </RowButton>
        <RowButton onClick={() => visit("Smart")}>Smart playlists</RowButton>
        <RowButton onClick={() => panel("Perfect Length", <PerfectLength />)}>
          Perfect Length
        </RowButton>
        <RowButton onClick={() => panel("Listening modes", <ListeningModes />)}>
          Listening modes
        </RowButton>
        <RowButton onClick={() => panel("Loop Replay", <Replay />)}>
          Loop Replay
        </RowButton>
      </div>
      <h2>Manage</h2>
      <div className="tool-group">
        <RowButton onClick={() => selectSongs(ordered(catalog.items))}>
          Select songs
        </RowButton>
        <RowButton onClick={() => panel("Library health", <LibraryHealth />)}>
          Library health
        </RowButton>
        <RowButton onClick={() => panel("Storage", <StorageBreakdown />)}>
          Storage breakdown
        </RowButton>
      </div>
    </>,
  );
}
export function Discover() {
  return (
    <>
      <div className="discovery">
        <button onClick={() => visit("Folders")}>
          <Icon name="Folder" />
          Folders
        </button>
        <button onClick={() => visit("Smart")}>
          <Icon name="Playlists" />
          Smart mixes
        </button>
        <button onClick={() => panel("Loop Replay", <Replay />)}>
          <Icon name="Sound" />
          Replay
        </button>
      </div>
    </>
  );
}
export function Pins() {
  return pins.length ? (
    <div className="pins horizontal">
      {pins.map(({ section, group }) => (
        <button
          key={JSON.stringify([section, group])}
          onClick={() => visit(section, group)}
        >
          <Icon
            name={
              section === "Artists"
                ? "Artists"
                : section === "Albums"
                  ? "Albums"
                  : section === "Folders"
                    ? "Folder"
                    : "Playlists"
            }
          />
          <span>{groupName(section, group)}</span>
        </button>
      ))}
    </div>
  ) : null;
}
export function SmartLists() {
  return (
    <>
      <div className="group categories">
        {smartNames.map((k, i) => (
          <button className="row" key={k} onClick={() => visit("Smart", k)}>
            <Icon
              name={
                i === 4
                  ? "Timer"
                  : i === 2
                    ? "Favourite"
                    : i === 3
                      ? "Recently Added"
                      : "Songs"
              }
            />
            <span>{k}</span>
            <Icon name="Right" />
          </button>
        ))}
      </div>
      <button
        className="wide"
        onClick={() => panel("Perfect Length", <PerfectLength />)}
      >
        Create a timed mix
      </button>
      <p>
        Forgotten Favourites looks back 30 days. Time Capsule brings back songs
        played at least three times and left unheard for 90 days.
      </p>
    </>
  );
}
export function Folders({ folder }: { folder: string }) {
  const prefix = folder ? folder + "/" : "";
  const children = new Map<string, Track[]>();
  for (const t of catalog.items) {
    const path = pathOf(t);
    if (!path.startsWith(prefix)) continue;
    const remainder = path.slice(prefix.length),
      i = remainder.indexOf("/");
    if (i < 0) continue;
    const k = remainder.slice(0, i);
    if (!children.has(k)) children.set(k, []);
    children.get(k)!.push(t);
  }
  if (!children.size)
    return folder ? null : (
      <p>
        Use Open folder to keep the original folder structure. Individually
        imported files are in Songs.
      </p>
    );
  return (
    <div className="collection">
      {[...children]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, tracks]) => (
          <button
            className="row"
            key={name}
            {...hold(() => collectionMenu("Folders", prefix + name, tracks))}
            onClick={() => visit("Folders", prefix + name)}
          >
            <Icon name="Folder" />
            <span>
              {name}
              <small>{tracks.length} songs</small>
            </span>
            <Icon name="Right" />
          </button>
        ))}
    </div>
  );
}
function MatchedList({
  name,
  items,
}: {
  name: string;
  items: [string, string][];
}) {
  const [limit, increase] = useState(12);
  return (
    <>
      <h2>{name}</h2>
      <div className="pins horizontal">
        {items.slice(0, limit).map(([k, v]) => (
          <button key={k} onClick={() => visit(name, k)}>
            <span>{v}</span>
          </button>
        ))}
        {limit < items.length && (
          <button onClick={() => increase(limit + 24)}>
            Show more · {items.length - limit}
          </button>
        )}
      </div>
    </>
  );
}
export const Matches = memo(function Matches({ query }: { query: string }) {
  useLoop((s) => s.library);
  const term = normalise(query.trim());
  if (!term) return null;
  const albums = new Map<string, string>(),
    artists = new Set<string>();
  for (const t of catalog.items) {
    if (normalise(t.artist).includes(term)) artists.add(t.artist);
    if (normalise(t.album).includes(term))
      albums.set(albumId(t), t.album + " · " + (t.albumArtist || t.artist));
  }
  const lists = Object.keys(library.lists).filter((k) =>
    normalise(k).includes(term),
  );
  const groups: [string, [string, string][]][] = [
    ["Artists", [...artists].map((k) => [k, k])],
    ["Albums", [...albums]],
    ["Playlists", lists.map((k) => [k, k])],
  ];
  return (
    <>
      {groups.map(([name, items]) =>
        items.length ? (
          <MatchedList key={name + term} name={name} items={items} />
        ) : null,
      )}
      <h2>Songs</h2>
    </>
  );
});
