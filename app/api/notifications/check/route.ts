import { logServerError } from "@/lib/server-errors";
import { NextResponse } from "next/server";
import { isNotificationCronAuthorized } from "@/lib/notification-cron-auth";
import { getNotificationErrorMessage } from "@/lib/notification-diagnostics";
import { fetchWarningAreaGeometry } from "@/lib/server-warning-areas";
import { fetchMeteoWarnings } from "@/lib/server-warnings";
import { resolveWarningsForPoint } from "@/lib/warning-area-resolution";
import {
  getPushSubscriptions,
  hasSentWarning,
  markWarningSent,
  pruneSentWarnings,
  recordNotificationJobAttempt,
  recordNotificationJobFailure,
  recordNotificationJobSuccess,
  removePushSubscription,
} from "@/lib/push-store";
import { isWebPushConfigured, sendWarningNotification } from "@/lib/push-service";
import type { WeatherWarning } from "@/types/imgw";

export const runtime = "nodejs";

function getTimestamp(value: string | null) {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function isRelevantWarning(warning: WeatherWarning, now: number) {
  const validTo = getTimestamp(warning.validTo);
  return warning.kind === "meteo" && (validTo === null || validTo > now);
}

export async function GET(request: Request) {
  if (!isNotificationCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  recordNotificationJobAttempt("warnings");
  if (!isWebPushConfigured()) {
    recordNotificationJobFailure("warnings", "Web Push is not configured.");
    return NextResponse.json({ error: "Web Push is not configured." }, { status: 503 });
  }

  try {
    const now = Date.now();
    const [warnings, geometry] = await Promise.all([
      fetchMeteoWarnings(AbortSignal.timeout(12_000)).then((items) =>
        items.filter((warning) => isRelevantWarning(warning, now)),
      ),
      fetchWarningAreaGeometry("meteo", AbortSignal.timeout(12_000)),
    ]);
    const subscriptions = getPushSubscriptions().filter(
      (subscription) =>
        subscription.region === "PL" &&
        subscription.enabled &&
        (subscription.warningAreaMode === "province"
          ? subscription.province !== null
          : Number.isFinite(subscription.latitude) && Number.isFinite(subscription.longitude)),
    );
    const activeWarningIds = new Set(warnings.map((warning) => warning.id));
    let sent = 0;
    let skipped = 0;
    let failed = 0;

    pruneSentWarnings(activeWarningIds);

    for (const subscription of subscriptions) {
      try {
        const pointWarnings =
          Number.isFinite(subscription.latitude) && Number.isFinite(subscription.longitude)
            ? resolveWarningsForPoint(
                geometry,
                warnings,
                subscription.latitude as number,
                subscription.longitude as number,
              ).warnings
            : [];
        const matchingWarnings =
          subscription.warningAreaMode === "province"
            ? warnings.filter(
                (warning) => subscription.province !== null && warning.provinces.includes(subscription.province),
              )
            : pointWarnings;
        for (const warning of matchingWarnings) {
          if (hasSentWarning(subscription.endpoint, warning.id)) {
            skipped += 1;
            continue;
          }

          try {
            await sendWarningNotification(subscription, warning);
            markWarningSent(subscription.endpoint, warning.id);
            sent += 1;
          } catch (error) {
            logServerError("notification-delivery");
            failed += 1;
            const statusCode =
              typeof error === "object" && error !== null && "statusCode" in error ? Number(error.statusCode) : null;
            if (statusCode === 404 || statusCode === 410) removePushSubscription(subscription.endpoint);
          }
        }
      } catch {
        logServerError("notification-delivery");
        failed += 1;
      }
    }

    const result = {
      ok: true,
      subscriptions: subscriptions.length,
      warnings: warnings.length,
      sent,
      skipped,
      failed,
    };
    recordNotificationJobSuccess("warnings", result);
    return NextResponse.json(result);
  } catch (error) {
    const details = getNotificationErrorMessage(error);
    recordNotificationJobFailure("warnings", details);
    return NextResponse.json(
      {
        error: "Unable to check IMGW meteorological warnings.",
        details,
      },
      { status: 502 },
    );
  }
}
