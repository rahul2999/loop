import {
  useEffect,
  useRef,
  useState,
  useLayoutEffect,
  type ReactNode,
} from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { LetterIndex } from "./LetterIndex.tsx";
import type { LetterStop } from "../library/letters.ts";

type ListProps = {
  count: number;
  row: (i: number) => ReactNode;
  layout?: "songs" | "groups" | "albums";
  stops?: LetterStop[];
};

// Preserve natural document scrolling and measure variable-height rows.
// Keyboard users can switch to an ordinary list with incremental batches.
export function Rows({
  initial = 60,
  ...props
}: ListProps & { initial?: number }) {
  const { count, row, layout, stops } = props;
  const [limit, setLimit] = useState(initial);
  const [all, setAll] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const node = more.current;
    if (!node || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((n) => n + 60);
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [limit, count, all, stops?.length]);
  if (layout && (count > 200 || stops?.length) && !all)
    return (
      <>
        <button className="accessible-list" onClick={() => setAll(true)}>
          Use paged list
        </button>
        <WindowRows {...props} />
      </>
    );
  return (
    <>
      {Array.from({ length: Math.min(limit, count) }, (_, i) => row(i))}
      {limit < count && (
        <button
          ref={more}
          className="load-more"
          onClick={() => setLimit((n) => n + 60)}
        >
          Show more
        </button>
      )}
    </>
  );
}
function WindowRows({ count, row, layout, stops }: ListProps) {
  const grid = layout === "albums";
  const columns = grid ? 2 : 1;
  const list = useRef<HTMLDivElement>(null);
  // Before the first measurement, allow enough height to restore a deep scroll
  // position on Back. Otherwise the browser clamps it to a short, empty grid.
  const [metrics, setMetrics] = useState({
    margin: 0,
    top: 0,
    width: window.innerWidth,
  });
  useLayoutEffect(() => {
    const header = document.querySelector("header")!;
    const node = list.current!;
    const measure = () => {
      const margin = Math.round(node.getBoundingClientRect().top + scrollY);
      const top = header.offsetHeight;
      const width = node.clientWidth;
      setMetrics((old) =>
        old.margin === margin && old.top === top && old.width === width
          ? old
          : { margin, top, width },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    observer.observe(header);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const compact = document.documentElement.classList.contains("compact");
  const estimate = grid
    ? Math.round(metrics.width / 2) + 63
    : compact
      ? 52
      : layout === "groups"
        ? 76
        : 64;
  const virtual = useWindowVirtualizer({
    count: Math.ceil(count / columns),
    estimateSize: () => estimate,
    overscan: grid ? 3 : 9,
    scrollMargin: metrics.margin,
    scrollPaddingStart: metrics.top,
  });
  useLayoutEffect(() => {
    virtual.measure();
  }, [estimate, virtual]);
  return (
    <>
      {stops?.length ? (
        <LetterIndex
          stops={stops}
          jump={(i) =>
            virtual.scrollToIndex(Math.floor(i / columns), { align: "start" })
          }
        />
      ) : null}
      <div
        ref={list}
        className="window-rows"
        style={{ height: virtual.getTotalSize() }}
      >
        {virtual.getVirtualItems().map((item) => {
          const start = item.index * columns;
          return (
            <div
              key={item.key}
              data-index={item.index}
              className={grid ? "album-pair" : undefined}
              ref={virtual.measureElement}
              style={{
                transform:
                  "translateY(" + (item.start - metrics.margin) + "px)",
              }}
            >
              {row(start)}
              {grid && start + 1 < count && row(start + 1)}
            </div>
          );
        })}
      </div>
    </>
  );
}
