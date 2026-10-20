// Also loaded by Tailwind's Node loader, which does not resolve @/ runtime imports.
import { createCustomThemeTools, customThemeTools, type CustomTheme } from "./custom-theme";
import type { TranslationKey } from "@/lib/i18n";

export const THEME_MODES = ["light", "dark", "system"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export type ResolvedThemeMode = Exclude<ThemeMode, "system">;
export const THEME_STORAGE_KEYS = {
  mode: "wtr:theme",
  palette: "wtr:palette",
  customTheme: "wtr:custom-theme",
} as const;
export const DEFAULT_THEME_PALETTE = "classic";

// Shared semantic colours retain their meaning across palettes.
const lightTokens = {
  background: "210 32% 95%",
  foreground: "214 35% 16%",
  surface: "210 35% 99%",
  "surface-muted": "210 26% 92%",
  "surface-raised": "0 0% 100%",
  border: "214 20% 82%",
  muted: "215 14% 42%",
  accent: "207 48% 34%",
  warning: "38 58% 42%",
  "warning-level-1": "42 78% 42%",
  "warning-level-2": "25 84% 47%",
  "warning-level-3": "3 68% 47%",
  "warning-drought": "215 10% 43%",
  "chart-temperature": "207 48% 36%",
  "chart-feels-like": "216 24% 48%",
  "chart-rainfall": "202 38% 45%",
  "chart-probability": "214 28% 38%",
  "temperature-low": "207 58% 42%",
  "temperature-high": "4 62% 46%",
} as const;
const darkTokens: ThemeTokens = {
  background: "220 22% 12%",
  foreground: "210 31% 94%",
  surface: "220 18% 15%",
  "surface-muted": "220 15% 18%",
  "surface-raised": "220 16% 17%",
  border: "220 12% 30%",
  muted: "214 15% 70%",
  accent: "207 34% 64%",
  warning: "39 64% 63%",
  "warning-level-1": "42 76% 62%",
  "warning-level-2": "28 86% 62%",
  "warning-level-3": "3 72% 64%",
  "warning-drought": "215 12% 66%",
  "chart-temperature": "204 44% 66%",
  "chart-feels-like": "216 22% 73%",
  "chart-rainfall": "202 42% 68%",
  "chart-probability": "214 26% 76%",
  "temperature-low": "204 68% 66%",
  "temperature-high": "4 72% 66%",
};
export type ThemeTokens = { [Key in keyof typeof lightTokens]: string };
export const PALETTE_TOKEN_KEYS = [
  "background",
  "foreground",
  "surface",
  "surface-muted",
  "surface-raised",
  "border",
  "muted",
  "accent",
] as const;
export type PaletteTokens = Pick<ThemeTokens, (typeof PALETTE_TOKEN_KEYS)[number]>;
interface ThemePalette {
  id: string;
  nameKey: TranslationKey;
  descriptionKey: TranslationKey;
  light: PaletteTokens;
  dark: PaletteTokens;
}

// Add a palette here with both variants and PL/EN translation keys.
// CSS, settings previews and browser theme colours all use this registry.
export const THEME_PALETTES = [
  {
    id: "classic",
    nameKey: "theme.palette.classic",
    descriptionKey: "theme.palette.classic.description",
    light: lightTokens,
    dark: darkTokens,
  },
  {
    id: "sand",
    nameKey: "theme.palette.sand",
    descriptionKey: "theme.palette.sand.description",
    light: {
      background: "38 28% 94%",
      foreground: "30 18% 16%",
      surface: "40 35% 98%",
      "surface-muted": "36 22% 90%",
      "surface-raised": "40 40% 99%",
      border: "35 15% 78%",
      muted: "30 10% 40%",
      accent: "180 40% 29%",
    },
    dark: {
      background: "30 12% 12%",
      foreground: "38 25% 93%",
      surface: "30 10% 15%",
      "surface-muted": "30 9% 18%",
      "surface-raised": "30 10% 20%",
      border: "32 9% 32%",
      muted: "36 12% 70%",
      accent: "174 30% 65%",
    },
  },
  {
    id: "sage",
    nameKey: "theme.palette.sage",
    descriptionKey: "theme.palette.sage.description",
    light: {
      background: "110 14% 94%",
      foreground: "135 16% 16%",
      surface: "110 20% 98%",
      "surface-muted": "112 13% 90%",
      "surface-raised": "110 20% 99%",
      border: "120 10% 78%",
      muted: "130 8% 39%",
      accent: "145 30% 30%",
    },
    dark: {
      background: "135 12% 12%",
      foreground: "110 18% 93%",
      surface: "135 10% 15%",
      "surface-muted": "135 9% 18%",
      "surface-raised": "135 10% 20%",
      border: "130 9% 32%",
      muted: "120 10% 70%",
      accent: "140 26% 66%",
    },
  },
  {
    id: "graphite",
    nameKey: "theme.palette.graphite",
    descriptionKey: "theme.palette.graphite.description",
    light: {
      background: "0 0% 95%",
      foreground: "0 0% 16%",
      surface: "0 0% 99%",
      "surface-muted": "0 0% 91%",
      "surface-raised": "0 0% 100%",
      border: "0 0% 78%",
      muted: "0 0% 39%",
      accent: "210 5% 31%",
    },
    dark: {
      background: "0 0% 11%",
      foreground: "0 0% 94%",
      surface: "0 0% 15%",
      "surface-muted": "0 0% 18%",
      "surface-raised": "0 0% 20%",
      border: "0 0% 32%",
      muted: "0 0% 71%",
      accent: "210 6% 72%",
    },
  },
  {
    id: "clay",
    nameKey: "theme.palette.clay",
    descriptionKey: "theme.palette.clay.description",
    light: {
      background: "28 14% 95%",
      foreground: "24 12% 16%",
      surface: "30 24% 99%",
      "surface-muted": "28 13% 91%",
      "surface-raised": "30 30% 100%",
      border: "25 10% 78%",
      muted: "24 8% 39%",
      accent: "15 45% 34%",
    },
    dark: {
      background: "22 10% 12%",
      foreground: "28 20% 94%",
      surface: "22 9% 15%",
      "surface-muted": "22 8% 18%",
      "surface-raised": "22 9% 20%",
      border: "22 8% 32%",
      muted: "28 10% 71%",
      accent: "18 42% 69%",
    },
  },
  {
    id: "ink",
    nameKey: "theme.palette.ink",
    descriptionKey: "theme.palette.ink.description",
    light: {
      background: "215 15% 96%",
      foreground: "220 42% 17%",
      surface: "215 24% 99%",
      "surface-muted": "215 16% 92%",
      "surface-raised": "0 0% 100%",
      border: "215 16% 79%",
      muted: "218 13% 39%",
      accent: "215 55% 33%",
    },
    dark: {
      background: "222 38% 10%",
      foreground: "215 28% 94%",
      surface: "222 32% 14%",
      "surface-muted": "222 28% 17%",
      "surface-raised": "222 29% 20%",
      border: "218 22% 33%",
      muted: "216 18% 72%",
      accent: "214 45% 72%",
    },
  },
  {
    id: "heather",
    nameKey: "theme.palette.heather",
    descriptionKey: "theme.palette.heather.description",
    light: {
      background: "300 6% 95%",
      foreground: "290 10% 16%",
      surface: "300 8% 99%",
      "surface-muted": "300 6% 91%",
      "surface-raised": "0 0% 100%",
      border: "295 7% 79%",
      muted: "290 6% 39%",
      accent: "310 22% 34%",
    },
    dark: {
      background: "285 8% 12%",
      foreground: "300 10% 94%",
      surface: "285 8% 15%",
      "surface-muted": "285 7% 18%",
      "surface-raised": "285 8% 20%",
      border: "290 7% 32%",
      muted: "300 8% 71%",
      accent: "300 22% 71%",
    },
  },
  {
    id: "mono",
    nameKey: "theme.palette.mono",
    descriptionKey: "theme.palette.mono.description",
    light: {
      background: "0 0% 100%",
      foreground: "0 0% 7%",
      surface: "0 0% 100%",
      "surface-muted": "0 0% 97%",
      "surface-raised": "0 0% 100%",
      border: "0 0% 78%",
      muted: "0 0% 40%",
      accent: "0 0% 0%",
    },
    dark: {
      background: "0 0% 0%",
      foreground: "0 0% 96%",
      surface: "0 0% 0%",
      "surface-muted": "0 0% 3%",
      "surface-raised": "0 0% 4%",
      border: "0 0% 25%",
      muted: "0 0% 65%",
      accent: "0 0% 100%",
    },
  },
] as const satisfies readonly ThemePalette[];
export type BuiltInThemePaletteId = (typeof THEME_PALETTES)[number]["id"];
export type ThemePaletteId = BuiltInThemePaletteId | "custom";

export function normalizeThemeMode(value: unknown): ThemeMode {
  return THEME_MODES.find((mode) => mode === value) ?? "system";
}
export function normalizeThemePalette(value: unknown): ThemePaletteId {
  if (value === "custom") return "custom";
  return THEME_PALETTES.find((palette) => palette.id === value)?.id ?? DEFAULT_THEME_PALETTE;
}
export function resolveThemeMode(mode: ThemeMode, prefersDark: boolean): ResolvedThemeMode {
  return mode === "system" ? (prefersDark ? "dark" : "light") : mode;
}
export function getThemeTokens(
  paletteId: ThemePaletteId,
  mode: ResolvedThemeMode,
  customTheme?: CustomTheme | null,
): ThemeTokens {
  const defaults = mode === "dark" ? darkTokens : lightTokens;
  if (paletteId === "custom" && customTheme)
    return { ...defaults, ...customThemeTools.compileVariant(customTheme[mode], mode) };
  const palette = THEME_PALETTES.find((item) => item.id === paletteId);
  return { ...defaults, ...palette?.[mode] };
}
export function createCustomTheme(palette: ThemePaletteId, customTheme?: CustomTheme | null): CustomTheme {
  const variant = (mode: ResolvedThemeMode) => {
    const tokens = getThemeTokens(palette, mode, customTheme);
    return {
      background: customThemeTools.hslToHex(tokens.background),
      surface: customThemeTools.hslToHex(tokens.surface),
      accent: customThemeTools.hslToHex(tokens.accent),
    };
  };
  return { version: 1, light: variant("light"), dark: variant("dark") };
}
export function getThemeVariables(
  paletteId: ThemePaletteId,
  mode: ResolvedThemeMode,
  customTheme?: CustomTheme | null,
) {
  return Object.fromEntries(
    Object.entries(getThemeTokens(paletteId, mode, customTheme)).map(([key, value]) => [`--${key}`, value]),
  );
}
export function getThemeCssRules(): Record<string, Record<string, string>> {
  const rules: Record<string, Record<string, string>> = {};
  for (const palette of THEME_PALETTES) {
    for (const mode of ["light", "dark"] as const) {
      const selector = `:root[data-palette="${palette.id}"]${mode === "dark" ? ".dark" : ":not(.dark)"}`;
      rules[selector] = { "color-scheme": mode, ...getThemeVariables(palette.id, mode) };
    }
  }
  return {
    ":root": { "color-scheme": "light", ...getThemeVariables(DEFAULT_THEME_PALETTE, "light") },
    ".dark": { "color-scheme": "dark", ...getThemeVariables(DEFAULT_THEME_PALETTE, "dark") },
    ...rules,
  };
}
export function getThemeColor(palette: ThemePaletteId, mode: ResolvedThemeMode, customTheme?: CustomTheme | null) {
  return `hsl(${getThemeTokens(palette, mode, customTheme).background})`;
}
export const APP_THEME_COLORS = {
  light: getThemeColor(DEFAULT_THEME_PALETTE, "light"),
  dark: getThemeColor(DEFAULT_THEME_PALETTE, "dark"),
};

export function readThemePreferences() {
  let mode: unknown;
  let palette: unknown;
  try {
    mode = window.localStorage.getItem(THEME_STORAGE_KEYS.mode);
  } catch {}
  try {
    palette = window.localStorage.getItem(THEME_STORAGE_KEYS.palette);
  } catch {}
  let customTheme: CustomTheme | null = null;
  try {
    customTheme = customThemeTools.parse(window.localStorage.getItem(THEME_STORAGE_KEYS.customTheme));
  } catch {}
  const selectedPalette = normalizeThemePalette(palette);
  return {
    mode: normalizeThemeMode(mode),
    palette: selectedPalette === "custom" && !customTheme ? DEFAULT_THEME_PALETTE : selectedPalette,
    customTheme,
  };
}
export function applyTheme(
  mode: ThemeMode,
  palette: ThemePaletteId,
  prefersDark: boolean,
  customTheme?: CustomTheme | null,
) {
  const resolvedMode = resolveThemeMode(mode, prefersDark);
  const root = document.documentElement;
  root.classList.toggle("dark", resolvedMode === "dark");
  root.dataset.palette = palette;
  root.dataset.themeMode = mode;
  const overrides: Record<string, string> =
    palette === "custom" && customTheme ? getThemeVariables(palette, resolvedMode, customTheme) : {};
  for (const key of PALETTE_TOKEN_KEYS) {
    const property = `--${key}`;
    if (property in overrides) root.style.setProperty(property, overrides[property]);
    else root.style.removeProperty(property);
  }
  // Update both Next.js media-specific tags, including manual overrides of system mode.
  const color = getThemeColor(palette, resolvedMode, customTheme);
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    if (meta.getAttribute("content") !== color) meta.setAttribute("content", color);
  });
  return resolvedMode;
}

