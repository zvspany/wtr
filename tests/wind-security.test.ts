import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/map/wind/field/route";
import { GET as catalog } from "@/app/api/map/wind/route";
import { getWindField, getWindDataset } from "@/lib/server-wind-field";
import { getWindFieldRequests } from "@/lib/weather-map-wind";
import { validateWindFieldRequest } from "@/lib/wind-request-validation";
import { ByteLruCache } from "@/lib/byte-lru-cache";
vi.mock("@/lib/server-wind-field", () => ({
  getWindField: vi.fn().mockResolvedValue({ layer: "wind" }),
  getWindDataset: vi.fn().mockResolvedValue({ layer: "wind" }),
}));
const run = "2026-09-10T00:00:00.000Z";
const params = { model: "icon-eu", run, timestamp: run, bounds: "50,20,51,21", stride: "1" };
beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-10T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());
describe("wind query resource budgets", () => {
  it.each([
    { bounds: "30,-23.5,70,60", stride: "1" },
    { bounds: "-85,-180,85,180" },
    { stride: "0" },
    { stride: "0.01" },
    { stride: "17" },
    { stride: "NaN" },
    { bounds: "50,,51,21" },
    { bounds: "50,20,50,21" },
    { bounds: "NaN,20,51,21" },
    { timestamp: "9999-01-01T00:00:00.000Z" },
    { run: "2020-01-01T00:00:00.000Z" },
    { timestamp: "2026-09-09T00:00:00.000Z" },
    { run: "2026-02-31T00:00:00.000Z" },
  ])("rejects excessive/invalid work before accessing upstream %j", async (patch) => {
    const response = await GET(
      new NextRequest(`https://wtr.test/api/map/wind/field?${new URLSearchParams({ ...params, ...patch })}`),
    );
    expect(response.status).toBe(400);
    expect(getWindField).not.toHaveBeenCalled();
  });
  it("rejects normalized impossible calendar dates", () => {
    vi.setSystemTime(new Date("2026-03-03T00:00:00Z"));
    expect(() =>
      validateWindFieldRequest(
        "icon-eu",
        "2026-02-31T00:00:00Z",
        "2026-03-03T00:00:00Z",
        [
          [50, 20],
          [51, 21],
        ],
        1,
      ),
    ).toThrow();
  });
  it("keeps native ICON chunks accepted at their shared stride", () => {
    for (const request of getWindFieldRequests("icon-eu", [
      [48, 14],
      [55, 24],
    ])) {
      expect(() => validateWindFieldRequest("icon-eu", run, run, request.bounds, request.stride)).not.toThrow();
    }
  });
  it("accepts a wide GFS view with automatic downsampling", () => {
    expect(() =>
      validateWindFieldRequest("gfs", run, run, [
        [20, -40],
        [72, 42],
      ]),
    ).not.toThrow();
  });
  it("rejects duplicate and unknown parameters", async () => {
    expect((await GET(new NextRequest(`https://wtr.test?${new URLSearchParams(params)}&stride=2`))).status).toBe(400);
    expect(
      (await GET(new NextRequest(`https://wtr.test?${new URLSearchParams(params)}&resolution=0.00001`))).status,
    ).toBe(400);
  });
  it.each([
    "latitude=&longitude=21",
    "latitude=91&longitude=21",
    "latitude=52",
    "model=bad",
    "latitude=0x10&longitude=21",
  ])("validates catalog query %s", async (query) => {
    expect((await catalog(new NextRequest(`https://wtr.test?${query}`))).status).toBe(400);
    expect(getWindDataset).not.toHaveBeenCalled();
  });
});
describe("byte LRU", () => {
  it("evicts by bytes and does not retain an oversized singleton", () => {
    const cache = new ByteLruCache<Uint8Array>(500, (value) => value.byteLength);
    cache.set("a", new Uint8Array(200));
    cache.set("b", new Uint8Array(200));
    expect(cache.has("a")).toBe(false);
    expect(cache.has("b")).toBe(true);
    cache.set("huge", new Uint8Array(501));
    expect(cache.has("huge")).toBe(false);
  });
  it("bounds empty entries and updates accounting on replacement", () => {
    const cache = new ByteLruCache<Uint8Array | undefined>(1000, (value) => value?.byteLength ?? 0, 2);
    cache.set("a", undefined);
    cache.set("b", undefined);
    cache.get("a");
    cache.set("c", undefined);
    expect(cache.has("b")).toBe(false);
    cache.set("a", new Uint8Array(900));
    expect(cache.has("c")).toBe(false);
  });
});
