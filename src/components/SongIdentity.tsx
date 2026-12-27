import { useState, useEffect } from "react";
import type { Track } from "../types/index.ts";
import { Cover, Icon } from "./Shared.tsx";
import { catalog } from "../stores/playback.ts";
import { read } from "../database/index.ts";
import { mb } from "../services/collection.ts";

const sources = {
  Offline: { label: "Saved offline", icon: "Offline" },
  Linked: { label: "Linked folder", icon: "Folder" },
  Missing: { label: "File unavailable", icon: "Unavailable" },
} as const;
type Source = keyof typeof sources;

function SourceMark({
  source,
  expanded,
}: {
  source?: Source;
  expanded: boolean;
}) {
  if (!source) return null;
  const { label, icon } = sources[source];
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="source-mark"
      data-source={source}
    >
      <Icon name={icon} />
      {expanded && label}
    </span>
  );
}

// Read only the selected file's stored size. An icon in the options sheet
// should never spin up a decoder or scan the rest of the collection.
export function MenuIdentity({ t }: { t: Track }) {
  const linked = catalog.sources.has(t.id);
  const [copy, setCopy] = useState<Source>();
  useEffect(() => {
    if (linked) return;
    let active = true;
    read("audio", t.id)
      .then((f) => {
        if (active)
          setCopy(f?.size && f.size === t.size ? "Offline" : "Missing");
      })
      .catch(() => {
        if (active) setCopy("Missing");
      });
    return () => {
      active = false;
    };
  }, [t.id, t.size, linked]);
  return <SongIdentity t={t} source={linked ? "Linked" : copy} />;
}

export function SongIdentity({
  t,
  source,
  expanded = false,
}: {
  t: Track;
  source?: Source;
  expanded?: boolean;
}) {
  const subtitle = [
    t.artist !== "Unknown artist" && t.artist,
    t.album !== "Unknown album" && t.album,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <Cover t={t} />
      <div className="song-heading">
        <div className="song-name">
          <h2>{t.title}</h2>
          {!expanded && <SourceMark source={source} expanded={false} />}
        </div>
        <p>
          {subtitle || (t.genre !== "Unknown genre" ? t.genre : mb(t.size))}
        </p>
        {expanded && <SourceMark source={source} expanded />}
      </div>
    </>
  );
}
