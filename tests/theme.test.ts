import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyTheme,
  DEFAULT_THEME_PALETTE,
  getThemeCssRules,
  getThemeInitScript,
  getThemeTokens,
  normalizeThemeMode,
  normalizeThemePalette,
  readThemePreferences,
  resolveThemeMode,
  THEME_MODES,
  THEME_PALETTES,
  THEME_STORAGE_KEYS,
} from "@/lib/theme";
import { translate } from "@/lib/i18n";

function browser(mode: unknown, palette: unknown, prefersDark: boolean, blocked = false) {
  const classes = new Set<string>();
  const root = {
    dataset: {} as Record<string, string>,
    style: { setProperty: vi.fn(), removeProperty: vi.fn() },
    classList: { toggle: (name: string, active: boolean) => (active ? classes.add(name) : classes.delete(name)) },
  };
  const metas = [new Map<string, string>(), new Map<string, string>()];
  const storage = {
    getItem(key: string) {
      if (blocked) throw new Error("Storage unavailable");
      return key === THEME_STORAGE_KEYS.mode ? mode : palette;
    },
  };
  const document = {
    documentElement: root,
    querySelectorAll: () =>
      metas.map((meta) => ({
        getAttribute: (key: string) => meta.get(key),
        setAttribute: (key: string, value: string) => meta.set(key, value),
      })),
  };
  const window = { localStorage: storage, matchMedia: () => ({ matches: prefersDark }) };
  return { root, classes, metas, storage, document, window };
}

afterEach(() => vi.unstubAllGlobals());

describe("theme preferences and pre-hydration bootstrap", () => {
  it("preserves old light/dark selections and normalizes missing, removed and invalid preferences", () => {
    expect(normalizeThemeMode("light")).toBe("light");
    expect(normalizeThemeMode("dark")).toBe("dark");
    for (const value of [null, undefined, "auto", {}, 1]) expect(normalizeThemeMode(value)).toBe("system");
    for (const value of [null, undefined, "removed", "__proto__", {}, 1]) {
      expect(normalizeThemePalette(value)).toBe(DEFAULT_THEME_PALETTE);
    }
  });

  for (const { id } of THEME_PALETTES) {
    for (const mode of [...THEME_MODES, null, "invalid"]) {
      it.each([false, true])(
        `applies ${id}/${mode} consistently before hydration and at runtime (system dark: %s)`,
        (prefersDark) => {
          const initial = browser(mode, id, prefersDark);
          runInNewContext(getThemeInitScript(), {
            document: initial.document,
            window: initial.window,
            localStorage: initial.storage,
          });
          const runtime = browser(mode, id, prefersDark);
          vi.stubGlobal("window", runtime.window);
          vi.stubGlobal("document", runtime.document);
          const preferences = readThemePreferences();
          const resolved = applyTheme(preferences.mode, preferences.palette, prefersDark);
          expect(initial.root.dataset).toEqual(runtime.root.dataset);
          expect(initial.classes).toEqual(runtime.classes);
          expect(initial.metas).toEqual(runtime.metas);
          expect(initial.classes.has("dark")).toBe(resolved === "dark");
          expect(resolved).toBe(resolveThemeMode(normalizeThemeMode(mode), prefersDark));
          expect(runtime.metas[0].get("content")).toBe(`hsl(${getThemeTokens(id, resolved).background})`);
        },
      );
    }
  }

  it.each([null, "removed", "__proto__", "constructor"])(
    "falls back safely for an unavailable palette (%s)",
    (palette) => {
      const context = browser("dark", palette, false);
      runInNewContext(getThemeInitScript(), {
        document: context.document,
        window: context.window,
        localStorage: context.storage,
      });
      expect(context.root.dataset.palette).toBe(DEFAULT_THEME_PALETTE);
      expect(context.classes.has("dark")).toBe(true);
    },
  );

  it("updates late viewport metadata without rewriting already synchronized tags", () => {
    const context = browser("dark", "sage", false);
    vi.stubGlobal("document", context.document);
    const writes = context.metas.map((meta) => vi.spyOn(meta, "set"));
    applyTheme("dark", "sage", false);
    applyTheme("dark", "sage", false);
    for (const write of writes) expect(write).toHaveBeenCalledTimes(1);
    const inserted = new Map([["content", "hsl(210 32% 95%)"]]);
    context.metas.push(inserted);
    applyTheme("dark", "sage", false);
    expect(inserted.get("content")).toBe("hsl(135 12% 12%)");
    for (const write of writes) expect(write).toHaveBeenCalledTimes(1);
  });

  it("follows the system even when browser storage is blocked", () => {
    const context = browser("light", "sand", true, true);
    runInNewContext(getThemeInitScript(), {
      document: context.document,
      window: context.window,
      localStorage: context.storage,
    });
    expect(context.root.dataset).toEqual({ palette: DEFAULT_THEME_PALETTE, themeMode: "system" });
    expect(context.classes.has("dark")).toBe(true);
    vi.stubGlobal("window", context.window);
    expect(readThemePreferences()).toEqual({ mode: "system", palette: DEFAULT_THEME_PALETTE, customTheme: null });
  });
});

// Contrast is checked from the registry so new palettes receive the same coverage.
function luminance(hsl: string) {
  const [h, sPercent, lPercent] = hsl.replaceAll("%", "").split(" ").map(Number);
  const s = sPercent / 100,
    l = lPercent / 100;
  const a = s * Math.min(l, 1 - l);
  const rgb = [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
function contrast(first: string, second: string) {
  const a = luminance(first),
    b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe("palette registry", () => {
  it("has unique stable IDs and translated names/descriptions", () => {
    expect(new Set(THEME_PALETTES.map(({ id }) => id)).size).toBe(THEME_PALETTES.length);
    for (const palette of THEME_PALETTES) {
      expect(palette.id).toMatch(/^[a-z][a-z0-9-]*$/);
      for (const language of ["pl", "en"] as const) {
        expect(translate(language, palette.nameKey)).toBeTruthy();
        expect(translate(language, palette.descriptionKey)).toBeTruthy();
      }
    }
  });
  for (const { id } of THEME_PALETTES) {
    for (const mode of ["light", "dark"] as const) {
      it(`generates ${id}/${mode} CSS and preserves semantic weather colours`, () => {
        const tokens = getThemeTokens(id, mode);
        const defaults = getThemeTokens(DEFAULT_THEME_PALETTE, mode);
        const selector = `:root[data-palette="${id}"]${mode === "dark" ? ".dark" : ":not(.dark)"}`;
        expect(getThemeCssRules()[selector]["--background"]).toBe(tokens.background);
        for (const key of Object.keys(tokens) as (keyof typeof tokens)[]) {
          if (key.startsWith("warning") || key.startsWith("chart-") || key.startsWith("temperature-")) {
            expect(tokens[key]).toBe(defaults[key]);
          }
        }
      });
      it(`keeps ${id}/${mode} body text, secondary text and accent text readable`, () => {
        const tokens = getThemeTokens(id, mode);
        for (const surface of ["background", "surface", "surface-muted", "surface-raised"] as const) {
          for (const text of ["foreground", "muted", "accent"] as const) {
            expect(
              contrast(tokens[surface], tokens[text]),
              `${id}/${mode} ${text} on ${surface}`,
            ).toBeGreaterThanOrEqual(4.5);
          }
        }
      });
    }
  }
});
