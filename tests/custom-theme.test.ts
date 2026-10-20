import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { customThemeTools, type CustomTheme } from "@/lib/custom-theme";
import {
  applyTheme,
  createCustomTheme,
  DEFAULT_THEME_PALETTE,
  getThemeInitScript,
  getThemeTokens,
  PALETTE_TOKEN_KEYS,
  readThemePreferences,
  THEME_PALETTES,
  THEME_STORAGE_KEYS,
} from "@/lib/theme";

const custom: CustomTheme = {
  version: 1,
  light: { background: "#f4eee8", surface: "#fffaf5", accent: "#7a3523" },
  dark: { background: "#161b20", surface: "#20272e", accent: "#a5c9df" },
};

function browser(saved: unknown, mode: string, prefersDark: boolean) {
  const values = new Map<string, string>([
    [THEME_STORAGE_KEYS.mode, mode],
    [THEME_STORAGE_KEYS.palette, "custom"],
  ]);
  if (saved !== undefined)
    values.set(THEME_STORAGE_KEYS.customTheme, typeof saved === "string" ? saved : JSON.stringify(saved));
  const style = new Map<string, string>();
  const classes = new Set<string>();
  const root = {
    dataset: {} as Record<string, string>,
    classList: { toggle: (key: string, active: boolean) => (active ? classes.add(key) : classes.delete(key)) },
    style: {
      setProperty: (key: string, value: string) => style.set(key, value),
      removeProperty: (key: string) => style.delete(key),
    },
  };
  const meta = new Map<string, string>();
  const document = {
    documentElement: root,
    querySelectorAll: () => [
      {
        getAttribute: (key: string) => meta.get(key),
        setAttribute: (key: string, value: string) => meta.set(key, value),
      },
    ],
  };
  const storage = { getItem: (key: string) => values.get(key) ?? null };
  return {
    root,
    style,
    classes,
    meta,
    document,
    storage,
    window: { localStorage: storage, matchMedia: () => ({ matches: prefersDark }) },
  };
}
afterEach(() => vi.unstubAllGlobals());

describe("custom theme validation and derivation", () => {
  it.each(THEME_PALETTES.map(({ id }) => id))("can start from %s in both modes", (id) => {
    const seed = createCustomTheme(id);
    expect(customThemeTools.normalize(seed)).toEqual(seed);
    for (const mode of ["light", "dark"] as const) {
      const compiled = customThemeTools.compileVariant(seed[mode], mode);
      for (const key of PALETTE_TOKEN_KEYS) expect(compiled[key]).not.toContain("NaN");
      for (const text of ["foreground", "muted", "accent"] as const) {
        for (const surface of ["background", "surface", "surface-muted", "surface-raised"] as const) {
          expect(
            customThemeTools.contrast(
              customThemeTools.hslToHex(compiled[text]),
              customThemeTools.hslToHex(compiled[surface]),
            ),
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
  it.each(["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#7a3523", "#a5c9df"])(
    "round trips %s without losing colour channels",
    (hex) => {
      expect(customThemeTools.hslToHex(customThemeTools.hexToHsl(hex))).toBe(hex);
    },
  );
  it.each([
    null,
    [],
    {},
    { version: 2, light: custom.light, dark: custom.dark },
    { ...custom, dark: null },
    { ...custom, light: { ...custom.light, accent: "red" } },
    { ...custom, light: { ...custom.light, accent: "#fff" } },
    { ...custom, light: { ...custom.light, background: "url(https://example.com)" } },
  ])("rejects malformed, unsupported and non-hex settings (%j)", (input) => {
    expect(customThemeTools.normalize(input)).toBeNull();
  });
  it("rejects unreadable surfaces and accents without replacing the user's colours", () => {
    expect(customThemeTools.variantIssue({ ...custom.light, background: "#000000" }, "light")).toBe("surfaces");
    expect(customThemeTools.variantIssue({ ...custom.dark, surface: "#ffffff" }, "dark")).toBe("surfaces");
    expect(customThemeTools.variantIssue({ ...custom.light, accent: custom.light.surface }, "light")).toBe("accent");
    expect(customThemeTools.normalize({ ...custom, light: { ...custom.light, accent: "#ffffff" } })).toBeNull();
  });
  it("bounds persisted data, handles corrupt JSON and strips unknown fields", () => {
    expect(customThemeTools.parse("{")).toBeNull();
    expect(customThemeTools.parse(JSON.stringify({ ...custom, extra: "a".repeat(2048) }))).toBeNull();
    expect(
      customThemeTools.normalize({
        ...custom,
        extra: "ignored",
        light: { ...custom.light, accent: "#7A3523", extra: "ignored" },
      }),
    ).toEqual(custom);
  });
  it("retains semantic weather colours and removes inline overrides when returning to a preset", () => {
    for (const mode of ["light", "dark"] as const) {
      const tokens = getThemeTokens("custom", mode, custom);
      const defaults = getThemeTokens(DEFAULT_THEME_PALETTE, mode);
      for (const key of Object.keys(tokens) as (keyof typeof tokens)[]) {
        if (!PALETTE_TOKEN_KEYS.some((editable) => editable === key)) expect(tokens[key]).toBe(defaults[key]);
      }
    }
    const context = browser(custom, "light", false);
    vi.stubGlobal("document", context.document);
    applyTheme("light", "custom", false, custom);
    expect(context.style.size).toBe(PALETTE_TOKEN_KEYS.length);
    applyTheme("dark", "ink", false, custom);
    expect(context.style.size).toBe(0);
    expect(context.root.dataset.palette).toBe("ink");
  });
});

describe("custom theme startup", () => {
  for (const mode of ["light", "dark", "system"]) {
    it.each([false, true])(`matches the runtime for saved custom/${mode} (system dark: %s)`, (prefersDark) => {
      const initial = browser(custom, mode, prefersDark);
      runInNewContext(getThemeInitScript(), {
        window: initial.window,
        document: initial.document,
        localStorage: initial.storage,
      });
      const runtime = browser(custom, mode, prefersDark);
      vi.stubGlobal("window", runtime.window);
      vi.stubGlobal("document", runtime.document);
      const preferences = readThemePreferences();
      expect(preferences.customTheme).toEqual(custom);
      applyTheme(preferences.mode, preferences.palette, prefersDark, preferences.customTheme);
      expect(initial.root.dataset).toEqual(runtime.root.dataset);
      expect(initial.classes).toEqual(runtime.classes);
      expect(initial.style).toEqual(runtime.style);
      expect(initial.meta).toEqual(runtime.meta);
    });
  }
  it.each([
    undefined,
    "broken JSON",
    { ...custom, version: 9 },
    { ...custom, dark: { ...custom.dark, accent: "#20272e" } },
  ])("falls back from unavailable or invalid saved themes (%j)", (saved) => {
    const context = browser(saved, "dark", false);
    runInNewContext(getThemeInitScript(), {
      window: context.window,
      document: context.document,
      localStorage: context.storage,
    });
    expect(context.root.dataset.palette).toBe(DEFAULT_THEME_PALETTE);
    expect(context.style.size).toBe(0);
    vi.stubGlobal("window", context.window);
    expect(readThemePreferences().palette).toBe(DEFAULT_THEME_PALETTE);
    expect(readThemePreferences().customTheme).toBeNull();
  });
});
