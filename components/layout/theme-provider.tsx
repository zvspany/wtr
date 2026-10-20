"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { customThemeTools, type CustomTheme } from "@/lib/custom-theme";
import {
  applyTheme,
  DEFAULT_THEME_PALETTE,
  readThemePreferences,
  THEME_STORAGE_KEYS,
  type ResolvedThemeMode,
  type ThemeMode,
  type ThemePaletteId,
} from "@/lib/theme";

type ThemePreferences = { mode: ThemeMode; palette: ThemePaletteId; customTheme: CustomTheme | null };
export type ThemeSaveResult = "saved" | "session" | "invalid";
interface ThemeContextValue extends ThemePreferences {
  resolvedMode: ResolvedThemeMode;
  ready: boolean;
  setMode: (mode: ThemeMode) => void;
  setPalette: (palette: ThemePaletteId) => void;
  saveCustomTheme: (theme: CustomTheme) => ThemeSaveResult;
  removeCustomTheme: () => void;
}
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<ThemePreferences & { resolvedMode: ResolvedThemeMode; ready: boolean }>({
    mode: "system",
    palette: DEFAULT_THEME_PALETTE,
    customTheme: null,
    resolvedMode: "light",
    ready: false,
  });
  const preferences = useRef<ThemePreferences>({ mode: "system", palette: DEFAULT_THEME_PALETTE, customTheme: null });

  const synchronize = useCallback((next: ThemePreferences, prefersDark: boolean) => {
    preferences.current = next;
    const resolvedMode = applyTheme(next.mode, next.palette, prefersDark, next.customTheme);
    setState({ ...next, resolvedMode, ready: true });
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    preferences.current = readThemePreferences();
    const frame = window.requestAnimationFrame(() => synchronize(preferences.current, media.matches));
    const onSystemChange = () => synchronize(preferences.current, media.matches);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || Object.values(THEME_STORAGE_KEYS).some((key) => key === event.key)) {
        synchronize(readThemePreferences(), media.matches);
      }
    };
    // Next.js can insert fresh viewport metadata after client navigation.
    // applyTheme only writes changed meta values, so its mutations settle.
    const metadataObserver = new MutationObserver(() => {
      const { mode, palette, customTheme } = preferences.current;
      applyTheme(mode, palette, media.matches, customTheme);
    });
    metadataObserver.observe(document.head, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["content"],
    });
    media.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.cancelAnimationFrame(frame);
      metadataObserver.disconnect();
      media.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [synchronize]);

  const update = useCallback(
    (change: Partial<Pick<ThemePreferences, "mode" | "palette">>) => {
      const next = { ...preferences.current, ...change };
      for (const key of Object.keys(change) as ("mode" | "palette")[]) {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEYS[key], next[key]);
        } catch {
          // Keep the selection working for this session when storage is unavailable.
        }
      }
      synchronize(next, window.matchMedia("(prefers-color-scheme: dark)").matches);
    },
    [synchronize],
  );
  const saveCustomTheme = useCallback(
    (theme: CustomTheme): ThemeSaveResult => {
      const normalized = customThemeTools.normalize(theme);
      if (!normalized) return "invalid";
      let result: ThemeSaveResult = "saved";
      try {
        window.localStorage.setItem(THEME_STORAGE_KEYS.customTheme, JSON.stringify(normalized));
        window.localStorage.setItem(THEME_STORAGE_KEYS.palette, "custom");
      } catch {
        result = "session";
      }
      synchronize(
        { ...preferences.current, palette: "custom", customTheme: normalized },
        window.matchMedia("(prefers-color-scheme: dark)").matches,
      );
      return result;
    },
    [synchronize],
  );
  const removeCustomTheme = useCallback(() => {
    const next = { ...preferences.current, customTheme: null };
    if (next.palette === "custom") next.palette = DEFAULT_THEME_PALETTE;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEYS.palette, next.palette);
      window.localStorage.removeItem(THEME_STORAGE_KEYS.customTheme);
    } catch {
      /* Removal still takes effect for this session. */
    }
    synchronize(next, window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, [synchronize]);
  const value = useMemo<ThemeContextValue>(
    () => ({
      ...state,
      setMode: (mode) => update({ mode }),
      setPalette: (palette) => update({ palette }),
      saveCustomTheme,
      removeCustomTheme,
    }),
    [state, update, saveCustomTheme, removeCustomTheme],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider.");
  return context;
}
