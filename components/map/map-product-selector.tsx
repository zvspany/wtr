"use client";

import { useI18n, type TranslationKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { WeatherMapProductId } from "@/types/weather-map";

interface MapProductOption {
  id: WeatherMapProductId;
  titleKey: TranslationKey;
}

export function MapProductSelector({
  products,
  activeProduct,
  variant = "toolbar",
  label,
  className,
  onSelect,
}: {
  products: readonly MapProductOption[];
  activeProduct: WeatherMapProductId;
  variant?: "toolbar" | "overlay";
  label?: string;
  className?: string;
  onSelect: (product: WeatherMapProductId) => void;
}) {
  const { t } = useI18n();
  const overlay = variant === "overlay";

  return (
    <div
      className={cn(
        "rounded-control border border-border/70 p-1",
        overlay
          ? "map-overlay-scroll flex w-full overflow-x-auto bg-surface/95 shadow-card backdrop-blur-sm"
          : "flex min-w-0 flex-wrap bg-surface",
        className,
      )}
      role="radiogroup"
      aria-label={label ?? t("map.product")}
    >
      {products.map((candidate) => {
        const active = activeProduct === candidate.id;
        return (
          <button
            key={candidate.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelect(candidate.id)}
            className={cn(
              "rounded-control px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              overlay && (products.length <= 2 ? "min-w-0 flex-1" : "shrink-0"),
              active ? "bg-foreground text-background" : "text-muted hover:text-foreground",
            )}
          >
            {t(candidate.titleKey)}
          </button>
        );
      })}
    </div>
  );
}
