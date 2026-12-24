import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import { Ribbons } from "./ribbons";
import { useTheme } from "./theme";

const STILL = "(prefers-reduced-motion: reduce)";
export const isStill = () => matchMedia(STILL).matches;
const NARROW = "(max-width: 1100px)";
const listen = (heard: () => void) => {
  const query = matchMedia(NARROW);
  query.addEventListener("change", heard);
  return () => query.removeEventListener("change", heard);
};
/** One column: the ribbons fall down the page and do not cross it. */
export const useNarrow = () => useSyncExternalStore(listen, () => matchMedia(NARROW).matches, () => false);

/** The ribbons on a canvas, made when the canvas is there, in the theme of the page. */
export function useBands(canvas: RefObject<HTMLCanvasElement | null>) {
  const bands = useRef<Ribbons>(undefined);
  const theme = useTheme();
  useEffect(() => {
    bands.current = new Ribbons(canvas.current!, isStill);
    return () => {
      bands.current?.end();
      bands.current = undefined;
    };
  }, [canvas]);
  useEffect(() => {
    if (!bands.current) return;
    bands.current.dark = theme === "dark";
    bands.current.wake();
  }, [theme]);
  return bands;
}
