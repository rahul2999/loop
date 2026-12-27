import { useEffect, useState, useMemo, useRef } from "react";
import { useLoop, useClock, engine, q, catalog } from "../stores/playback.ts";
import { parseLyrics } from "../library/discovery.ts";
import { editTrack, fileFor } from "../services/collection.ts";
import { metadata } from "../library/metadata.ts";
import type { Track } from "../types/index.ts";
import { reduced } from "../gestures/motion.ts";
function Timed({ text, t }: { text: string; t: Track }) {
  const lines = useMemo(() => parseLyrics(text), [text]);
  const active = useClock((s) => {
    if (t !== q.track) return -1;
    let start = 0,
      end = lines.length;
    while (start < end) {
      const m = (start + end) >> 1;
      if (lines[m].time <= s.position) start = m + 1;
      else end = m;
    }
    return start - 1;
  });
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({
      block: "center",
      behavior: reduced() ? "auto" : "smooth",
    });
  }, [active]);
  return lines.length ? (
    <div className="lyrics">
      {lines.map((line, i) => (
        <button
          key={i}
          ref={i === active ? current : undefined}
          aria-current={active === i}
          onClick={() => {
            const at = Math.max(0, line.time);
            if (q.track === t) engine.audio.currentTime = at;
            else engine.start([t], 0, false, undefined, at);
          }}
        >
          {line.text}
        </button>
      ))}
    </div>
  ) : (
    <p className="lyrics">{text}</p>
  );
}
export function Lyrics({ track, follow }: { track: Track; follow: boolean }) {
  useLoop((s) => s.playback);
  useLoop((s) => s.library);
  const t = follow ? q.track || track : track;
  const [error, report] = useState("");
  const [raw, set] = useState("");
  useEffect(() => {
    let ok = true;
    set("");
    report("");
    if (!t.lyrics)
      fileFor(t)
        .then((f) => (f ? metadata(f) : undefined))
        .then((item) => {
          if (ok && item?.lyrics) set(item.lyrics);
        })
        .catch(() => {});
    return () => {
      ok = false;
    };
  }, [t]);
  const text = t.lyrics || raw;
  return (
    <>
      <div className="tool-line">
        <strong>{t.title}</strong>
        <label className="file-pick">
          Load LRC
          <input
            type="file"
            accept=".lrc,.txt,text/plain"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                if (f.size > 256000) throw Error();
                const lyrics = (await f.text()).trim();
                if (!lyrics) throw Error();
                await editTrack(t, { lyrics });
                report("");
              } catch {
                report("Choose a readable LRC or text file under 256 KB.");
              }
            }}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {text ? (
        <Timed key={t.id} t={t} text={text} />
      ) : (
        <p>
          Load lyrics from Files or use a song with embedded lyrics. Timed lines
          follow playback. Tap a line to seek.
        </p>
      )}
      {catalog.edits.get(t.id)?.lyrics && (
        <button
          className="wide"
          onClick={async () => {
            try {
              const file = await fileFor(t);
              if (!file) throw Error();
              const lyrics = (await metadata(file)).lyrics;
              await editTrack(t, { lyrics: lyrics || "" });
            } catch {
              report("Could not restore lyrics. Check the original file.");
            }
          }}
        >
          Restore embedded lyrics
        </button>
      )}
    </>
  );
}
