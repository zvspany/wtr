import { describe, expect, it } from "vitest";

import {
  getCurrentAndFutureDailyForecast,
  getCurrentForecastDate,
  getEffectiveHourlyWeatherCode,
  getForecastConditionKey,
  getUpcomingHourlyForecast,
  isForecastNight,
} from "@/lib/forecast-utils";
import type { DailyForecast, HourlyForecast } from "@/types/forecast";

describe("forecast utilities", () => {
  it("promotes dry weather code to rain when precipitation probability is high", () => {
    expect(
      getEffectiveHourlyWeatherCode({
        weatherCode: 0,
        precipitation: 0,
        precipitationProbability: 100,
      }),
    ).toBe(61);
  });

  it("keeps clear weather code when there is no precipitation signal", () => {
    expect(
      getEffectiveHourlyWeatherCode({
        weatherCode: 0,
        precipitation: 0,
        precipitationProbability: 10,
      }),
    ).toBe(0);
  });

  it("recognizes night hours from sunrise and sunset", () => {
    const day = {
      sunrise: "2026-06-15T05:00",
      sunset: "2026-06-15T21:00",
    };

    expect(isForecastNight("2026-06-15T03:00", day)).toBe(true);
    expect(isForecastNight("2026-06-15T12:00", day)).toBe(false);
    expect(isForecastNight("2026-06-15T22:00", day)).toBe(true);
  });

  it("maps storm and rain weather codes to condition keys", () => {
    expect(getForecastConditionKey(61)).toBe("forecast.condition.rain");
    expect(getForecastConditionKey(95)).toBe("forecast.condition.thunderstorm");
  });

  it("removes yesterday from a cached forecast and starts upcoming hours today", () => {
    const options = {
      now: new Date("2026-08-06T08:15:00.000Z"),
      timeZone: "Europe/Warsaw",
    };
    const daily = ["2026-08-05", "2026-08-06", "2026-08-07"].map(
      (date) =>
        ({
          date,
          temperatureMax: null,
          temperatureMin: null,
          precipitationProbability: null,
          precipitation: null,
          weatherCode: null,
          sunrise: null,
          sunset: null,
          humidityMean: null,
          pressureMean: null,
          uvIndexMax: null,
          uvIndexMaxTime: null,
          sources: ["open-meteo"],
        }) satisfies DailyForecast,
    );
    const hourly = ["2026-08-05T10:00", "2026-08-06T09:00", "2026-08-06T10:00", "2026-08-06T11:00"].map(
      (time) =>
        ({
          time,
          temperature: null,
          feelsLike: null,
          precipitationProbability: null,
          precipitation: null,
          weatherCode: null,
          windSpeed: null,
          source: "open-meteo",
        }) satisfies HourlyForecast,
    );

    expect(getCurrentForecastDate(options)).toBe("2026-08-06");
    expect(getCurrentAndFutureDailyForecast(daily, options).map((day) => day.date)).toEqual([
      "2026-08-06",
      "2026-08-07",
    ]);
    expect(getUpcomingHourlyForecast(hourly, 24, options).map((hour) => hour.time)).toEqual([
      "2026-08-06T10:00",
      "2026-08-06T11:00",
    ]);
    expect(getUpcomingHourlyForecast(hourly.slice(0, 1), 24, options)).toEqual([]);
  });

  it("uses the forecast timezone when determining the current date", () => {
    const now = new Date("2026-08-06T00:30:00.000Z");
    expect(getCurrentForecastDate({ now, timeZone: "America/Los_Angeles" })).toBe("2026-08-05");
    expect(getCurrentForecastDate({ now, timeZone: "Europe/Warsaw" })).toBe("2026-08-06");
  });
});