// The bootstrap runs before hydration, with its data derived from the same registry.
export function getThemeInitScript() {
  const config = JSON.stringify({
    keys: THEME_STORAGE_KEYS,
    modes: THEME_MODES,
    defaultPalette: DEFAULT_THEME_PALETTE,
    colors: Object.fromEntries(
      THEME_PALETTES.map(({ id }) => [
        id,
        {
          light: getThemeColor(id, "light"),
          dark: getThemeColor(id, "dark"),
        },
      ]),
    ),
  });
  return `(() => {
    const config = ${config};
    const tools = (${createCustomThemeTools.toString()})();
    let storedMode, storedPalette, customTheme;
    try { storedMode = localStorage.getItem(config.keys.mode); } catch {}
    try { storedPalette = localStorage.getItem(config.keys.palette); } catch {}
    try { customTheme = tools.parse(localStorage.getItem(config.keys.customTheme)); } catch {}
    const mode = config.modes.includes(storedMode) ? storedMode : "system";
    const palette = storedPalette === "custom" && customTheme ? "custom" : Object.hasOwn(config.colors, storedPalette) ? storedPalette : config.defaultPalette;
    const resolved = mode === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : mode;
    const root = document.documentElement;
    root.classList.toggle("dark", resolved === "dark");
    root.dataset.palette = palette;
    root.dataset.themeMode = mode;
    let color = palette === "custom" ? "hsl(" + tools.compileVariant(customTheme[resolved], resolved).background + ")" : config.colors[palette][resolved];
    if (palette === "custom") Object.entries(tools.compileVariant(customTheme[resolved], resolved)).forEach(([key,value]) => root.style.setProperty("--"+key, value));
    document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.setAttribute("content", color));
  })();`;
}
