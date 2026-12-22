/**
 * The ready-made brands, and checks for one of your own, for a test or a settings page. An entry of its own:
 * an app that uses neither does not download them.
 */
export { brands } from "./brands.js";
import { isColor, isFont, isRadius, type Brand, type BrandColors } from "./brand.js";

/** Defaults the stylesheet uses, mirrored here so checkBrand can judge partial brands. */
type DefaultColors = Required<Omit<BrandColors, "series" | "accentFill" | "accentFillContrast">>;
export const DEFAULT_COLORS: { readonly light: DefaultColors; readonly dark: DefaultColors } = {
  light: { background: "#ffffff", text: "#1c1f23", muted: "#5a6270", surface: "#ffffff", border: "#d6dae0", controlBorder: "#7d8693", accent: "#1d4f91", accentContrast: "#ffffff", success: "#1f7a4a", warning: "#8a5a00", danger: "#b42318", focus: "#1d4f91" },
  dark: { background: "#111113", text: "#e8eaed", muted: "#a3abb6", surface: "#1c1f24", border: "#343a42", controlBorder: "#7a8390", accent: "#9cc1f2", accentContrast: "#0b1430", success: "#6fd39b", warning: "#f0c060", danger: "#ff8a80", focus: "#9cc1f2" },
};

function rgb(hex: string): [number, number, number] | undefined {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return undefined;
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join("") : m[1]!;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG 2 contrast ratio between two hex colours, or undefined if either is not hex. */
export function contrast(a: string, b: string): number | undefined {
  const x = rgb(a);
  const y = rgb(b);
  if (!x || !y) return undefined;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export type BrandIssue =
  | { readonly kind: "contrast"; readonly scheme: "light" | "dark"; readonly pair: string; readonly ratio: number; readonly needed: number }
  /** A value brandStyle leaves out because it is not a plain colour, font stack or length. */
  | { readonly kind: "ignored"; readonly token: string; readonly value: string };

/**
 * Checks a brand: values that would be ignored, and colour pairs against WCAG 2.1 AA (text 4.5:1,
 * control borders and focus 3:1).
 * Pairs not written in hex are skipped, not passed: check those by hand.
 */
export function checkBrand(brand: Brand): BrandIssue[] {
  const issues: BrandIssue[] = [];
  const check = (token: string, value: unknown, ok: (v: unknown) => boolean) => {
    if (value !== undefined && !ok(value)) issues.push({ kind: "ignored", token, value: String(value) });
  };
  check("font", brand.font, isFont);
  check("fontDisplay", brand.fontDisplay, isFont);
  check("radius", brand.radius, isRadius);
  for (const scheme of ["light", "dark"] as const) {
    const set = Object.entries(brand[scheme] ?? {}).filter(([, v]) => v !== undefined);
    for (const [key, value] of set) if (key !== "series") check(`${scheme}.${key}`, value, isColor);
    (brand[scheme]?.series ?? []).forEach((v, i) => check(`${scheme}.series[${i}]`, v, isColor));
    const c = { ...DEFAULT_COLORS[scheme], ...(Object.fromEntries(set.filter(([, v]) => isColor(v))) as { readonly [K in keyof DefaultColors]?: string }) };
    const own = brand[scheme];
    const fill = isColor(own?.accentFill) ? own.accentFill : c.accent;
    const onFill = isColor(own?.accentFillContrast) ? own.accentFillContrast : c.accentContrast;
    const pairs: [string, string, string, number][] = [
      ["text on background", c.text, c.background, 4.5],
      ["text on surface", c.text, c.surface, 4.5],
      ["muted on background", c.muted, c.background, 4.5],
      ["muted on surface", c.muted, c.surface, 4.5],
      ["accent on background", c.accent, c.background, 4.5],
      ["accent contrast on accent", c.accentContrast, c.accent, 4.5],
      ["accent fill on background", fill, c.background, 3],
      ["accent fill on surface", fill, c.surface, 3],
      ["accent fill contrast on accent fill", onFill, fill, 4.5],
      ["success on background", c.success, c.background, 4.5],
      ["warning on background", c.warning, c.background, 4.5],
      ["danger on background", c.danger, c.background, 4.5],
      ["control border on background", c.controlBorder, c.background, 3],
      ["control border on surface", c.controlBorder, c.surface, 3],
      ["focus on background", c.focus, c.background, 3],
    ];
    (brand[scheme]?.series ?? []).forEach((s, i) => pairs.push([`series ${i + 1} on background`, s, c.background, 3]));
    for (const [pair, fg, bg, needed] of pairs) {
      const ratio = contrast(fg, bg);
      if (ratio !== undefined && ratio < needed) issues.push({ kind: "contrast", scheme, pair, ratio: Math.round(ratio * 100) / 100, needed });
    }
  }
  return issues;
}
