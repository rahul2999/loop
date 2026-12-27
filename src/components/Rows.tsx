import { useEffect, useRef, useState, type ReactNode } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";

// Preserve natural document scrolling and measure variable-height rows.
// Keyboard users can switch to an ordinary list with incremental batches.
export function Rows({
  count,
  row,
  initial = 60,
  virtual = false,
}: {
  count: number;
  row: (i: number) => ReactNode;
  initial?: number;
  virtual?: boolean;
}) {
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
  }, [limit, count, all]);
  if (virtual && count > 200 && !all)
    return (
      <>
        <button className="accessible-list" onClick={() => setAll(true)}>
          Use paged list
        </button>
        <WindowRows count={count} row={row} />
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
function WindowRows({
  count,
  row,
}: {
  count: number;
  row: (i: number) => ReactNode;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [margin, setMargin] = useState(0);
  useEffect(() => {
    const measure = () => setMargin(list.current?.offsetTop || 0);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);
  const virtual = useWindowVirtualizer({
    count,
    estimateSize: () =>
      document.documentElement.classList.contains("compact") ? 52 : 64,
    overscan: 9,
    scrollMargin: margin,
  });
  return (
    <div
      ref={list}
      style={{ height: virtual.getTotalSize(), position: "relative" }}
    >
      {virtual.getVirtualItems().map((item) => (
        <div
          key={item.key}
          data-index={item.index}
          ref={virtual.measureElement}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            transform: "translateY(" + (item.start - margin) + "px)",
          }}
        >
          {row(item.index)}
        </div>
      ))}
    </div>
  );
}
