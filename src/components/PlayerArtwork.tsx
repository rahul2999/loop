import { useLayoutEffect, useRef, useState } from "react";
import { Cover } from "./Shared.tsx";
import { sampleCover } from "../library/palette.ts";
import { player } from "../stores/navigation.ts";
import { engine, useLoop } from "../stores/playback.ts";
import { prefs } from "../settings.ts";
import { artworkZoom, reduced } from "../gestures/motion.ts";
import type { Track } from "../types/index.ts";

// The mini-player already decodes the active cover. Reuse its image for
// both surfaces, even if the full player has never been opened.
export function usePlayerColours(track?: Track) {
  useLoop((s) => s.art);
  const source = track?.coverSource || track;
  const picture = prefs.tint ? source?.picture : null;
  const url = source?.art;
  useLayoutEffect(() => {
    if (!picture || !url) return;
    const mini = document.getElementById("mini")!;
    const image = mini.querySelector<HTMLImageElement>(".mini-art img");
    if (!image || image.src !== url) return;
    const surfaces = [mini, player];
    let keys: string[] = [];
    const apply = () => {
      if (!image.isConnected || image.src !== url) return;
      const colours = sampleCover(picture, image);
      if (!colours) return;
      keys = Object.keys(colours);
      for (const node of surfaces) {
        for (const [key, value] of Object.entries(colours))
          node.style.setProperty(key, value);
        node.dataset.adaptive = "";
      }
    };
    if (image.complete) apply();
    else image.addEventListener("load", apply, { once: true });
    return () => {
      image.removeEventListener("load", apply);
      for (const node of surfaces) {
        delete node.dataset.adaptive;
        for (const key of keys) node.style.removeProperty(key);
      }
    };
  }, [picture, url]);
}
export function PlayerArtwork({ track }: { track: Track }) {
  const [immersive, expand] = useState(false);
  const hero = useRef<HTMLButtonElement>(null);
  const previous = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    if (hero.current && previous.current)
      artworkZoom(hero.current, previous.current);
    previous.current = null;
  }, [immersive]);
  return (
    <button
      ref={hero}
      className={"hero" + (immersive ? " immersive" : "")}
      data-interactive={prefs.interactiveArt || undefined}
      data-paused={engine.audio.paused || undefined}
      aria-label={immersive ? "Show controls" : "Hide controls"}
      onClick={(e) => {
        if (prefs.interactiveArt && !reduced())
          previous.current = e.currentTarget.getBoundingClientRect();
        expand(!immersive);
      }}
    >
      <Cover t={track} kind="art-face" />
    </button>
  );
}
