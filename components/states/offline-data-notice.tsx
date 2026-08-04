"use client";

import { WifiOff } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/weather-utils";
import { cn } from "@/lib/utils";

export function OfflineDataNotice({
  title,
  description,
  fetchedAt,
  compact = false,
}: {
  title: string;
  description: string;
  fetchedAt?: string | null;
  compact?: boolean;
}) {
  const { language, t } = useI18n();

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-card border border-warning/25 bg-warning/10 text-warning",
        compact ? "p-3" : "p-4",
      )}
    >
      <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-xs leading-5 text-muted">{description}</p>
        {fetchedAt && (
          <p className="mt-1 text-xs font-medium text-warning">
            {t("offline.lastChecked", { date: formatDateTime(fetchedAt, language) })}
          </p>
        )}
      </div>
    </div>
  );
}
