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

/** The names a brand may set, each its token in camel case. A name of a brand from settings that is not here is left out. */
const TOKENS = "background text muted surface border controlBorder accent accentContrast accentFill accentFillContrast success warning danger focus".split(" ");
const tokenOf = (name: string) => (name === "background" ? "bg" : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));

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
      if (TOKENS.includes(key) && isColor(value)) style[`--prg-brand-${scheme}-${tokenOf(key)}`] = value;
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
export const isColor = (v: unknown): v is string => typeof v === "string" && COLOR.test(v);
export const isFont = (v: unknown): v is string => typeof v === "string" && FONT.test(v) && v.split('"').length % 2 === 1 && v.split("'").length % 2 === 1;
export const isRadius = (v: unknown): v is string => typeof v === "string" && RADIUS.test(v);
