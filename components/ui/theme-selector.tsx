"use client";

import type { CSSProperties } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/layout/theme-provider";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import { getThemeVariables, THEME_MODES, THEME_PALETTES, type ThemeMode } from "@/lib/theme";

const modeOptions = {
  light: { label: "theme.mode.light", icon: Sun },
  dark: { label: "theme.mode.dark", icon: Moon },
  system: { label: "theme.mode.system", icon: Monitor },
} satisfies Record<ThemeMode, { label: TranslationKey; icon: typeof Sun }>;

export function ThemeSelector() {
  const { mode, palette, resolvedMode, ready, setMode, setPalette } = useTheme();
  const { t } = useI18n();

  return (
    <div className="space-y-5">
      <fieldset disabled={!ready}>
        <legend className="mb-2 text-sm font-medium">{t("theme.mode.label")}</legend>
        <div className="grid grid-cols-3 gap-2">
          {THEME_MODES.map((value) => {
            const { icon: Icon, label } = modeOptions[value];
            return (
              <label key={value} className="relative min-w-0 cursor-pointer">
                <input
                  type="radio"
                  name="theme-mode"
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  className="peer sr-only"
                />
                <span className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-card border border-border/70 bg-surface px-1 py-2 text-xs text-muted transition-colors peer-checked:border-accent peer-checked:bg-accent/10 peer-checked:text-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-disabled:cursor-wait peer-disabled:opacity-60 sm:flex-row sm:gap-2 sm:px-2 sm:py-3 sm:text-sm">
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  {t(label)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset disabled={!ready}>
        <legend className="mb-2 text-sm font-medium">{t("theme.palette.label")}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {THEME_PALETTES.map((option) => (
            <label key={option.id} className="relative min-w-0 cursor-pointer">
              <input
                type="radio"
                name="theme-palette"
                value={option.id}
                checked={palette === option.id}
                onChange={() => setPalette(option.id)}
                aria-describedby={`theme-${option.id}-description`}
                className="peer sr-only"
              />
              <span className="flex h-full items-center gap-3 rounded-card border border-border/70 bg-surface p-3 transition-colors peer-checked:border-accent peer-checked:bg-accent/5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-disabled:cursor-wait peer-disabled:opacity-60 sm:flex-col sm:items-stretch">
                <span
                  aria-hidden="true"
                  style={getThemeVariables(option.id, resolvedMode) as CSSProperties}
                  className="block w-24 shrink-0 rounded-lg border border-border bg-background p-2 sm:w-full"
                >
                  <span className="flex h-14 items-center gap-2 rounded-md border border-border bg-surface px-2">
                    <span className="size-5 shrink-0 rounded-full bg-accent" />
                    <span className="flex flex-1 flex-col gap-2">
                      <span className="h-1.5 w-full rounded-full bg-foreground" />
                      <span className="h-1.5 w-2/3 rounded-full bg-muted" />
                    </span>
                  </span>
                </span>
                <span className="block min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2 text-sm font-medium">
                    {t(option.nameKey)}
                    <Check
                      className={`size-4 shrink-0 text-accent ${palette === option.id ? "" : "invisible"}`}
                      aria-hidden="true"
                    />
                  </span>
                  <span id={`theme-${option.id}-description`} className="mt-1 block text-xs leading-5 text-muted">
                    {t(option.descriptionKey)}
                  </span>
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
