import type { Brand } from "./style.js";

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
