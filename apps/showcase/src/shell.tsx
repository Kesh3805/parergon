/** What the recorded chat and the page that answers questions about data have in common. */
import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from "react";

/** A ribbon folded once into a P. The same drawing as docs/assets/logo.svg. */
export function Logo() {
  return (
    <svg className="logo" viewBox="-1 -1 34 34" aria-hidden="true">
      <path d="M3.13 9.13C8.34 8.09 13.12 1.72 23.54 1.72C28.81 1.72 32 4.54 32 9.2C32 16.18 25.38 21.09 17.16 21.21C14.1 21.26 12.26 21.58 11.77 23.54C10.85 27.59 8.7 30.28 4.9 30.28C1.96 30.28 0 28.57 0 25.87C0 19.49 6.5 17.16 13.98 13.27C14.57 12.96 15.03 13.36 14.79 13.88L14.26 14.98C13.71 16.13 14.16 16.85 15.33 17.12C16.8 17.46 18.39 17.62 19.98 17.59C23.3 17.54 25.13 16.18 25.13 13.98C25.13 11.16 22.19 9.56 18.15 10.3C13.12 11.22 9.56 14.47 4.29 16C3.49 16.23 3.13 15.88 3.19 15.14C3.3 13.61 3.13 12.08 2.73 10.42C2.56 9.69 2.64 9.23 3.13 9.13Z" />
    </svg>
  );
}

/** Whether a strip has more to see on either side, so only that side fades. */
export function useMore(strip: RefObject<HTMLElement | null>) {
  const [more, setMore] = useState({ start: false, end: false });
  useEffect(() => {
    const el = strip.current;
    if (!el) return undefined;
    const check = () => {
      const start = el.scrollLeft > 2;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setMore((was) => (was.start === start && was.end === end ? was : { start, end }));
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener("scroll", check, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, [strip]);
  return more;
}

/** Below this width the rail becomes a header. Matches showcase.css. */
const NARROW = "(max-width: 960px)";
export function useNarrow() {
  return useSyncExternalStore(
    useCallback((listener) => {
      const query = matchMedia(NARROW);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    }, []),
    () => matchMedia(NARROW).matches,
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T, from: Element) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={(e) => onChange(v, e.currentTarget)}>
          {text}
        </button>
      ))}
    </div>
  );
}
