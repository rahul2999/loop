import { useEffect, useState, useMemo } from "react";
import type { Track } from "../types/index.ts";
import {
  panel,
  closePanel,
  leaveMenus,
  RowButton,
  undo,
  visit,
} from "../components/Panel.tsx";
import { SongIdentity } from "../components/SongIdentity.tsx";
import { Cover, Details, Icon } from "../components/Shared.tsx";
import { requestName } from "../components/PlaylistPrompt.tsx";
import {
  catalog,
  engine,
  favourites,
  library,
  save,
  render,
  useLoop,
  q,
  queueChanged,
  notice,
} from "../stores/playback.ts";
import { search, albumId, groupName } from "../library/catalog.ts";
import { pathOf, totals } from "../library/discovery.ts";
import {
  validatedEdit,
  collectionKey,
  trackKey,
} from "../library/preferences.ts";
import { daily, pins, places, covers } from "../services/journal.ts";
import {
  mb,
  inspect,
  coverImage,
  editTrack,
  removeSongs,
  reconnect,
  playableOffline,
  audit,
  persistExtras,
} from "../services/collection.ts";
import { clock } from "../services/transport.ts";
import { prefs } from "../settings.ts";

const fail = () =>
  notice("Could not save changes. Check available storage.", "error");
export function savePlaylist(tracks: Track[]) {
  requestName((name) => {
    library.lists[name] = [...new Set(tracks.map((t) => t.id))];
    save();
    render();
    closePanel();
  });
}
async function remove(tracks: Track[]) {
  if (
    !confirm(
      "Remove " +
        tracks.length +
        " song" +
        (tracks.length === 1 ? "" : "s") +
        " from Loop? Original files and playlist references will stay.",
    )
  )
    return;
  try {
    const restore = await removeSongs(tracks);
    leaveMenus();
    undo("Removed from Loop", () => restore().catch(fail));
  } catch {
    leaveMenus();
    fail();
  }
}
function Picker({
  tracks,
  pick,
}: {
  tracks: Track[];
  pick?: (t: Track) => void;
}) {
  const [selected, set] = useState(new Set<Track>()),
    [query, filter] = useState(""),
    [limit, more] = useState(60);
  const results = useMemo(() => search(tracks, query), [tracks, query]);
  function toggle(t: Track) {
    const next = new Set(selected);
    if (next.has(t)) next.delete(t);
    else next.add(t);
    set(next);
  }
  return (
    <>
      <input
        className="tool-input"
        type="search"
        placeholder="Find songs"
        aria-label="Find songs"
        value={query}
        onChange={(e) => filter(e.target.value)}
      />
      {!pick && (
        <div className="tool-line sticky">
          <button
            onClick={() => set(selected.size ? new Set() : new Set(results))}
          >
            {selected.size ? "Deselect all" : "Select all"}
          </button>
          <button
            disabled={!selected.size}
            className="strong"
            onClick={() =>
              panel("Selected songs", <Batch tracks={[...selected]} />)
            }
          >
            Actions · {selected.size}
          </button>
        </div>
      )}
      <div className="tool-group">
        {results.slice(0, limit).map((t) => (
          <button
            className="row choose"
            key={t.id}
            aria-pressed={pick ? undefined : selected.has(t)}
            onClick={() => (pick ? pick(t) : toggle(t))}
          >
            <Cover t={t} />
            <Details t={t} />
            {selected.has(t) && <Icon name="Check" />}
          </button>
        ))}
      </div>
      {results.length > limit && (
        <button className="wide" onClick={() => more(limit + 100)}>
          Show more
        </button>
      )}
      {!results.length && <p>No matching songs.</p>}
    </>
  );
}
export function selectSongs(tracks: Track[]) {
  panel("Select songs", <Picker tracks={tracks} />);
}
function Batch({ tracks }: { tracks: Track[] }) {
  return (
    <>
      <p>{tracks.length} selected</p>
      <div className="tool-group">
        <RowButton
          onClick={() => {
            if (!q.track) engine.start(tracks, 0);
            else {
              q.append(tracks);
              queueChanged();
            }
            closePanel();
          }}
        >
          {q.track ? "Add to queue" : "Play selection"}
        </RowButton>
        <RowButton onClick={() => savePlaylist(tracks)}>New playlist</RowButton>
        {Object.keys(library.lists).map((k) => (
          <RowButton
            key={k}
            onClick={() => {
              library.lists[k] = [
                ...new Set([...library.lists[k], ...tracks.map((t) => t.id)]),
              ];
              save();
              render();
              closePanel();
            }}
          >
            Add to {k}
          </RowButton>
        ))}
      </div>
      <button className="wide destructive" onClick={() => remove(tracks)}>
        Remove from Loop
      </button>
    </>
  );
}
export function ImagePicker({ set }: { set: (image: string) => void }) {
  const [error, message] = useState("");
  return (
    <>
      <label className="file-pick">
        Choose image
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              set(await coverImage(f));
              message("");
            } catch {
              message("Choose a readable JPEG, PNG, GIF or WebP up to 16 MB.");
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function EditTrack({ t }: { t: Track }) {
  const [image, set] = useState(""),
    [error, message] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const edit = validatedEdit(t, new FormData(e.currentTarget));
        if (image) edit.image = image;
        try {
          await editTrack(t, edit);
          closePanel();
        } catch {
          message("Could not save changes.");
        }
      }}
    >
      <div className="tool-line">
        {image ? (
          <img className="edit-art" src={image} alt="New cover" />
        ) : (
          <Cover t={t} kind="edit-art" />
        )}
        <ImagePicker set={set} />
      </div>
      <div className="tool-group">
        {(["title", "artist", "album", "albumArtist", "genre"] as const).map(
          (key, i) => (
            <label className="edit-field" key={key}>
              {["Title", "Artist", "Album", "Album artist", "Genre"][i]}
              <input
                name={key}
                maxLength={4096}
                defaultValue={t[key] || ""}
                required={key === "title"}
              />
            </label>
          ),
        )}
      </div>
      <p>
        Edits stay in Loop. Use the same album artist to group a compilation.
      </p>
      {error && <p role="alert">{error}</p>}
      <button className="wide strong">Save changes</button>
    </form>
  );
}
type Fact = [string, string | undefined];
function Facts({ rows }: { rows: Fact[] }) {
  const visible = rows.filter(([, value]) => value);
  return visible.length ? (
    <dl className="facts">
      {visible.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  ) : null;
}

function TrackInfo({ t }: { t: Track }) {
  const [data, set] = useState<Awaited<ReturnType<typeof inspect>>>(),
    [error, failed] = useState(false);
  useEffect(() => {
    let active = true;
    inspect(t)
      .then((value) => {
        if (active) set(value);
      })
      .catch(() => {
        if (active) failed(true);
      });
    return () => {
      active = false;
    };
  }, [t]);
  const stats = useMemo(() => totals(daily.values()).get(t.id), [t]);
  const raw = data?.raw;
  const seconds = data?.seconds || t.duration;
  const rate = raw?.bitrate || (seconds ? (8 * t.size) / seconds : 0);
  const ext = data?.file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1].toUpperCase();
  const linked = catalog.sources.has(t.id);
  const missing =
    error || (!!data && (!data.file.size || data.file.size !== t.size));
  const source = missing
    ? "Missing"
    : linked
      ? "Linked"
      : data
        ? "Offline"
        : undefined;
  const audio: Fact[] = [
    ["Codec", raw?.codec !== ext ? raw?.codec : undefined],
    ["Average bitrate", rate ? Math.round(rate / 1000) + " kb/s" : undefined],
    [
      "Sample rate",
      raw?.sampleRate ? raw.sampleRate.toLocaleString() + " Hz" : undefined,
    ],
    ["Bit depth", raw?.bitDepth ? raw.bitDepth + " bit" : undefined],
    ["Track gain", raw?.gain !== undefined ? raw.gain + " dB" : undefined],
  ];
  const libraryFacts: Fact[] = [
    ["Album artist", t.albumArtist !== t.artist ? t.albumArtist : undefined],
    ["Genre", t.genre !== "Unknown genre" ? t.genre : undefined],
    ["Disc", t.disc ? String(t.disc) : undefined],
    ["Track", t.number ? String(t.number) : undefined],
    ["Added", new Date(t.added).toLocaleDateString()],
    ["Plays", String(stats?.plays || 0)],
    [
      "Last played",
      stats?.last ? new Date(stats.last).toLocaleString() : undefined,
    ],
  ];
  const file: Fact[] = [
    ["Filename", data?.file.name],
    ["Path", pathOf(t)],
    ["Artwork", data?.dimensions],
  ];
  return (
    <section className="track-info">
      <div className="track-heading">
        <SongIdentity t={t} source={source} expanded />
      </div>
      {missing && (
        <p role="alert">Reconnect the folder or import this file again.</p>
      )}
      <dl className="track-metrics">
        <div>
          <dt>Format</dt>
          <dd>{ext || raw?.codec || "—"}</dd>
        </div>
        <div>
          <dt>Duration</dt>
          <dd>{seconds ? clock(seconds) : "—"}</dd>
        </div>
        <div>
          <dt>Size</dt>
          <dd>{mb(t.size)}</dd>
        </div>
      </dl>
      <div className="tool-group">
        <RowButton onClick={() => panel("Edit details", <EditTrack t={t} />)}>
          Edit details & artwork
        </RowButton>
        {(t.artist !== "Unknown artist" || t.album !== "Unknown album") && (
          <div className="track-links">
            {t.artist !== "Unknown artist" && (
              <button
                aria-label="Go to artist"
                onClick={() => visit("Artists", t.artist)}
              >
                <Icon name="Artists" />
                Artist
              </button>
            )}
            {t.album !== "Unknown album" && (
              <button
                aria-label="Go to album"
                onClick={() => visit("Albums", albumId(t))}
              >
                <Icon name="Albums" />
                Album
              </button>
            )}
          </div>
        )}
      </div>
      {audio.some(([, v]) => v) && (
        <>
          <h2>Audio</h2>
          <Facts rows={audio} />
        </>
      )}
      <h2>Library</h2>
      <Facts rows={libraryFacts} />
      {file.some(([, v]) => v) && (
        <details className="track-file">
          <summary>
            File details
            <Icon name="Right" />
          </summary>
          <Facts rows={file} />
        </details>
      )}
      <button className="wide destructive" onClick={() => remove([t])}>
        Remove from Loop
      </button>
    </section>
  );
}
export const info = (t: Track) =>
  panel("Song information", <TrackInfo t={t} />);
