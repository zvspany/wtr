import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST, DELETE } from "@/app/api/notifications/subscriptions/route";
import { upsertPushSubscription, removePushSubscription } from "@/lib/push-store";
import { validPushPreference } from "./fixtures/push-subscription";

vi.mock("@/lib/push-store", () => ({ upsertPushSubscription: vi.fn(), removePushSubscription: vi.fn() }));
vi.mock("@/lib/push-service", () => ({ isWebPushConfigured: () => true }));
const request = (body: unknown, method = "POST") =>
  new Request("https://wtr.test/api/notifications/subscriptions", { method, body: JSON.stringify(body) });
beforeEach(() => vi.clearAllMocks());
describe("subscription boundary", () => {
  it("persists a valid browser subscription", async () => {
    expect((await POST(request(validPushPreference))).status).toBe(200);
    expect(upsertPushSubscription).toHaveBeenCalledWith(
      expect.objectContaining({ timezone: "Europe/Warsaw", latitude: 52.2 }),
    );
  });
  it.each([
    { timezone: "Not/AZone" },
    { timezone: "+02:00" },
    { timezone: 3 },
    { latitude: 91 },
    { longitude: -181 },
    { latitude: "52" },
    { latitude: null },
    { enabled: "false" },
    { region: "EU" },
    { language: [] },
    { temperatureUnit: "kelvin" },
    { locationName: "x".repeat(81) },
    { countyTeryt: "12345" },
    { subscription: { ...validPushPreference.subscription, keys: { p256dh: "broken", auth: "broken" } } },
    {
      subscription: {
        ...validPushPreference.subscription,
        keys: { ...validPushPreference.subscription.keys, p256dh: Buffer.alloc(65, 4).toString("base64url") },
      },
    },
    ...[
      "https://127.0.0.1/push",
      "https://fcm.googleapis.com.attacker.test/push",
      "https://user:pass@fcm.googleapis.com/push",
      "https://fcm.googleapis.com:444/push",
      "http://fcm.googleapis.com/push",
    ].map((endpoint) => ({ subscription: { ...validPushPreference.subscription, endpoint } })),
  ])("rejects invalid data before DB access: %j", async (patch) => {
    expect((await POST(request({ ...validPushPreference, ...patch }))).status).toBe(400);
    expect(upsertPushSubscription).not.toHaveBeenCalled();
  });
  it.each([null, [], "text", 12])("rejects non-object JSON %j", async (body) => {
    expect((await POST(request(body))).status).toBe(400);
  });
  it("limits streamed bodies even without Content-Length", async () => {
    expect((await POST(request({ padding: "x".repeat(16_384) }))).status).toBe(413);
    expect(upsertPushSubscription).not.toHaveBeenCalled();
  });
  it("rejects malformed JSON", async () => {
    expect((await POST(new Request("https://wtr.test", { method: "POST", body: "{" }))).status).toBe(400);
  });
  it("validates deletion before DB access", async () => {
    expect((await DELETE(request({ endpoint: "x".repeat(5000) }, "DELETE"))).status).toBe(400);
    expect(removePushSubscription).not.toHaveBeenCalled();
    expect((await DELETE(request({ endpoint: validPushPreference.endpoint }, "DELETE"))).status).toBe(200);
  });
});
