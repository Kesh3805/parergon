/**
 * Branded themes (PRD §12). A brand overrides the design tokens for light and dark separately;
 * ParergonProvider writes them as inline custom properties that the stylesheet's light and dark
 * rules read, so "system" follows the reader's colour scheme with no injected stylesheet.
 */
import type { CSSProperties } from "react";

/** Colour tokens a brand may set for one colour scheme. Any it leaves out keep the default. */
export interface BrandColors {
  /** Applied as the message background. Contrast is checked against it (default white / #111113). */
  readonly background?: string;
  readonly text?: string;
  readonly muted?: string;
  readonly surface?: string;
  readonly border?: string;
  /** Borders that identify a control; needs 3:1 against the background and surface. */
  readonly controlBorder?: string;
  readonly accent?: string;
  /** Text on the accent. */
  readonly accentContrast?: string;
  /** Filled controls (primary buttons, slider tracks), where the text accent would be too bright. Default: `accent`. */
  readonly accentFill?: string;
  /** Text on `accentFill`. Default: `accentContrast`. */
  readonly accentFillContrast?: string;
  readonly success?: string;
  readonly warning?: string;
  readonly danger?: string;
  readonly focus?: string;
  /**
   * Chart series colours in order (up to six). Check a new palette for colour-blind separation
   * before shipping it; checkBrand only checks each colour's 3:1 contrast with the background.
   */
  readonly series?: readonly string[];
}

export interface Brand {
  readonly name: string;
  /** Body font stack. Default: inherit from the host. */
  readonly font?: string;
  /** Headings and KPI values. Default: the body font. */
  readonly fontDisplay?: string;
  /** Corner radius, e.g. "4px". */
  readonly radius?: string;
  readonly light?: BrandColors;
  readonly dark?: BrandColors;
}

const TOKEN: { readonly [K in Exclude<keyof BrandColors, "series">]-?: string } = {
  background: "bg",
  text: "text",
  muted: "muted",
  surface: "surface",
  border: "border",
  controlBorder: "control-border",
  accent: "accent",
  accentContrast: "accent-contrast",
  accentFill: "accent-fill",
  accentFillContrast: "accent-fill-contrast",
  success: "success",
  warning: "warning",
  danger: "danger",
  focus: "focus",
};

/** The inline custom properties for a brand. */
export function brandStyle(brand: Brand | undefined): CSSProperties | undefined {
  if (!brand) return undefined;
  const style: Record<string, string> = {};
  if (isFont(brand.font)) style["--prg-font"] = brand.font;
  if (isFont(brand.fontDisplay)) style["--prg-font-display"] = brand.fontDisplay;
  if (isRadius(brand.radius)) style["--prg-radius"] = brand.radius;
  for (const [scheme, colors] of [["l", brand.light], ["d", brand.dark]] as const) {
    (colors?.series ?? []).slice(0, 6).forEach((value, i) => {
      if (isColor(value)) style[`--prg-brand-${scheme}-s${i + 1}`] = value;
    });
    for (const [key, value] of Object.entries(colors ?? {})) {
      if (key === "series") continue;
      const token = TOKEN[key as Exclude<keyof BrandColors, "series">];
      if (token && isColor(value)) style[`--prg-brand-${scheme}-${token}`] = value;
    }
  }
  return style as CSSProperties;
}

// A brand can come from tenant settings, so each value must match the shape of what it claims to be:
// nothing here can close a declaration, open a string or load a URL.
const VAR = String.raw`var\(--[\w-]+\)`;
const COLOR = new RegExp(String.raw`^(#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|[a-z]+|(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\([\w\s.,%/+-]+\)|${VAR})$`, "i");
const FONT = new RegExp(String.raw`^([\p{L}\p{N}\s"',._\-]|${VAR})+$`, "u");
const RADIUS = new RegExp(String.raw`^(\d*\.?\d+(px|rem|em|%)?|${VAR})$`);
const isColor = (v: unknown): v is string => typeof v === "string" && COLOR.test(v);
const isFont = (v: unknown): v is string => typeof v === "string" && FONT.test(v) && v.split('"').length % 2 === 1 && v.split("'").length % 2 === 1;
const isRadius = (v: unknown): v is string => typeof v === "string" && RADIUS.test(v);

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

