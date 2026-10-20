"use client";

import { useId, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { ThemeEditor } from "@/components/settings/theme-editor";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/layout/theme-provider";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import {
  createCustomTheme,
  DEFAULT_THEME_PALETTE,
  getThemeVariables,
  THEME_MODES,
  THEME_PALETTES,
  type ThemeMode,
} from "@/lib/theme";

const modeOptions = {
  light: { label: "theme.mode.light", icon: Sun },
  dark: { label: "theme.mode.dark", icon: Moon },
  system: { label: "theme.mode.system", icon: Monitor },
} satisfies Record<ThemeMode, { label: TranslationKey; icon: typeof Sun }>;

export function ThemeSelector() {
  const { mode, palette, resolvedMode, ready, setMode, setPalette, customTheme, removeCustomTheme } = useTheme();
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [palettesExpanded, setPalettesExpanded] = useState(false);
  const paletteListId = useId();
  const paletteTrigger = useRef<HTMLButtonElement>(null);
  const editorTrigger = useRef<HTMLButtonElement>(null);
  const palettes = [
    ...THEME_PALETTES,
    ...(customTheme
      ? [
          {
            id: "custom" as const,
            nameKey: "theme.palette.custom" as const,
            descriptionKey: "theme.palette.custom.description" as const,
          },
        ]
      : []),
  ];

  const selectedPalette = palettes.find((option) => option.id === palette) ?? palettes[0];
  const closeMobilePalettes = () => {
    if (paletteTrigger.current?.getClientRects().length) {
      setPalettesExpanded(false);
      paletteTrigger.current.focus();
    }
  };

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
      <fieldset
        disabled={!ready}
        onKeyDown={(event) => {
          if (event.key === "Escape") closeMobilePalettes();
        }}
      >
        <legend className="mb-2 text-sm font-medium">{t("theme.palette.label")}</legend>
        <Button
          ref={paletteTrigger}
          type="button"
          variant="glass"
          className="min-h-14 w-full justify-between rounded-card sm:hidden"
          aria-label={t("theme.palette.choose", { palette: t(selectedPalette.nameKey) })}
          aria-expanded={palettesExpanded}
          aria-controls={paletteListId}
          onClick={() => setPalettesExpanded((expanded) => !expanded)}
        >
          <span className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              style={getThemeVariables(palette, resolvedMode, customTheme) as CSSProperties}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background"
            >
              <span className="size-3 rounded-full bg-accent" />
            </span>
            <span className="truncate">{t(selectedPalette.nameKey)}</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`size-4 shrink-0 text-muted ${palettesExpanded ? "rotate-180" : ""}`}
          />
        </Button>
        <div
          id={paletteListId}
          className={`${palettesExpanded ? "grid" : "hidden sm:grid"} mt-2 max-h-80 gap-2 overflow-y-auto p-1 sm:mt-0 sm:max-h-none sm:grid-cols-2 sm:gap-3 sm:overflow-visible`}
        >
          {palettes.map((option) => (
            <label key={option.id} className="relative min-w-0 cursor-pointer sm:last:odd:col-span-2">
              <input
                type="radio"
                name="theme-palette"
                value={option.id}
                checked={palette === option.id}
                onChange={() => setPalette(option.id)}
                onClick={closeMobilePalettes}
                aria-label={t(option.nameKey)}
                aria-describedby={`theme-${option.id}-description`}
                className="peer sr-only"
              />
              <span className="flex h-full items-center gap-3 rounded-card border border-border/70 bg-surface p-3 transition-colors peer-checked:border-accent peer-checked:bg-accent/5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-disabled:cursor-wait peer-disabled:opacity-60">
                <span
                  aria-hidden="true"
                  style={getThemeVariables(option.id, resolvedMode, customTheme) as CSSProperties}
                  className="block w-20 shrink-0 rounded-lg border border-border bg-background p-2 sm:w-24"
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
      <div className="flex flex-wrap gap-2">
        <Button
          ref={editorTrigger}
          type="button"
          variant="glass"
          disabled={!ready}
          aria-expanded={editing}
          aria-controls="custom-theme-editor"
          onClick={() => setEditing((value) => !value)}
        >
          {t(customTheme ? "theme.custom.edit" : "theme.custom.create")}
        </Button>
        {customTheme && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              removeCustomTheme();
              setEditing(false);
              editorTrigger.current?.focus();
            }}
          >
            {t("theme.custom.remove")}
          </Button>
        )}
      </div>
      {editing && (
        <div id="custom-theme-editor">
          <ThemeEditor
            initial={customTheme ?? createCustomTheme(palette)}
            initialPalette={palette === "custom" ? DEFAULT_THEME_PALETTE : palette}
            onClose={() => {
              setEditing(false);
              editorTrigger.current?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}
