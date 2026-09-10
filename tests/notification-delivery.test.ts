import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { GET as morning } from "@/app/api/notifications/daily-brief/route";
import { GET as tomorrow } from "@/app/api/notifications/tomorrow-brief/route";
import { validPushPreference } from "./fixtures/push-subscription";

const mocks = vi.hoisted(() => ({ subscriptions: vi.fn(), send: vi.fn(), mark: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/notification-cron-auth", () => ({ isNotificationCronAuthorized: () => true }));
vi.mock("@/lib/push-store", () => ({
  getPushSubscriptions: mocks.subscriptions,
  hasSentMorningBrief: () => false,
  hasSentTomorrowBrief: () => false,
  markMorningBriefSent: mocks.mark,
  markTomorrowBriefSent: mocks.mark,
  removePushSubscription: mocks.remove,
  recordNotificationJobAttempt: vi.fn(),
  recordNotificationJobFailure: vi.fn(),
  recordNotificationJobSuccess: vi.fn(),
}));
vi.mock("@/lib/push-service", () => ({
  isWebPushConfigured: () => true,
  sendMorningBriefNotification: mocks.send,
  sendTomorrowBriefNotification: mocks.send,
}));
vi.mock("@/lib/server-forecast", () => ({ fetchServerForecast: vi.fn().mockResolvedValue({}) }));
vi.mock("@/lib/weather-brief", () => ({
  buildWeatherBrief: () => ({ pushBody: "brief" }),
  buildTomorrowWeatherBrief: () => ({ pushBody: "brief" }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-10T20:00:00Z"));
});
afterEach(() => vi.useRealTimers());
describe.each([
  ["morning", morning],
  ["tomorrow", tomorrow],
] as const)("%s delivery isolation", (_, handler) => {
  it("continues after a legacy invalid timezone and a broken subscription", async () => {
    mocks.subscriptions.mockReturnValue([
      { ...validPushPreference, timezone: "Invalid/Zone" },
      { ...validPushPreference, subscription: null },
      validPushPreference,
    ]);
    mocks.send.mockRejectedValueOnce(new Error("Invalid key")).mockResolvedValueOnce(undefined);
    const response = await handler(new Request("https://wtr.test"));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ sent: 1, failed: 2 });
    expect(mocks.mark).toHaveBeenCalledTimes(1);
  });
  it("removes expired endpoints and still delivers to the next device", async () => {
    mocks.subscriptions.mockReturnValue([validPushPreference, validPushPreference]);
    mocks.send.mockRejectedValueOnce({ statusCode: 410 }).mockResolvedValueOnce(undefined);
    expect(await (await handler(new Request("https://wtr.test"))).json()).toMatchObject({ sent: 1, failed: 1 });
    expect(mocks.remove).toHaveBeenCalledTimes(1);
  });
});
