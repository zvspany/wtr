import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const current = "2026-10-18T11:00:00Z";
const validBulletin = "SIPL20 SOWR 180900\nAAXX 18091\n12375 41260 50204 82602=";

function upstream({ failOne = false, failAll = false, old = false, oversized = false } = {}) {
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.endsWith("/synop")) return Response.json([{ id_stacji: "12375", stacja: "Warszawa" }]);
    if (url.endsWith("/meteo")) return Response.json([{ nazwa_stacji: "Warszawa-Okęcie", lat: "52.16", lon: "20.96" }]);
    if (failAll || (failOne && url.includes("smpl20"))) throw new Error("Upstream unavailable");
    return new Response(oversized ? "x".repeat(32_769) : validBulletin, {
      headers: { "last-modified": old ? "Fri, 18 Sep 2026 09:12:22 GMT" : "Sun, 18 Oct 2026 09:12:22 GMT" },
    });
  });
}

async function get(query = "latitude=52.16&longitude=20.96&region=PL") {
  const { GET } = await import("@/app/api/cloud-observations/route");
  return GET(new Request(`http://localhost/api/cloud-observations?${query}`));
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(current));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("station cloud observation route", () => {
  it("rejects invalid requests and avoids upstream work for global locations", async () => {
    const fetchMock = upstream();
    vi.stubGlobal("fetch", fetchMock);
    expect((await get("latitude=&longitude=20")).status).toBe(400);
    expect((await get("latitude=91&longitude=20")).status).toBe(400);
    expect((await get("latitude=52&longitude=20&region=invalid")).status).toBe(400);
    const global = await get("latitude=52&longitude=20&region=GLOBAL");
    expect(await global.json()).toEqual({ observation: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("joins WMO station IDs to the existing station catalog and shares cached work", async () => {
    const fetchMock = upstream();
    vi.stubGlobal("fetch", fetchMock);
    const responses = await Promise.all([get(), get()]);
    const body = await responses[0].json();
    expect(body.observation).toMatchObject({
      stationId: "12375",
      stationName: "Warszawa",
      distanceKm: 0,
      baseCode: 2,
      lowType: 6,
      middleType: 0,
      highType: 2,
      source: "SYNOP",
      distributor: "NOAA/NWS",
    });
    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect((await get()).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect(responses[0].headers.get("cache-control")).toContain("s-maxage=60");
  });

  it("keeps working if one collective fails and returns controlled errors if all fail", async () => {
    vi.stubGlobal("fetch", upstream({ failOne: true }));
    expect((await (await get()).json()).observation.stationId).toBe("12375");
    vi.resetModules();
    const failed = upstream({ failAll: true });
    vi.stubGlobal("fetch", failed);
    const response = await get();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Cloud observations are unavailable." });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await get()).status).toBe(502);
    expect(failed).toHaveBeenCalledTimes(6);
  });

  it("rejects stale reports, distant stations and oversized upstream bodies", async () => {
    vi.stubGlobal("fetch", upstream({ old: true }));
    expect(await (await get()).json()).toEqual({ observation: null });
    vi.resetModules();
    vi.stubGlobal("fetch", upstream());
    expect(await (await get("latitude=50&longitude=15")).json()).toEqual({ observation: null });
    vi.resetModules();
    vi.stubGlobal("fetch", upstream({ oversized: true }));
    expect((await get()).status).toBe(502);
  });

  it("rechecks age after a shared cache refresh", async () => {
    const fetchMock = upstream();
    vi.stubGlobal("fetch", fetchMock);
    expect((await (await get()).json()).observation).not.toBeNull();
    vi.setSystemTime(new Date("2026-10-18T15:01:00Z"));
    expect(await (await get()).json()).toEqual({ observation: null });
    expect(fetchMock).toHaveBeenCalledTimes(12);
  });
});
