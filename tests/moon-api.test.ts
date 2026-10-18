import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/astronomy/moon/route";
import * as server from "@/lib/server-moon";
import { fetchMoonDetails, normalizeMoonDetails } from "@/lib/moon-api";

const date = "2026-10-18";
const timeZone = "Europe/Warsaw";
const moon = server.calculateMoonDetails(date, timeZone, new Date("2026-10-18T12:00Z"));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Moon API", () => {
  it.each([
    "",
    "date=2026-02-30&timezone=UTC",
    "date=9999-01-01&timezone=UTC",
    "date=2026-10-18&timezone=bad/zone",
    "date=2011-12-30&timezone=Pacific/Apia",
  ])("rejects invalid calendar requests: %s", async (query) => {
    const response = await GET(new Request(`http://localhost/api/astronomy/moon?${query}`));
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("calculates without any upstream fetch and returns a normalized cacheable response", async () => {
    const fetch = vi.fn(() => {
      throw new Error("Unexpected network request");
    });
    vi.stubGlobal("fetch", fetch);
    const response = await GET(new Request(`http://localhost/api/astronomy/moon?date=${date}&timezone=${timeZone}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=60");
    expect(normalizeMoonDetails(await response.json(), date, timeZone)).toMatchObject({ date, timeZone });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("returns controlled errors without logging raw exception details", async () => {
    vi.spyOn(server, "getServerMoonDetails").mockImplementationOnce(() => {
      throw new Error("sensitive details");
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(new Request(`http://localhost/api/astronomy/moon?date=${date}&timezone=${timeZone}`));
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain("sensitive");
    expect(JSON.stringify(log.mock.calls)).not.toContain("sensitive");
  });
  it("fetches through the route with cancellation and rejects failed responses", async () => {
    const fetch = vi.fn(async () => Response.json(moon));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    expect(await fetchMoonDetails(date, timeZone, controller.signal)).toEqual(moon);
    expect(fetch).toHaveBeenCalledWith("/api/astronomy/moon?date=2026-10-18&timezone=Europe%2FWarsaw", {
      signal: controller.signal,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 500 })),
    );
    await expect(fetchMoonDetails(date, timeZone)).rejects.toThrow("Unable to load");
  });
  it.each([
    { illumination: null },
    { illumination: 1.1 },
    { distanceKm: -1 },
    { ageDays: "8" },
    { phaseAngle: 360 },
    { zodiacIndex: 12 },
    { zodiacIndex: 1.5 },
    { date: "2026-10-19" },
    { timeZone: "UTC" },
    { upcomingPhases: [] },
    { upcomingPhases: [{ phase: "bogus", time: "bad" }] },
    { eclipses: [] },
    { nextNewMoon: "bad" },
    { phaseOnDate: { phase: "full", time: "2026-10-19T12:00:00.000Z" } },
    { referenceTime: "2026-10-19T12:00:00.000Z" },
  ])("rejects malformed or mismatched data: %j", (patch) => {
    expect(() => normalizeMoonDetails({ ...moon, ...patch }, date, timeZone)).toThrow();
  });
});
