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
  return error instanceof Error ? error.message : "Unknown notification job error.";
}