/**
 * Original brands, each passing checkBrand. Their series were checked with a categorical
 * palette validator (lightness band, chroma floor, colour-blind and normal-vision separation of
 * neighbours, 3:1 contrast); Graphite keeps the default series, since data still needs hue.
 * Spread one to adjust it.
 */
export const brands = {
  /** Soft corners and oxblood: the look of the project's own site. */
  gallery: {
    name: "Gallery",
    radius: "20px",
    light: { text: "#15181a", muted: "#555e62", surface: "#ffffff", border: "#dde1e2", controlBorder: "#788085", accent: "#7c1023", accentContrast: "#ffffff", accentFill: "#a01f38", accentFillContrast: "#ffffff", focus: "#7c1023", series: ["#a01f38", "#2b6cb8", "#a1770c", "#7a4fb0", "#2b8a63", "#c2571a"] },
    dark: { text: "#edf0f1", muted: "#a6b0b4", surface: "#262b2e", border: "#353c3f", controlBorder: "#7f8a8f", accent: "#f09aa8", accentContrast: "#38060f", accentFill: "#cc415c", accentFillContrast: "#ffffff", focus: "#f09aa8", series: ["#d9566e", "#4f8ae0", "#b08a14", "#a071e0", "#2fa37c", "#dd6d2f"] },
  },
  harbor: {
    name: "Harbor",
    fontDisplay: 'ui-serif, "Iowan Old Style", Georgia, serif',
    radius: "24px",
    light: { text: "#14232b", muted: "#4e5e66", surface: "#ffffff", border: "#d3dcdb", controlBorder: "#6f8288", accent: "#0b6e6e", accentContrast: "#ffffff", focus: "#0b6e6e", series: ["#0d9488", "#c2410c", "#7c3aed", "#a16207", "#1d4f91", "#be185d"] },
    dark: { text: "#e6efee", muted: "#9fb1b3", surface: "#16252a", border: "#29393e", controlBorder: "#7d9296", accent: "#5cc8c0", accentContrast: "#04201f", focus: "#5cc8c0", series: ["#1aa39b", "#e46f24", "#9a74ec", "#c08f00", "#4f86f0", "#dc5a98"] },
  },
  ember: {
    name: "Ember",
    radius: "16px",
    light: { text: "#2a1a14", muted: "#6b5048", surface: "#fffaf6", border: "#ead6ca", controlBorder: "#8f7266", accent: "#b23c17", accentContrast: "#ffffff", focus: "#b23c17", series: ["#b23c17", "#1d4f91", "#0d9488", "#7c3aed", "#a16207", "#be185d"] },
    dark: { text: "#f4e9e3", muted: "#c3aaa0", surface: "#241a16", border: "#3b2c26", controlBorder: "#99807a", accent: "#ff9b73", accentContrast: "#2a0d02", focus: "#ff9b73", series: ["#e8673a", "#4f86f0", "#0f9e8f", "#9a74ec", "#c08f00", "#dc5a98"] },
  },
  graphite: {
    name: "Graphite",
    font: 'ui-sans-serif, "Segoe UI", system-ui, sans-serif',
    radius: "10px",
    light: { text: "#111111", muted: "#555555", surface: "#ffffff", border: "#d4d4d4", controlBorder: "#767676", accent: "#111111", accentContrast: "#ffffff", focus: "#111111" },
    dark: { text: "#f2f2f2", muted: "#a8a8a8", surface: "#1a1a1a", border: "#333333", controlBorder: "#8a8a8a", accent: "#f2f2f2", accentContrast: "#0a0a0a", focus: "#f2f2f2" },
  },
} as const satisfies { readonly [id: string]: Brand };
