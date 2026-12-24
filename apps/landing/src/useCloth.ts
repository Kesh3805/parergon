import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import { Cloth } from "./cloth";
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

/** The cloth on a canvas, made when the canvas is there, in the theme of the page. */
export function useCloth(canvas: RefObject<HTMLCanvasElement | null>) {
  const cloth = useRef<Cloth>(undefined);
  const theme = useTheme();
  useEffect(() => {
    cloth.current = new Cloth(canvas.current!, isStill);
    return () => {
      cloth.current?.end();
      cloth.current = undefined;
    };
  }, [canvas]);
  useEffect(() => {
    if (!cloth.current) return;
    cloth.current.dark = theme === "dark";
    cloth.current.wake();
  }, [theme]);
  return cloth;
}
