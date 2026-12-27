import { useState } from "react";
import { catalog, useLoop } from "../stores/playback.ts";
import { daily } from "../services/journal.ts";
import { localDate, totals } from "../library/discovery.ts";
import { prefs } from "../settings.ts";
import { Cover } from "../components/Shared.tsx";
import { info } from "./CollectionTools.tsx";
import { visit } from "../components/Panel.tsx";
const periods = ["Day", "Week", "Month", "Year", "All"];
const time = (s: number) =>
  s < 60
    ? Math.floor(s) + " sec"
    : s < 3600
      ? Math.floor(s / 60) + " min"
      : Math.floor(s / 3600) + "h " + Math.floor((s % 3600) / 60) + "m";
const top = (m: Map<string, number>) =>
  [...m].sort((a, b) => b[1] - a[1]).slice(0, 5);
function Ranking({
  title,
  scores,
  section,
}: {
  title: string;
  scores: Map<string, number>;
  section: string;
}) {
  return scores.size ? (
    <>
      <h2>{title}</h2>
      <div className="tool-group">
        {top(scores).map(([k, v], i) => (
          <button className="rank" key={k} onClick={() => visit(section, k)}>
            <b>{i + 1}</b>
            <span>{k}</span>
            <small>{v} plays</small>
          </button>
        ))}
      </div>
    </>
  ) : null;
}
function Calendar({ days, year }: { days: Map<string, number>; year: number }) {
  const first = new Date(year, 0, 1),
    cells = [];
  for (
    let d = new Date(first);
    d.getFullYear() === year;
    d.setDate(d.getDate() + 1)
  ) {
    const key = localDate(d),
      n = days.get(key) || 0;
    cells.push(
      <i
        key={key}
        title={key + " · " + time(n)}
        style={{
          opacity: n ? Math.min(1, 0.32 + n / 7200) : 0.08,
          gridRow: d.getDay() + 1,
        }}
      />,
    );
  }
  return (
    <>
      <h2>Activity · {year}</h2>
      <div
        role="img"
        aria-label={days.size + " listening days in " + year}
        className="calendar"
      >
        {cells}
      </div>
      <small>
        {days.size} listening days · Darker squares mean more minutes
      </small>
    </>
  );
}
export function Replay() {
  useLoop((s) => s.history);
  const [period, select] = useState("Year"),
    [year, setYear] = useState(new Date().getFullYear());
  const now = new Date(),
    today = localDate(now),
    week = new Date(now);
  week.setDate(now.getDate() - 6);
  const weekStart = localDate(week),
    month = today.slice(0, 7),
    days = new Map<string, number>(),
    years = new Set([now.getFullYear()]);
  const records = [];
  for (const e of daily.values()) {
    const y = Number(e.day.slice(0, 4));
    years.add(y);
    if (y === year) days.set(e.day, (days.get(e.day) || 0) + e.seconds);
    if (
      period === "Day"
        ? e.day === today
        : period === "Week"
          ? e.day >= weekStart && e.day <= today
          : period === "Month"
            ? e.day.startsWith(month)
            : period === "Year"
              ? y === year
              : true
    )
      records.push(e);
  }
  const stats = totals(records),
    artists = new Map<string, number>(),
    genres = new Map<string, number>();
  let seconds = 0,
    plays = 0;
  const songs: (import("../types/index.ts").Daily & {
    t: import("../types/index.ts").Track;
  })[] = [];
  for (const v of stats.values()) {
    seconds += v.seconds;
    plays += v.plays;
    const t = catalog.find(v.id);
    if (!t) continue;
    songs.push({ t, ...v });
    if (!v.plays) continue;
    artists.set(t.artist, (artists.get(t.artist) || 0) + v.plays);
    genres.set(t.genre, (genres.get(t.genre) || 0) + v.plays);
  }
  return (
    <>
      <div className="segments">
        {periods.map((p) => (
          <button key={p} aria-pressed={period === p} onClick={() => select(p)}>
            {p}
          </button>
        ))}
      </div>
      <div className="replay-card">
        <div className="tool-line">
          <span>Loop Replay</span>
          {period === "Year" ? (
            <select
              aria-label="Replay year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {[...years]
                .sort()
                .reverse()
                .map((y) => (
                  <option key={y}>{y}</option>
                ))}
            </select>
          ) : (
            <span>
              {period === "Week"
                ? "Last 7 days"
                : period === "Day"
                  ? "Today"
                  : period === "Month"
                    ? "This month"
                    : "All time"}
            </span>
          )}
        </div>
        <strong>{time(seconds)}</strong>
        <span>
          {plays} plays · {stats.size} songs
        </span>
      </div>
      {!prefs.history && (
        <p>
          Tracking is paused. Enable Listening history in Settings → Library to
          continue.
        </p>
      )}
      {!records.length && (
        <p>
          Start listening to build your Replay. Your activity stays on this
          device.
        </p>
      )}
      {period === "Year" && <Calendar days={days} year={year} />}
      {(["plays", "skips"] as const).map((field) => {
        const list = songs
          .filter((s) => s[field])
          .sort((a, b) => b[field] - a[field])
          .slice(0, 5);
        return list.length ? (
          <section key={field}>
            <h2>{field === "plays" ? "Top songs" : "Most skipped"}</h2>
            <div className="tool-group">
              {list.map(({ t, ...s }) => (
                <button className="rank" key={t.id} onClick={() => info(t)}>
                  <Cover t={t} />
                  <span>
                    {t.title}
                    <small>{t.artist}</small>
                  </span>
                  <small>{s[field]}</small>
                </button>
              ))}
            </div>
          </section>
        ) : null;
      })}
      <Ranking title="Top artists" scores={artists} section="Artists" />
      <Ranking title="Favourite genres" scores={genres} section="Genres" />
      <button className="wide" onClick={() => visit("Smart", "Time Capsule")}>
        Open Time Capsule
      </button>
      <p>
        Plays count song starts. Skips count manual track changes. Listening
        time is estimated from playback progress. Clear listening history to
        erase Replay.
      </p>
    </>
  );
}