export function resumeSong(t: Track) {
  const pos = prefs.remember ? places.get(trackKey(t))?.position : 0;
  return pos && pos > 2 ? (
    <button
      className="row"
      onClick={() => {
        leaveMenus();
        engine.start([t], 0, false, undefined, pos);
      }}
    >
      <Icon name="Play" />
      Resume at {clock(pos)}
    </button>
  ) : null;
}
export function playlistImage(name: string) {
  const image = covers.get(name);
  return image ? (
    <div className="cover">
      <img alt="" src={image} />
    </div>
  ) : null;
}
function Artwork({ name }: { name: string }) {
  const [image, set] = useState(covers.get(name) || "");
  return (
    <>
      <div className="cover custom-image">
        {image ? (
          <img src={image} alt="Playlist cover" />
        ) : (
          <Icon name="Playlists" />
        )}
      </div>
      <ImagePicker set={set} />
      <button
        className="wide"
        onClick={() => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 600;
          const context = canvas.getContext("2d")!;
          const hue = Array.from(name).reduce(
            (n, c) => (n * 31 + c.charCodeAt(0)) % 360,
            0,
          );
          const g = context.createLinearGradient(0, 0, 600, 600);
          g.addColorStop(0, "hsl(" + hue + ",42%,74%)");
          g.addColorStop(1, "hsl(" + (hue + 55) + ",38%,19%)");
          context.fillStyle = g;
          context.fillRect(0, 0, 600, 600);
          context.strokeStyle = "#ffffff44";
          context.lineWidth = 3;
          for (let i = 0; i < 10; i++) {
            context.beginPath();
            context.arc(468, 120, 40 + i * 27, 0, Math.PI * 2);
            context.stroke();
          }
          context.fillStyle = "#fff";
          context.font = "bold 64px system-ui";
          context.fillText(name.slice(0, 24), 42, 530, 516);
          set(canvas.toDataURL("image/jpeg", 0.9));
        }}
      >
        Generate minimalist cover
      </button>
      <button className="wide" onClick={() => set("")}>
        Use song artwork
      </button>
      <button
        className="wide strong"
        onClick={() => {
          if (image) covers.set(name, image);
          else covers.delete(name);
          void persistExtras();
          closePanel();
        }}
      >
        Save artwork
      </button>
    </>
  );
}
function Offline({ tracks, missing }: { tracks: Track[]; missing: number }) {
  const [n, set] = useState(0),
    [bad, report] = useState<Track[]>();
  useEffect(() => {
    let running = true;
    const check = async () => {
      const failed: Track[] = [];
      for (let i = 0; i < tracks.length && running; i++) {
        if (!(await playableOffline(tracks[i]))) failed.push(tracks[i]);
        if (running) set(i + 1);
      }
      if (running) report(failed);
    };
    void check();
    return () => {
      running = false;
    };
  }, [tracks]);
  return (
    <>
      <div className="metric">
        <strong>
          {bad ? tracks.length - bad.length : n} / {tracks.length + missing}
        </strong>
        {bad ? "Available offline" : "Checking local files…"}
      </div>
      <p>
        {bad
          ? "Checked stored audio and readable duration. Linked files need an offline copy."
          : "Closing this check cancels it."}
      </p>
      {missing > 0 && (
        <p>
          {missing} missing references. Use Library health to reconnect them.
        </p>
      )}
      {bad?.map((t) => (
        <p key={t.id}>
          {t.title} · {t.artist}
        </p>
      ))}
    </>
  );
}
export function collectionMenu(
  section: string,
  group: string,
  tracks: Track[],
) {
  const pin = pins.find((p) => p.section === section && p.group === group);
  const list =
    (section === "Playlists" || section === "Favourites") &&
    (group === "Favourites" || section === "Favourites")
      ? [...favourites]
      : section === "Playlists"
        ? library.lists[group]
        : undefined;
  const key = collectionKey(section, group);
  const bookmark = prefs.remember ? places.get(key) : undefined;
  const index = bookmark ? tracks.findIndex((t) => t.id === bookmark.id) : -1;
  panel(
    group ? groupName(section, group) : section,
    <>
      <div className="tool-group">
        {bookmark && index >= 0 && (
          <RowButton
            onClick={() => {
              leaveMenus();
              engine.start(tracks, index, false, key, bookmark.position);
            }}
          >
            Resume {tracks[index].title} · {clock(bookmark.position)}
          </RowButton>
        )}
        {!!group && (
          <RowButton
            onClick={async () => {
              if (pin) pins.splice(pins.indexOf(pin), 1);
              else pins.push({ section, group });
              await persistExtras();
              closePanel();
            }}
          >
            {pin ? "Unpin from Library" : "Pin to Library"}
          </RowButton>
        )}
        {list && section === "Playlists" && group !== "Favourites" && (
          <RowButton
            onClick={() => panel("Playlist artwork", <Artwork name={group} />)}
          >
            Playlist artwork
          </RowButton>
        )}
        <RowButton
          disabled={!tracks.length}
          onClick={() => selectSongs(tracks)}
        >
          Select songs
        </RowButton>
        <RowButton
          onClick={() =>
            panel(
              "Offline check",
              <Offline
                tracks={tracks}
                missing={Math.max(0, (list?.length || 0) - tracks.length)}
              />,
            )
          }
        >
          Check offline availability
        </RowButton>
        <RowButton
          disabled={!tracks.length}
          onClick={() => savePlaylist(tracks)}
        >
          Save as playlist
        </RowButton>
        <RowButton
          disabled={!tracks.length}
          onClick={() => {
            if (!q.track) engine.start(tracks, 0, false, key);
            else {
              q.append(tracks);
              queueChanged();
            }
            closePanel();
          }}
        >
          {q.track ? "Add to queue" : "Play now"}
        </RowButton>
      </div>
    </>,
  );
}
export function LibraryHealth() {
  const [report, set] = useState<Awaited<ReturnType<typeof audit>>>(),
    [done, progress] = useState(0);
  const revision = useLoop((s) => s.library);
  useEffect(() => {
    let active = true;
    void audit(
      (n) => {
        if (active && (n === 1 || n % 20 === 0)) progress(n);
      },
      () => !active,
    ).then((r) => {
      if (active) set(r);
    });
    return () => {
      active = false;
    };
  }, [revision]);
  const missingArt = report
    ? catalog.items.filter((t) => !t.coverSource?.picture && !t.picture)
    : [];
  const incomplete = report
    ? catalog.items.filter((t) =>
        [t.artist, t.album, t.genre].some((v) => v.startsWith("Unknown ")),
      )
    : [];
  return (
    <>
      <p>
        Compare same-size files byte for byte. No files are deleted
        automatically.
      </p>
      {!report ? (
        <p role="status">
          Checking {done} of {catalog.items.length}…
        </p>
      ) : (
        <>
          <div className="tool-group">
            <RowButton
              disabled={!missingArt.length}
              onClick={() =>
                panel(
                  "Missing artwork",
                  <Picker tracks={missingArt} pick={info} />,
                )
              }
            >
              Missing artwork · {missingArt.length}
            </RowButton>
            <RowButton
              disabled={!incomplete.length}
              onClick={() =>
                panel(
                  "Missing tags",
                  <Picker tracks={incomplete} pick={info} />,
                )
              }
            >
              Incomplete tags · {incomplete.length}
            </RowButton>
          </div>
          <h2>Missing files or references · {report.missing.length}</h2>
          <p>
            Import moved files first, then tap a missing item to reconnect
            favourites and playlists. Existing offline copies are kept.
          </p>
          <div className="tool-group">
            {report.missing.map((id) => (
              <RowButton
                key={id}
                onClick={() =>
                  panel(
                    "Choose replacement",
                    <Picker
                      tracks={catalog.items.filter((t) => t.id !== id)}
                      pick={async (t) => {
                        if (
                          !confirm("Reconnect references to " + t.title + "?")
                        )
                          return;
                        try {
                          await reconnect(id, t);
                          closePanel();
                        } catch {
                          closePanel();
                          fail();
                        }
                      }}
                    />,
                  )
                }
              >
                {id.replace(/^folder:/, "")}
              </RowButton>
            ))}
          </div>
          <h2>Exact duplicates · {report.duplicates.length}</h2>
          {report.duplicates.map((group) => (
            <div className="tool-group" key={group[0].id}>
              {group.map((t) => (
                <RowButton key={t.id} onClick={() => info(t)}>
                  {t.title}
                  <small>{pathOf(t) || t.id}</small>
                </RowButton>
              ))}
            </div>
          ))}
        </>
      )}
    </>
  );
}
export function StorageBreakdown() {
  const [by, set] = useState("Album"),
    [limit, more] = useState(40);
  const sizes = new Map<string, number>();
  let total = 0;
  for (const t of catalog.items) {
    if (catalog.sources.has(t.id)) continue;
    const ext = (pathOf(t) || t.id).match(/\.([a-z\d]{2,5})(?:"|$)/i)?.[1];
    const key =
      by === "Album"
        ? t.album + " · " + (t.albumArtist || t.artist)
        : by === "Artist"
          ? t.artist
          : ext?.toUpperCase() || t.codec || "Other";
    sizes.set(key, t.size + (sizes.get(key) || 0));
    total += t.size;
  }
  return (
    <>
      <div className="metric">
        <strong>{mb(total)}</strong>Offline audio
      </div>
      <div className="segments">
        {["Album", "Artist", "Format"].map((k) => (
          <button key={k} aria-pressed={by === k} onClick={() => set(k)}>
            {k}
          </button>
        ))}
      </div>
      <dl className="facts">
        {[...sizes]
          .sort((a, b) => b[1] - a[1])
          .slice(0, limit)
          .map(([name, size]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{mb(size)}</dd>
            </div>
          ))}
      </dl>
      {sizes.size > limit && (
        <button className="wide" onClick={() => more(limit + 80)}>
          Show more
        </button>
      )}
    </>
  );
}
