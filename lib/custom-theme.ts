import type { PaletteTokens, ResolvedThemeMode } from "@/lib/theme";

export interface CustomThemeVariant {
  background: string;
  surface: string;
  accent: string;
}
export interface CustomTheme {
  version: 1;
  light: CustomThemeVariant;
  dark: CustomThemeVariant;
}
export type CustomThemeIssue = "color" | "surfaces" | "accent";

// Keep this factory self-contained: the bootstrap serializes it so validation
// and colour derivation are identical before hydration and during editing.
export function createCustomThemeTools() {
  function isHex(value: unknown): value is string {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  }
  function rgb(hex: string) {
    return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  }
  function luminance(hex: string) {
    const channels = rgb(hex).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }
  function contrast(first: string, second: string) {
    const a = luminance(first),
      b = luminance(second);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  function mix(first: string, second: string, weight: number) {
    const a = rgb(first),
      b = rgb(second);
    return (
      "#" +
      a
        .map((value, index) =>
          Math.round((value * (1 - weight) + b[index] * weight) * 255)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  }
  function hexToHsl(hex: string) {
    const [r, g, b] = rgb(hex);
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b),
      delta = max - min;
    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (delta !== 0) {
      h = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
      h = (h * 60 + 360) % 360;
    }
    return `${h.toFixed(4)} ${(s * 100).toFixed(4)}% ${(l * 100).toFixed(4)}%`;
  }
  function hslToHex(hsl: string) {
    const [h, sPercent, lPercent] = hsl.replaceAll("%", "").split(" ").map(Number);
    const s = sPercent / 100,
      l = lPercent / 100,
      a = s * Math.min(l, 1 - l);
    return (
      "#" +
      [0, 8, 4]
        .map((n) => {
          const k = (n + h / 30) % 12;
          return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255)
            .toString(16)
            .padStart(2, "0");
        })
        .join("")
    );
  }
  function colors(variant: CustomThemeVariant, mode: ResolvedThemeMode) {
    const foreground = mode === "light" ? "#182028" : "#f4f6f8";
    const surfaces = {
      background: variant.background,
      surface: variant.surface,
      "surface-muted": mix(variant.surface, foreground, 0.04),
      "surface-raised": mix(variant.surface, mode === "light" ? "#ffffff" : foreground, 0.02),
    };
    let muted = foreground;
    for (const weight of [0.65, 0.75, 0.85, 1]) {
      const candidate = mix(variant.surface, foreground, weight);
      if (Object.values(surfaces).every((surface) => contrast(surface, candidate) >= 4.5)) {
        muted = candidate;
        break;
      }
    }
    return Object.assign({}, surfaces, {
      foreground,
      muted,
      border: mix(variant.surface, foreground, 0.25),
      accent: variant.accent,
    });
  }
  function compileVariant(variant: CustomThemeVariant, mode: ResolvedThemeMode): PaletteTokens {
    return Object.fromEntries(
      Object.entries(colors(variant, mode)).map(([key, hex]) => [key, hexToHsl(hex)]),
    ) as PaletteTokens;
  }
  function variantIssue(value: unknown, mode: ResolvedThemeMode): CustomThemeIssue | null {
    if (!value || typeof value !== "object") return "color";
    const variant = value as CustomThemeVariant;
    if (![variant.background, variant.surface, variant.accent].every(isHex)) return "color";
    const compiled = colors(variant, mode);
    const surfaces = [compiled.background, compiled.surface, compiled["surface-muted"], compiled["surface-raised"]];
    if (!surfaces.every((surface) => contrast(surface, compiled.foreground) >= 4.5)) return "surfaces";
    if (!surfaces.every((surface) => contrast(surface, compiled.accent) >= 4.5)) return "accent";
    return null;
  }
  function normalize(value: unknown): CustomTheme | null {
    if (!value || typeof value !== "object") return null;
    const theme = value as CustomTheme;
    if (theme.version !== 1 || variantIssue(theme.light, "light") || variantIssue(theme.dark, "dark")) return null;
    const copy = (variant: CustomThemeVariant) => ({
      background: variant.background.toLowerCase(),
      surface: variant.surface.toLowerCase(),
      accent: variant.accent.toLowerCase(),
    });
    return { version: 1, light: copy(theme.light), dark: copy(theme.dark) };
  }
  function parse(value: string | null): CustomTheme | null {
    if (!value || value.length > 2048) return null;
    try {
      return normalize(JSON.parse(value));
    } catch {
      return null;
    }
  }
  return { isHex, contrast, hexToHsl, hslToHex, compileVariant, variantIssue, normalize, parse };
}
export const customThemeTools = createCustomThemeTools();
