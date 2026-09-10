import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/imgw/[...path]/route";
import { GET as temperature } from "@/app/api/map/temperature/point/route";
import { NextRequest } from "next/server";
import { FixedWindowLimiter, allowPublicRequest } from "@/lib/rate-limit";
import { proxy } from "@/proxy";
import { logServerError } from "@/lib/server-errors";
import { getNotificationErrorMessage } from "@/lib/notification-diagnostics";
import { readLimitedJson, readLimitedBytes } from "@/lib/request-validation";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
describe("public proxy boundaries", () => {
  it.each([
    ["synop", "id", "../hydro"],
    ["synop", "id", "https://localhost"],
    ["synop", "id", "1?x=2"],
    ["synop", "id", "1", "extra"],
    ["secret"],
  ])("rejects path %j before fetch", async (...path) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await GET(new Request("https://wtr.test"), { params: Promise.resolve({ path }) })).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("uses a deadline and a fixed origin for valid station IDs", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ id_stacji: "12345" }));
    vi.stubGlobal("fetch", fetch);
    expect(
      (await GET(new Request("https://wtr.test"), { params: Promise.resolve({ path: ["synop", "id", "12345"] }) }))
        .status,
    ).toBe(200);
    expect(fetch).toHaveBeenCalledWith(
      "https://danepubliczne.imgw.pl/api/data/synop/id/12345",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });
  it("preserves IMGW no-products semantics", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ status: false, message: "No products were found" }, { status: 404 })),
    );
    const result = await GET(new Request("https://wtr.test"), { params: Promise.resolve({ path: ["warningsmeteo"] }) });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual([]);
  });
  it("rejects empty temperature coordinates", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect(
      (
        await temperature(
          new NextRequest("https://wtr.test?model=icon2k5&latitude=&longitude=20&timestamp=2026-09-10T00:00:00Z"),
        )
      ).status,
    ).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
});
describe("rate limiting", () => {
  it("resets windows and refuses new identities at capacity", () => {
    const limiter = new FixedWindowLimiter(1);
    expect(limiter.consume("one", 1, 0)).toBe(true);
    expect(limiter.consume("one", 1, 1)).toBe(false);
    expect(limiter.consume("other", 1, 2)).toBe(false);
    expect(limiter.consume("other", 1, 60_000)).toBe(true);
  });
  it("does not trust arbitrary forwarded IP headers by default", () => {
    vi.stubEnv("WTR_RATE_LIMIT_IP_HEADER", "");
    expect(
      allowPublicRequest(new Request("https://wtr.test/api/forecast", { headers: { "x-forwarded-for": "spoofed" } })),
    ).toBe(true);
    vi.stubEnv("WTR_RATE_LIMIT_IP_HEADER", "x-real-ip");
    expect(
      allowPublicRequest(new Request("https://wtr.test/api/forecast", { headers: { "x-real-ip": "spoofed" } })),
    ).toBe(false);
  });
  it("returns a controlled 429 while leaving cron authentication to its endpoint", () => {
    vi.stubEnv("WTR_RATE_LIMIT_IP_HEADER", "x-real-ip");
    const response = proxy(new NextRequest("https://wtr.test/api/forecast"));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(proxy(new NextRequest("https://wtr.test/api/notifications/daily-brief")).status).toBe(200);
  });
});
describe("safe diagnostics and request limits", () => {
  it("never emits secrets embedded in error messages or stacks", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("secret endpoint https://push.test/private?key=secret");
    logServerError("subscription-write", error);
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
    expect(getNotificationErrorMessage(error)).not.toContain("secret");
    expect(log).toHaveBeenCalledTimes(1);
  });
  it("rejects an oversized Content-Length without reading the body", async () => {
    await expect(
      readLimitedJson(
        new Request("https://wtr.test", { method: "POST", body: "{}", headers: { "Content-Length": "20000" } }),
      ),
    ).rejects.toMatchObject({ status: 413 });
  });
  it("times out a body that never closes", async () => {
    vi.useFakeTimers();
    const request = new Request("https://wtr.test", {
      method: "POST",
      body: new ReadableStream(),
      duplex: "half",
    } as RequestInit);
    const result = expect(readLimitedJson(request)).rejects.toMatchObject({ status: 408 });
    await vi.advanceTimersByTimeAsync(5000);
    await result;
  });
  it("caps upstream streamed bytes without trusting headers", async () => {
    await expect(readLimitedBytes(new Response("12345"), 4)).rejects.toThrow("byte limit");
  });
});
