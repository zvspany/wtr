"use client";

import { useId, useState, type CSSProperties, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useTheme, type ThemeSaveResult } from "@/components/layout/theme-provider";
import { customThemeTools, type CustomTheme, type CustomThemeVariant } from "@/lib/custom-theme";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import { createCustomTheme, THEME_PALETTES, type BuiltInThemePaletteId, type ResolvedThemeMode } from "@/lib/theme";

const colorFields = [
  { key: "background", label: "theme.custom.background" },
  { key: "surface", label: "theme.custom.surface" },
  { key: "accent", label: "theme.custom.accent" },
] as const satisfies readonly { key: keyof CustomThemeVariant; label: TranslationKey }[];

export function ThemeEditor({
  initial,
  initialPalette,
  onClose,
}: {
  initial: CustomTheme;
  initialPalette: BuiltInThemePaletteId;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { saveCustomTheme } = useTheme();
  const id = useId();
  const [draft, setDraft] = useState(initial);
  const [base, setBase] = useState(initialPalette);
  const [result, setResult] = useState<ThemeSaveResult | null>(null);
  const issues = {
    light: customThemeTools.variantIssue(draft.light, "light"),
    dark: customThemeTools.variantIssue(draft.dark, "dark"),
  };
  const invalid = Boolean(issues.light || issues.dark);

  function changeColor(mode: ResolvedThemeMode, field: keyof CustomThemeVariant, value: string) {
    setResult(null);
    setDraft((current) => ({ ...current, [mode]: { ...current[mode], [field]: value } }));
  }
  function save(event: FormEvent) {
    event.preventDefault();
    if (!invalid) setResult(saveCustomTheme(draft));
  }

  return (
    <form
      onSubmit={save}
      className="space-y-4 rounded-card border border-border/70 bg-surface-muted/40 p-3 sm:p-4"
      aria-labelledby={`${id}-title`}
    >
      <div>
        <h3 id={`${id}-title`} className="text-sm font-semibold">
          {t("theme.custom.title")}
        </h3>
        <p className="mt-1 text-sm leading-6 text-muted">{t("theme.custom.description")}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-sm font-medium" htmlFor={`${id}-base`}>
          {t("theme.custom.base")}
          <select
            id={`${id}-base`}
            value={base}
            className="surface-control mt-2 block min-h-11 w-full rounded-lg px-3 text-sm text-foreground"
            onChange={(event) => {
              const next = THEME_PALETTES.find((palette) => palette.id === event.target.value)?.id;
              if (next) {
                setBase(next);
                setDraft(createCustomTheme(next));
                setResult(null);
              }
            }}
          >
            {THEME_PALETTES.map((palette) => (
              <option key={palette.id} value={palette.id}>
                {t(palette.nameKey)}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          variant="glass"
          onClick={() => {
            setDraft(createCustomTheme(base));
            setResult(null);
          }}
        >
          {t("theme.custom.reset")}
        </Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {(["light", "dark"] as const).map((mode) => {
          const fallback = createCustomTheme(base)[mode];
          const variant = Object.fromEntries(
            colorFields.map(({ key }) => [
              key,
              customThemeTools.isHex(draft[mode][key]) ? draft[mode][key] : fallback[key],
            ]),
          ) as unknown as CustomThemeVariant;
          const variables = Object.fromEntries(
            Object.entries(customThemeTools.compileVariant(variant, mode)).map(([key, value]) => [`--${key}`, value]),
          );
          return (
            <fieldset
              key={mode}
              className="min-w-0 space-y-3"
              aria-describedby={issues[mode] ? `${id}-${mode}-error` : undefined}
            >
              <legend className="mb-2 text-sm font-semibold">
                {t(mode === "light" ? "theme.mode.light" : "theme.mode.dark")}
              </legend>
              {colorFields.map(({ key, label }) => (
                <div key={key} className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <label className="text-sm" htmlFor={`${id}-${mode}-${key}`}>
                    {t(label)}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={variant[key]}
                      aria-label={`${t(label)} · ${t(mode === "light" ? "theme.mode.light" : "theme.mode.dark")}`}
                      onChange={(event) => changeColor(mode, key, event.target.value)}
                      className="size-11 cursor-pointer rounded-lg border border-border bg-surface p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                    />
                    <input
                      id={`${id}-${mode}-${key}`}
                      type="text"
                      value={draft[mode][key]}
                      onChange={(event) => changeColor(mode, key, event.target.value)}
                      maxLength={7}
                      spellCheck={false}
                      autoComplete="off"
                      aria-label={`${t(label)} HEX · ${t(mode === "light" ? "theme.mode.light" : "theme.mode.dark")}`}
                      aria-invalid={!customThemeTools.isHex(draft[mode][key])}
                      className="surface-control h-11 w-28 rounded-lg px-2 font-mono text-sm uppercase text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                    />
                  </div>
                </div>
              ))}
              <div
                style={variables as CSSProperties}
                className="rounded-lg border border-border bg-background p-3 text-foreground"
                aria-label={`${t("theme.custom.preview")} · ${t(mode === "light" ? "theme.mode.light" : "theme.mode.dark")}`}
              >
                <div className="rounded-lg border border-border bg-surface p-3">
                  <p className="text-sm font-semibold">{t("theme.custom.preview")}</p>
                  <p className="mt-1 text-xs leading-5 text-muted">{t("theme.custom.previewText")}</p>
                  <span className="mt-2 inline-block rounded-md border border-accent/40 bg-accent/10 px-2 py-1 text-xs font-medium text-accent">
                    {t("theme.custom.accent")}
                  </span>
                </div>
              </div>
              {issues[mode] && (
                <p id={`${id}-${mode}-error`} className="text-sm leading-6 text-warning" role="status">
                  {t(`theme.custom.error.${issues[mode]}`)}
                </p>
              )}
            </fieldset>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={invalid}>
          {t("theme.custom.save")}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t("theme.custom.close")}
        </Button>
      </div>
      {result && (
        <p role="status" className="text-sm leading-6 text-muted">
          {t(`theme.custom.result.${result}`)}
        </p>
      )}
    </form>
  );
}
