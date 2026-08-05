"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Building2, CalendarClock, Clock3, MessageSquareText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { isWarningActive } from "@/lib/warning-status";
import { formatDateTime } from "@/lib/weather-utils";
import type { WeatherWarning } from "@/types/imgw";
import type { WarningMapFeature } from "@/types/weather-map";

function levelVariable(level: number | null) {
  if (level === 3) return "--warning-level-3";
  if (level === 2) return "--warning-level-2";
  if (level === 1) return "--warning-level-1";
  if (level === -1) return "--warning-drought";
  return "--muted";
}

export function WarningDetailsSheet({
  area,
  warnings,
  referenceTime,
  onClose,
}: {
  area: WarningMapFeature | null;
  warnings: WeatherWarning[];
  referenceTime: number;
  onClose: () => void;
}) {
  const { language, t } = useI18n();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!area) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => closeButtonRef.current?.focus(), 0);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [area, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {area && (
        <motion.div
          className="modal-overlay modal-safe-area z-[1200] flex items-end justify-center sm:items-stretch sm:justify-end"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onPointerDown={(event) => {
            if (event.currentTarget === event.target) onClose();
          }}
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="warning-area-title"
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="weather-scrollbar max-h-[82dvh] w-full overflow-y-auto rounded-t-panel border border-border/70 bg-surface shadow-card sm:h-full sm:max-h-none sm:max-w-[31rem] sm:rounded-panel"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border/70 bg-surface/95 px-5 py-4 backdrop-blur-sm sm:px-6">
              <div className="min-w-0">
                <p className="section-kicker">{t("map.warnings.details.section")}</p>
                <h2 id="warning-area-title" className="mt-1 truncate text-xl font-semibold">
                  {area.properties.name}
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {area.properties.areaType === "powiat"
                    ? t("map.warnings.details.county")
                    : t("map.warnings.details.catchment")}
                </p>
              </div>
              <Button
                ref={closeButtonRef}
                type="button"
                variant="icon"
                className="size-10 shrink-0"
                aria-label={t("common.close")}
                onClick={onClose}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="divide-y divide-border/70 px-5 sm:px-6">
              {warnings.map((warning) => {
                const variable = levelVariable(warning.level);
                const levelLabel =
                  warning.level === -1
                    ? t("warnings.drought")
                    : warning.level === null
                      ? t("warnings.levelUnknown")
                      : t("warnings.level", { level: warning.level });
                const active = isWarningActive(warning, referenceTime);
                return (
                  <article key={warning.id} className="py-6 first:pt-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-control border px-3 py-1 text-xs font-semibold"
                        style={{
                          borderColor: `hsl(var(${variable}) / 0.4)`,
                          backgroundColor: `hsl(var(${variable}) / 0.12)`,
                          color: `hsl(var(${variable}))`,
                        }}
                      >
                        {levelLabel}
                      </span>
                      <span className="rounded-control border border-border/70 bg-surface-muted px-3 py-1 text-xs font-medium text-muted">
                        {active ? t("map.warnings.status.active") : t("map.warnings.status.upcoming")}
                      </span>
                    </div>

                    <h3 className="mt-4 text-xl font-semibold tracking-tight">{warning.title}</h3>
                    <p className="mt-1 text-sm text-muted">
                      {warning.kind === "meteo" ? t("warnings.meteo") : t("warnings.hydro")}
                    </p>

                    <div className="mt-5 flex items-start gap-3 rounded-card bg-surface-muted p-4 text-sm leading-6">
                      <CalendarClock className="mt-1 size-4 shrink-0 text-accent" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-medium text-muted">{t("map.warnings.details.validity")}</p>
                        <p className="mt-0.5 font-medium">
                          {formatDateTime(warning.validFrom, language)} -{" "}
                          {warning.validTo ? formatDateTime(warning.validTo, language) : t("warnings.untilCancelled")}
                        </p>
                      </div>
                    </div>

                    {warning.description && (
                      <div className="mt-5">
                        <p className="text-xs font-semibold uppercase text-muted">
                          {t("map.warnings.details.description")}
                        </p>
                        <p className="mt-2 whitespace-pre-line text-sm leading-6">{warning.description}</p>
                      </div>
                    )}

                    {warning.probability !== null && (
                      <div className="mt-5">
                        <div className="flex items-end justify-between gap-4">
                          <p className="text-xs font-semibold uppercase text-muted">
                            {t("map.warnings.details.probability")}
                          </p>
                          <p className="text-lg font-semibold tabular-nums" style={{ color: `hsl(var(${variable}))` }}>
                            {warning.probability}%
                          </p>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-border/60">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${warning.probability}%`, backgroundColor: `hsl(var(${variable}))` }}
                          />
                        </div>
                      </div>
                    )}

                    {warning.comment && (
                      <div className="mt-5 flex items-start gap-3">
                        <MessageSquareText className="mt-1 size-4 shrink-0 text-muted" aria-hidden="true" />
                        <div>
                          <p className="text-xs font-semibold uppercase text-muted">
                            {t("map.warnings.details.comment")}
                          </p>
                          <p className="mt-1 text-sm leading-6">{warning.comment}</p>
                        </div>
                      </div>
                    )}

                    <div className="mt-5 space-y-2 border-t border-border/70 pt-4 text-xs leading-5 text-muted">
                      {warning.office && (
                        <p className="flex items-start gap-2">
                          <Building2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          {warning.office}
                        </p>
                      )}
                      {warning.publishedAt && (
                        <p className="flex items-start gap-2">
                          <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          {t("map.warnings.details.published", {
                            date: formatDateTime(warning.publishedAt, language),
                          })}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="sticky bottom-0 border-t border-border/70 bg-surface/95 p-4 backdrop-blur-sm sm:p-5">
              <Button type="button" className="w-full" onClick={onClose}>
                {t("common.close")}
              </Button>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
