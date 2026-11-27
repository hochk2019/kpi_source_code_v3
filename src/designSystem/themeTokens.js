export const THEME_STORAGE_KEY = "kpi_theme_preference_v1";



const BASE_TOKENS = {

  font: {

    sans: '"Source Sans 3", "Segoe UI", system-ui, sans-serif',

    mono: '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',

  },

  radius: {

    xs: "6px",

    sm: "8px",

    md: "12px",

    lg: "12px",

    pill: "999px",

  },

  shadow: {

    soft: "none",

    strong: "0 12px 24px rgba(15, 23, 42, 0.08)",

  },

};



const THEME_PALETTES = {

  light: {

    "surface-base": "#eef2f6",

    "surface-muted": "#e8eef4",

    "surface-card": "#ffffff",

    "surface-raised": "#ffffff",

    "surface-overlay": "#ffffff",

    "border-subtle": "#dbe3ec",

    "border-strong": "#bccad8",

    "text-primary": "#0f2233",

    "text-secondary": "#3c4d5e",

    "text-muted": "#5f6d81",

    "text-muted-soft": "#8a99ab",

    "text-inverse": "#ffffff",

    "accent": "#0b6591",

    "accent-strong": "#0b6591",

    "accent-soft": "#e2f0f7",

    "accent-muted": "#e2f0f7",

    "accent-ring": "#0b6591",

    "chart-1": "#0b6591",

    "chart-2": "#2f9e8f",

    "chart-3": "#c27a00",

    "chart-4": "#7a5ea8",

    "chart-5": "#64748b",

  },

  dark: {

    "surface-base": "#0e1822",

    "surface-muted": "#1b2c3d",

    "surface-card": "#142230",

    "surface-raised": "#142230",

    "surface-overlay": "#142230",

    "border-subtle": "#24384b",

    "border-strong": "#34506a",

    "text-primary": "#e6edf3",

    "text-secondary": "#b3c1cf",

    "text-muted": "#8496a8",

    "text-muted-soft": "#6b7f93",

    "text-inverse": "#06202e",

    "accent": "#4aa8d8",

    "accent-strong": "#7cc4e8",

    "accent-soft": "#12303f",

    "accent-muted": "#12303f",

    "accent-ring": "#4aa8d8",

    "chart-1": "#4aa8d8",

    "chart-2": "#5fc4b4",

    "chart-3": "#e9b35a",

    "chart-4": "#a892d6",

    "chart-5": "#8496a8",

  },

  "high-contrast": {

    "surface-base": "oklch(0.12 0.03 255)",

    "surface-muted": "oklch(0.18 0.04 255)",

    "surface-card": "oklch(0.15 0.03 255)",

    "surface-raised": "oklch(0.2 0.04 255)",

    "surface-overlay": "oklch(0.1 0.04 255 / 0.85)",

    "border-subtle": "color-mix(in srgb, oklch(0.62 0.05 255) 45%, transparent)",

    "border-strong": "color-mix(in srgb, oklch(0.82 0.06 255) 65%, transparent)",

    "text-primary": "oklch(0.98 0.02 255)",

    "text-secondary": "oklch(0.9 0.015 255)",

    "text-muted": "oklch(0.8 0.012 255)",

    "text-muted-soft": "oklch(0.7 0.01 255)",

    "text-inverse": "oklch(0.08 0.02 255)",

    "accent": "oklch(0.72 0.23 20)",

    "accent-strong": "oklch(0.82 0.24 20)",

    "accent-soft": "oklch(0.4 0.1 20)",

    "accent-muted": "oklch(0.32 0.08 20)",

    "accent-ring": "oklch(0.85 0.24 20)",

    "chart-1": "#facc15",

    "chart-2": "#38bdf8",

    "chart-3": "#fb7185",

    "chart-4": "#a78bfa",

    "chart-5": "#34d399",

  },

};



export const DEFAULT_CHART_COLORS = ["#0b6591", "#2f9e8f", "#c27a00", "#7a5ea8", "#64748b"];



function setCssVariables(target, entries) {

  if (!target || !entries) return;

  for (const [key, value] of Object.entries(entries)) {

    if (value === undefined || value === null) continue;

    target.style.setProperty(`--ds-${key}`, value);

  }

}



export function applyBaseTokens(root = typeof document !== "undefined" ? document.documentElement : null) {

  if (!root) return;

  const baseEntries = {};

  for (const [group, values] of Object.entries(BASE_TOKENS)) {

    for (const [token, value] of Object.entries(values)) {

      baseEntries[`${group}-${token}`] = value;

    }

  }

  setCssVariables(root, baseEntries);

}



export function applyThemePalette(

  theme,

  root = typeof document !== "undefined" ? document.documentElement : null,

) {

  if (!root) return;

  const palette = THEME_PALETTES[theme] || THEME_PALETTES.light;

  setCssVariables(root, palette);

}



export function getCssDesignToken(name, fallback = "") {

  if (typeof window === "undefined" || !window.getComputedStyle) {

    return fallback;

  }

  const value = window

    .getComputedStyle(document.documentElement)

    .getPropertyValue(`--ds-${name}`)

    .trim();

  return value || fallback;

}



export function getChartPalette() {

  return DEFAULT_CHART_COLORS.map((fallback, idx) =>

    getCssDesignToken(`chart-${idx + 1}`, fallback),

  );

}



export function sanitizeThemeName(value, fallback = "system") {

  if (typeof value !== "string") return fallback;

  const normalized = value.trim().toLowerCase();

  if (["light", "dark", "system", "high-contrast"].includes(normalized)) {

    return normalized;

  }

  return fallback;

}



export function loadStoredTheme() {

  if (typeof window === "undefined") {

    return null;

  }

  try {

    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);

    if (!raw) return null;

    return sanitizeThemeName(raw, null);

  } catch {

    return null;

  }

}

