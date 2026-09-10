import type { NotificationWorkerHealth } from "@/types/notifications";

export const WORKER_ACTIVE_WINDOW_MS = 2 * 60 * 1000;

export function getNotificationWorkerHealth(
  lastHeartbeatAt: string | null,
  now = Date.now(),
): NotificationWorkerHealth {
  if (!lastHeartbeatAt) return "unknown";
  const heartbeatTimestamp = new Date(lastHeartbeatAt).getTime();
  if (Number.isNaN(heartbeatTimestamp)) return "unknown";
  return now - heartbeatTimestamp <= WORKER_ACTIVE_WINDOW_MS ? "active" : "inactive";
}

export function getNotificationErrorMessage(error: unknown) {
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError"))
    return "Notification upstream timed out.";
  return "Notification job failed. Check upstream availability and server configuration.";
}
