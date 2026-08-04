"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { fetchNotificationDiagnostics } from "@/lib/notification-api";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/weather-utils";
import type { NotificationDiagnostics } from "@/types/notifications";

export function NotificationDiagnosticsPanel() {
  const { language, t } = useI18n();
  const [diagnostics, setDiagnostics] = useState<NotificationDiagnostics | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  const loadDiagnostics = useCallback(async (signal?: AbortSignal) => {
    if (!("serviceWorker" in navigator)) return;
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (signal?.aborted) return;
      setIsLoading(true);
      setHasError(false);
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) throw new Error("Push subscription is unavailable.");
      setDiagnostics(await fetchNotificationDiagnostics(subscription.endpoint, signal));
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setHasError(true);
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => void loadDiagnostics(controller.signal), 0);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [loadDiagnostics]);

  const workerHealth = diagnostics?.worker.health ?? "unknown";
  const workerLabel = t(`settings.notifications.diagnostics.worker.${workerHealth}`);
  const formatValue = (value: string | null | undefined) =>
    value ? formatDateTime(value, language) : t("settings.notifications.diagnostics.never");
  const rows = [
    {
      label: t("settings.notifications.diagnostics.warningCheck"),
      value: formatValue(diagnostics?.jobs.warnings.lastSuccessAt),
    },
    {
      label: t("settings.notifications.diagnostics.morningBrief"),
      value: formatValue(diagnostics?.device.lastMorningBriefAt),
    },
    {
      label: t("settings.notifications.diagnostics.tomorrowBrief"),
      value: formatValue(diagnostics?.device.lastTomorrowBriefAt),
    },
  ];

  return (
    <section className="mt-5 border-t border-border/65 pt-4" aria-labelledby="notification-diagnostics-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 id="notification-diagnostics-title" className="flex items-center gap-2 text-sm font-semibold">
            <Activity className="size-4 text-accent" aria-hidden="true" />
            {t("settings.notifications.diagnostics.title")}
          </h4>
          <p className="mt-1 text-xs leading-5 text-muted">{t("settings.notifications.diagnostics.description")}</p>
        </div>
        <Button
          type="button"
          variant="icon"
          className="size-9 shrink-0"
          title={t("settings.notifications.diagnostics.refresh")}
          aria-label={t("settings.notifications.diagnostics.refresh")}
          disabled={isLoading}
          onClick={() => void loadDiagnostics()}
        >
          <RefreshCw className={cn("size-4", isLoading && "animate-spin")} aria-hidden="true" />
        </Button>
      </div>

      {hasError ? (
        <p className="mt-3 text-xs font-medium text-warning">{t("settings.notifications.diagnostics.error")}</p>
      ) : (
        <div className="mt-3 divide-y divide-border/60 border-y border-border/60">
          <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
            <span className="text-muted">{t("settings.notifications.diagnostics.worker")}</span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 font-semibold",
                workerHealth === "active" ? "text-accent" : workerHealth === "inactive" ? "text-warning" : "text-muted",
              )}
            >
              <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
              {workerLabel}
            </span>
          </div>
          {diagnostics?.worker.lastHeartbeatAt && (
            <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
              <span className="text-muted">{t("settings.notifications.diagnostics.heartbeat")}</span>
              <span className="text-right font-medium">{formatValue(diagnostics.worker.lastHeartbeatAt)}</span>
            </div>
          )}
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-3 py-2.5 text-xs">
              <span className="text-muted">{row.label}</span>
              <span className="text-right font-medium">{isLoading && !diagnostics ? "…" : row.value}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
