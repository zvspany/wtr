import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getForecast } from "@/app/api/forecast/route";
import { fetchForecast } from "@/lib/forecast-api";
import { mergeForecastSources } from "@/lib/forecast-merge";
import type { RawWeatherForecast } from "@/types/forecast";

function payload(): RawWeatherForecast {
  return {
    latitude: 52.23,
    longitude: 21.01,
    timezone: "Europe/Warsaw",
    utc_offset_seconds: 7200,
    hourly: {
      time: ["2026-10-24T12:00", "2026-10-25T12:00", "2026-10-25T13:00", "2026-10-25T14:00"],
      uv_index: [2, 1, 3, 3],
    },
    daily: {
      time: ["2026-10-24", "2026-10-25"],
      sunrise: ["2026-10-24T07:16", "2026-10-25T07:18"],
      sunset: ["2026-10-24T17:22", "2026-10-25T17:20"],
    },
  };
}
afterEach(() => vi.unstubAllGlobals());

describe("solar forecast data", () => {
  it("normalizes solar events and the first hourly UV peak across the DST boundary", () => {
    const forecast = mergeForecastSources(payload(), {
      data: { Data: [{ Date: "2026-10-24T10:00Z", Temperature: 12 }] },
    });
    expect(forecast.daily[0]).toMatchObject({
      sunrise: "2026-10-24T07:16",
      sunset: "2026-10-24T17:22",
      uvIndexMax: 2,
      uvIndexMaxTime: "2026-10-24T12:00",
    });
    expect(forecast.daily[1]).toMatchObject({
      sunrise: "2026-10-25T06:18",
      sunset: "2026-10-25T16:20",
      uvIndexMax: 3,
      uvIndexMaxTime: "2026-10-25T12:00",
    });
    expect(forecast.sources).toContain("imgw-alaro");
  });
  it.each([null, undefined, "3", -1, NaN, Infinity])("preserves unavailable or invalid UV as null: %s", (value) => {
    const raw = payload();
    raw.hourly!.uv_index = [value];
    expect(mergeForecastSources(raw).daily[0]).toMatchObject({ uvIndexMax: null, uvIndexMaxTime: null });
  });
  it("keeps zero UV without inventing a peak hour", () => {
    const raw = payload();
    raw.hourly!.uv_index = [0, 0, 0, 0];
    expect(mergeForecastSources(raw).daily.every((day) => day.uvIndexMax === 0 && day.uvIndexMaxTime === null)).toBe(
      true,
    );
  });
  it.each(["PL", "GLOBAL"] as const)("fetches UV through the existing forecast route for %s", async (region) => {
    const upstream = vi.fn<typeof fetch>(async () => Response.json(payload()));
    vi.stubGlobal("fetch", upstream);
    const response = await getForecast(
      new Request(`http://localhost/api/forecast?latitude=52.23&longitude=21.01&region=${region}`),
    );
    expect(response.status).toBe(200);
    expect(new URL(String(upstream.mock.calls[0][0])).searchParams.get("hourly")?.split(",")).toContain("uv_index");
    expect((await response.json()).daily[1].uvIndexMax).toBe(3);
    expect(upstream).toHaveBeenCalledTimes(region === "PL" ? 2 : 1);
  });
  it("normalizes the client response and safely handles old caches", async () => {
    const forecast = mergeForecastSources(payload());
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(forecast)),
    );
    expect((await fetchForecast(52.23, 21.01, "PL")).data.daily[1].uvIndexMaxTime).toBe("2026-10-25T12:00");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          ...forecast,
          daily: [
            { date: "2026-10-25" },
            { date: "2026-10-26", uvIndexMax: -1, uvIndexMaxTime: "2026-10-26T12:00" },
            { date: "2026-10-27", uvIndexMax: 2, uvIndexMaxTime: "2026-10-26T12:00" },
          ],
        }),
      ),
    );
    expect(
      (await fetchForecast(52.23, 21.01, "PL")).data.daily.map(({ uvIndexMax, uvIndexMaxTime }) => ({
        uvIndexMax,
        uvIndexMaxTime,
      })),
    ).toEqual([
      { uvIndexMax: null, uvIndexMaxTime: null },
      { uvIndexMax: null, uvIndexMaxTime: null },
      { uvIndexMax: 2, uvIndexMaxTime: null },
    ]);
  });
});
