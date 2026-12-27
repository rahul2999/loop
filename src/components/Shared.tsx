import { useState, type ComponentProps } from "react";
import { paths } from "./paths.ts";
import { artwork, useLoop } from "../stores/playback.ts";
import type { Track } from "../types/index.ts";

export type Glyph = keyof typeof paths;
export function Icon({ name, fill = false }: { name: Glyph; fill?: boolean }) {
  const solid = [
    "Play",
    "Pause",
    "Next",
    "Previous",
    "Songs",
    "Library",
    "Playlists",
    "PlayNext",
  ].includes(name);
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={name === "More" ? 3.4 : solid ? 0.65 : 1.85}
      strokeLinejoin="round"
      strokeLinecap="round"
      fill={fill || solid ? "currentColor" : "none"}
    >
      <path d={paths[name]} fillRule="evenodd" />
    </svg>
  );
}
export function Action({
  id,
  label,
  icon,
  children,
  ...props
}: ComponentProps<"button"> & { id: string; label: string; icon?: Glyph }) {
  return (
    <button data-do={id} aria-label={label} {...props}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
export function Details({ t }: { t: Track }) {
  return (
    <span>
      {t.title}
      <small>{t.artist}</small>
    </span>
  );
}
export function Cover({
  t,
  kind = "",
  onLoad,
}: {
  t?: Track;
  kind?: string;
  onLoad?: (image: HTMLImageElement) => void;
}) {
  useLoop((s) => s.art);
  const [failed, setFailed] = useState<string>();
  const source = t?.coverSource || t;
  const url = source?.art;
  return (
    <div className={"cover " + kind} data-cover={t?.coverKey || 0}>
      {url && source && failed !== url ? (
        <img
          key={url}
          src={url}
          loading={kind ? "eager" : "lazy"}
          decoding="async"
          width="100"
          height="100"
          alt=""
          onLoad={(e) => onLoad?.(e.currentTarget)}
          onError={() => {
            setFailed(url);
            artwork.recover(source);
          }}
        />
      ) : (
        <span aria-hidden="true" className="record" />
      )}
    </div>
  );
}
