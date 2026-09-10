import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/notifications/test/route";
import { validPushPreference } from "./fixtures/push-subscription";
const mocks = vi.hoisted(() => ({ get: vi.fn(), send: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/push-store", () => ({ getPushSubscription: mocks.get, removePushSubscription: vi.fn() }));
vi.mock("@/lib/push-service", () => ({ isWebPushConfigured: () => true, sendTestNotification: mocks.send }));
beforeEach(() => vi.clearAllMocks());
describe("test notification eligibility", () => {
  it("allows a global device with briefs enabled and official warnings disabled", async () => {
    mocks.get.mockReturnValue(validPushPreference);
    const response = await POST(
      new Request("https://wtr.test", {
        method: "POST",
        body: JSON.stringify({ endpoint: validPushPreference.endpoint }),
      }),
    );
    expect(response.status).toBe(200);
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });
  it("rejects oversized bodies before reading SQLite", async () => {
    const response = await POST(
      new Request("https://wtr.test", { method: "POST", body: JSON.stringify({ endpoint: "x".repeat(20_000) }) }),
    );
    expect(response.status).toBe(413);
    expect(mocks.get).not.toHaveBeenCalled();
  });
});
