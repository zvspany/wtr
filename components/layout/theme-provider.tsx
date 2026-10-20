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
import {
  applyTheme,
  DEFAULT_THEME_PALETTE,
  readThemePreferences,
  THEME_STORAGE_KEYS,
  type ResolvedThemeMode,
  type ThemeMode,
  type ThemePaletteId,
} from "@/lib/theme";

type ThemePreferences = { mode: ThemeMode; palette: ThemePaletteId };
interface ThemeContextValue extends ThemePreferences {
  resolvedMode: ResolvedThemeMode;
  ready: boolean;
  setMode: (mode: ThemeMode) => void;
  setPalette: (palette: ThemePaletteId) => void;
}
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<ThemePreferences & { resolvedMode: ResolvedThemeMode; ready: boolean }>({
    mode: "system",
    palette: DEFAULT_THEME_PALETTE,
    resolvedMode: "light",
    ready: false,
  });
  const preferences = useRef<ThemePreferences>({ mode: "system", palette: DEFAULT_THEME_PALETTE });

  const synchronize = useCallback((next: ThemePreferences, prefersDark: boolean) => {
    preferences.current = next;
    const resolvedMode = applyTheme(next.mode, next.palette, prefersDark);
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
      const { mode, palette } = preferences.current;
      applyTheme(mode, palette, media.matches);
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
    (change: Partial<ThemePreferences>) => {
      const next = { ...preferences.current, ...change };
      for (const key of Object.keys(change) as (keyof ThemePreferences)[]) {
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
  const value = useMemo<ThemeContextValue>(
    () => ({ ...state, setMode: (mode) => update({ mode }), setPalette: (palette) => update({ palette }) }),
    [state, update],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider.");
  return context;
}
