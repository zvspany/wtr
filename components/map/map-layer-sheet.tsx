"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CloudRain,
  Layers3,
  Satellite,
  Thermometer,
  ThermometerSun,
  TriangleAlert,
  Wind,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { WEATHER_MAP_LAYERS } from "@/lib/weather-map";
import { cn } from "@/lib/utils";
import type { WeatherMapLayerId } from "@/types/weather-map";

const LAYER_ICONS: Record<WeatherMapLayerId, LucideIcon> = {
  current: ThermometerSun,
  temperature: Thermometer,
  wind: Wind,
  radar: CloudRain,
  satellite: Satellite,
  lightning: Zap,
  warnings: TriangleAlert,
};

export function MapLayerSheet({
  open,
  activeLayer,
  onSelect,
  onClose,
}: {
  open: boolean;
  activeLayer: WeatherMapLayerId;
  onSelect: (layer: WeatherMapLayerId) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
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
  }, [onClose, open]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-overlay modal-safe-area z-[1150] flex items-end justify-center md:hidden"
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
            aria-labelledby="map-layer-sheet-title"
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="w-full rounded-t-panel border border-border/70 bg-surface px-4 pb-5 pt-3 shadow-card"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" aria-hidden="true" />
            <div className="flex items-center justify-between gap-4 border-b border-border/70 pb-3">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-control bg-surface-muted text-accent">
                  <Layers3 className="size-4" aria-hidden="true" />
                </span>
                <h2 id="map-layer-sheet-title" className="text-lg font-semibold">
                  {t("map.layer")}
                </h2>
              </div>
              <Button
                ref={closeButtonRef}
                type="button"
                variant="icon"
                aria-label={t("common.close")}
                onClick={onClose}
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="divide-y divide-border/70 pt-1">
              {WEATHER_MAP_LAYERS.map((candidate) => {
                const active = candidate.id === activeLayer;
                const Icon = LAYER_ICONS[candidate.id];
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    aria-current={active ? "true" : undefined}
                    onClick={() => {
                      onSelect(candidate.id);
                      onClose();
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 px-2 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                      active ? "text-foreground" : "text-muted hover:text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-control",
                        active ? "bg-foreground text-background" : "bg-surface-muted text-muted",
                      )}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 font-medium">{t(candidate.titleKey)}</span>
                    {active && <Check className="size-5 shrink-0 text-accent" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
