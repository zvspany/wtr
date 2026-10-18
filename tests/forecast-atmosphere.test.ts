import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getForecast } from "@/app/api/forecast/route";
import { fetchForecast } from "@/lib/forecast-api";
import { mergeForecastSources } from "@/lib/forecast-merge";
import type { RawForecastSeries, RawWeatherForecast } from "@/types/forecast";

function payload(daily: Partial<RawForecastSeries> = {}): RawWeatherForecast {
  return {
    latitude: 52.23,
    longitude: 21.01,
    timezone: "Europe/Warsaw",
    hourly: { time: ["2026-10-18T12:00"], temperature_2m: [12] },
    daily: {
      time: ["2026-10-18", "2026-10-19", "2026-10-20"],
      relative_humidity_2m_mean: [80, 70, 60],
      pressure_msl_mean: [1020.5, 1015.2, 1010.8],
      ...daily,
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("daily forecast pressure and humidity", () => {
  it("preserves each day's Open-Meteo means when ALARO supplies hourly weather", () => {
    const forecast = mergeForecastSources(payload(), {
      data: { Data: [{ Date: "2026-10-18T10:00:00Z", Temperature: 15 }] },
    });

    expect(forecast.hourly[0].source).toBe("imgw-alaro");
    expect(forecast.hourly[0].temperature).toBe(15);
    expect(
      forecast.daily.map(({ date, humidityMean, pressureMean }) => ({ date, humidityMean, pressureMean })),
    ).toEqual([
      { date: "2026-10-18", humidityMean: 80, pressureMean: 1020.5 },
      { date: "2026-10-19", humidityMean: 70, pressureMean: 1015.2 },
      { date: "2026-10-20", humidityMean: 60, pressureMean: 1010.8 },
    ]);
  });

  it("rejects missing, nonnumeric and invalid source values without inventing a mean", () => {
    const forecast = mergeForecastSources(
      payload({
        time: Array.from({ length: 7 }, (_, i) => `2026-10-${18 + i}`),
        relative_humidity_2m_mean: [null, "80", -1, 101, NaN, 0, 100],
        pressure_msl_mean: [null, "1020", 0, -1, Infinity, 1010.5],
      }),
    );

    expect(forecast.daily.map((day) => day.humidityMean)).toEqual([null, null, null, null, null, 0, 100]);
    expect(forecast.daily.map((day) => day.pressureMean)).toEqual([null, null, null, null, null, 1010.5, null]);
    const missing = mergeForecastSources(
      payload({ relative_humidity_2m_mean: undefined, pressure_msl_mean: undefined }),
    );
    expect(missing.daily.every((day) => day.humidityMean === null && day.pressureMean === null)).toBe(true);
  });

  it.each(["PL", "GLOBAL"] as const)(
    "requests daily means and exposes them in the %s full forecast",
    async (region) => {
      const upstreamFetch = vi.fn<typeof fetch>(async () => Response.json(payload()));
      vi.stubGlobal("fetch", upstreamFetch);

      const response = await getForecast(
        new Request(`http://localhost/api/forecast?latitude=52.23&longitude=21.01&region=${region}`),
      );
      const body = await response.json();
      const dailyVariables = new URL(String(upstreamFetch.mock.calls[0][0])).searchParams.get("daily")?.split(",");

      expect(response.status).toBe(200);
      expect(dailyVariables).toContain("relative_humidity_2m_mean");
      expect(dailyVariables).toContain("pressure_msl_mean");
      expect(body.daily[0]).toMatchObject({ humidityMean: 80, pressureMean: 1020.5 });
      expect(upstreamFetch).toHaveBeenCalledTimes(region === "PL" ? 2 : 1);
    },
  );

  it("keeps daily means through client normalization and handles older cached responses", async () => {
    const forecast = mergeForecastSources(payload());
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(forecast)),
    );
    const result = await fetchForecast(52.23, 21.01, "PL");
    expect(result.data.daily[1]).toMatchObject({ humidityMean: 70, pressureMean: 1015.2 });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          ...forecast,
          daily: [
            { date: "2026-10-18" },
            { date: "2026-10-19", humidityMean: 101, pressureMean: -1 },
            { date: "2026-10-20", humidityMean: 0, pressureMean: 1010.5 },
          ],
        }),
      ),
    );
    const cached = await fetchForecast(52.23, 21.01, "PL");
    expect(cached.data.daily.map(({ humidityMean, pressureMean }) => ({ humidityMean, pressureMean }))).toEqual([
      { humidityMean: null, pressureMean: null },
      { humidityMean: null, pressureMean: null },
      { humidityMean: 0, pressureMean: 1010.5 },
    ]);
  });
});
