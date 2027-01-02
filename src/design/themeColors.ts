/**
 * A few colors of each theme, for a picture of a theme while another one is on (Settings → Look and text): tokens.css
 * gives a page only the theme in use. `tokens.test.ts` checks that they are the theme's own.
 */
export const THEME_COLORS = {
  light: {
    bg: "#ffffff",
    raised: "#ffffff",
    "surface-2": "#e9edf5",
    line: "#e3e8f1",
    dot: "#d8dee9",
    border: "#7b869c",
    fg: "#111827",
    accent: "#1b56dc",
  },
  dark: {
    bg: "#0d1117",
    raised: "#151a24",
    "surface-2": "#252d3c",
    line: "#2b3445",
    dot: "#283040",
    border: "#7e8aa3",
    fg: "#eef2f8",
    accent: "#86b2ff",
  },
  "high-contrast": {
    bg: "#000000",
    raised: "#000000",
    "surface-2": "#1a1a1a",
    line: "#ffffff",
    dot: "#333333",
    border: "#ffffff",
    fg: "#ffffff",
    accent: "#ffff00",
  },
} as const;

/**
 * The light theme's colors that board drawings name (`fill="var(--mc-muted)"`), by their token: a picture of the board,
 * printed, copied or kept, is always light, and has no stylesheet to look them up in. Checked as above.
 */
export const LIGHT_COLORS: Readonly<Record<string, string>> = {
  bg: "#ffffff",
  raised: "#ffffff",
  surface: "#f6f8fc",
  line: "#e3e8f1",
  border: "#7b869c",
  fg: "#111827",
  muted: "#48536a",
  accent: "#1b56dc",
  ok: "#166534",
  warn: "#7a4300",
  danger: "#b3261e",
};
