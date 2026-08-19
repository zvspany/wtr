import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { getNotificationWorkerHealth } from "@/lib/notification-diagnostics";
import {
  getDeviceBriefHistory,
  getNotificationJobStatuses,
  getNotificationWorkerHeartbeat,
  initializePushDatabase,
  markMorningBriefSent,
  markTomorrowBriefSent,
  recordNotificationJobAttempt,
  recordNotificationJobFailure,
  recordNotificationJobSuccess,
  recordNotificationWorkerHeartbeat,
  upsertPushSubscription,
} from "@/lib/push-store";
import type { WarningPushSubscription } from "@/types/notifications";

const subscription: WarningPushSubscription = {
  endpoint: "https://push.example/device-1",
  subscription: {
    endpoint: "https://push.example/device-1",
    keys: { p256dh: "key", auth: "auth" },
  },
  province: null,
  region: "GLOBAL",
  language: "pl",
  enabled: false,
  morningBriefEnabled: true,
  tomorrowBriefEnabled: true,
  latitude: 52.2,
  longitude: 21,
  locationName: "Warszawa",
  timezone: "Europe/Warsaw",
  countyTeryt: null,
  warningAreaMode: "location",
  temperatureUnit: "c",
  windSpeedUnit: "kmh",
  precipitationUnit: "mm",
  pressureUnit: "hpa",
  distanceUnit: "km",
  createdAt: "2026-08-04T09:00:00.000Z",
  updatedAt: "2026-08-04T09:00:00.000Z",
};

describe("notification diagnostics", () => {
  let database: Database.Database;

  beforeEach(() => {
    database = new Database(":memory:");
    initializePushDatabase(database);
    upsertPushSubscription(subscription, database);
  });

  afterEach(() => database.close());

  it("stores worker heartbeat and classifies its health", () => {
    const heartbeatAt = "2026-08-04T10:00:00.000Z";
    recordNotificationWorkerHeartbeat(heartbeatAt, database);

    expect(getNotificationWorkerHeartbeat(database)).toBe(heartbeatAt);
    expect(getNotificationWorkerHealth(heartbeatAt, Date.parse("2026-08-04T10:01:59.000Z"))).toBe("active");
    expect(getNotificationWorkerHealth(heartbeatAt, Date.parse("2026-08-04T10:02:01.000Z"))).toBe("inactive");
    expect(getNotificationWorkerHealth(null)).toBe("unknown");
  });

  it("stores the latest result for each notification job", () => {
    recordNotificationJobAttempt("warnings", "2026-08-04T10:00:00.000Z", database);
    recordNotificationJobFailure("warnings", "IMGW unavailable", "2026-08-04T10:00:05.000Z", database);
    recordNotificationJobAttempt("warnings", "2026-08-04T10:04:59.000Z", database);
    recordNotificationJobSuccess("warnings", { sent: 2, failed: 0 }, "2026-08-04T10:05:00.000Z", database);

    expect(getNotificationJobStatuses(database).warnings).toMatchObject({
      lastAttemptAt: "2026-08-04T10:04:59.000Z",
      lastSuccessAt: "2026-08-04T10:05:00.000Z",
      lastFailureAt: "2026-08-04T10:00:05.000Z",
      lastError: "IMGW unavailable",
      lastResult: { sent: 2, failed: 0 },
    });
  });

  it("returns brief history only for the requested device", () => {
    markMorningBriefSent(subscription.endpoint, "2026-08-04", database);
    markTomorrowBriefSent(subscription.endpoint, "2026-08-05", database);

    const history = getDeviceBriefHistory(subscription.endpoint, database);
    expect(history.lastMorningBriefAt).toBeTruthy();
    expect(history.lastTomorrowBriefAt).toBeTruthy();
    expect(getDeviceBriefHistory("https://push.example/other", database)).toEqual({
      lastMorningBriefAt: null,
      lastTomorrowBriefAt: null,
    });
  });
});
