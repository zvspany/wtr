import { describe, expect, it } from "vitest";

import {
  DEFAULT_DISTANCE_UNIT,
  DEFAULT_PRECIPITATION_UNIT,
  DEFAULT_PRESSURE_UNIT,
  DEFAULT_WIND_SPEED_UNIT,
  formatDistance,
  formatPrecipitation,
  formatPressure,
  formatTemperature,
  formatWindSpeed,
  isDistanceUnit,
  isPrecipitationUnit,
  isPressureUnit,
  isTemperatureUnit,
  isWindSpeedUnit,
  normalizeMeteoObservation,
  normalizeWarning,
} from "@/lib/weather-utils";

describe("weather utilities", () => {
  it("formats wind speed in km/h by default", () => {
    expect(DEFAULT_WIND_SPEED_UNIT).toBe("kmh");
    expect(formatWindSpeed(5, "en")).toBe("18 km/h");
  });

  it("formats selected temperature and wind units", () => {
    expect(formatTemperature(10, "en", "f")).toBe("50°F");
    expect(formatWindSpeed(4, "en", "mph")).toBe("9 mph");
    expect(formatWindSpeed(4, "en", "ms")).toBe("4.0 m/s");
    expect(formatWindSpeed(4, "en", "kt")).toBe("8 kt");
    expect(formatWindSpeed(4, "en", "bft")).toBe("3 Bft");
  });

  it("formats selected precipitation, pressure and distance units", () => {
    expect(DEFAULT_PRECIPITATION_UNIT).toBe("mm");
    expect(DEFAULT_PRESSURE_UNIT).toBe("hpa");
    expect(DEFAULT_DISTANCE_UNIT).toBe("km");

    expect(formatPrecipitation(25.4, "en", "mm")).toBe("25.4 mm");
    expect(formatPrecipitation(10, "en", "cm")).toBe("1 cm");
    expect(formatPrecipitation(25.4, "en", "in")).toBe("1.00 in");

    expect(formatPressure(1013.25, "en", "hpa")).toBe("1,013.3 hPa");
    expect(formatPressure(1013.25, "en", "kpa")).toBe("101.3 kPa");
    expect(formatPressure(1013.25, "en", "inhg")).toBe("29.92 inHg");
    expect(formatPressure(1013.25, "en", "mmhg")).toBe("760 mm Hg");

    expect(formatDistance(10, "en", "km")).toBe("10 km");
    expect(formatDistance(10, "en", "mi")).toBe("6.2 mi");
  });

  it("validates supported presentation units", () => {
    expect(isTemperatureUnit("c")).toBe(true);
    expect(isTemperatureUnit("kelvin")).toBe(false);
    expect(isWindSpeedUnit("kmh")).toBe(true);
    expect(isWindSpeedUnit("kt")).toBe(true);
    expect(isWindSpeedUnit("bft")).toBe(true);
    expect(isWindSpeedUnit("knots")).toBe(false);
    expect(isPrecipitationUnit("in")).toBe(true);
    expect(isPrecipitationUnit("l")).toBe(false);
    expect(isPressureUnit("kpa")).toBe(true);
    expect(isPressureUnit("mbar")).toBe(false);
    expect(isDistanceUnit("mi")).toBe(true);
    expect(isDistanceUnit("m")).toBe(false);
  });

  it("normalizes current IMGW meteo observations and UTC timestamps", () => {
    expect(
      normalizeMeteoObservation({
        kod_stacji: "252210340",
        nazwa_stacji: "WARSZAWA-MŁK",
        lat: "52.210556",
        lon: "21.032222",
        rok_zalozenia_stacji: "2025",
        wysokosc_npm: "106",
        temperatura_gruntu: "23.8",
        temperatura_gruntu_data: "2026-08-05 09:15:00",
        temperatura_powietrza: "20.4",
        temperatura_powietrza_data: "2026-08-05 09:10:00",
        wiatr_srednia_predkosc: "2.1",
        wiatr_srednia_predkosc_data: "2026-08-05 09:20:00",
        wiatr_kierunek: "193",
        wiatr_kierunek_data: "2026-08-05 09:20:00",
        wiatr_predkosc_maksymalna: "4.8",
        wiatr_predkosc_maksymalna_data: "2026-08-05 09:20:00",
        wilgotnosc_wzgledna: "34",
        wilgotnosc_wzgledna_data: "2026-08-05 09:20:00",
        wiatr_poryw_10min: "5.5",
        wiatr_poryw_10min_data: "2026-08-05 09:25:00",
        opad_10min: "0.2",
        opad_10min_data: "2026-08-05 09:20:00",
      }),
    ).toEqual({
      id: "252210340",
      name: "WARSZAWA-MŁK",
      latitude: 52.210556,
      longitude: 21.032222,
      establishedYear: 2025,
      elevation: 106,
      measuredAt: "2026-08-05T09:25:00.000Z",
      groundTemperature: 23.8,
      groundTemperatureMeasuredAt: "2026-08-05T09:15:00.000Z",
      temperature: 20.4,
      temperatureMeasuredAt: "2026-08-05T09:10:00.000Z",
      windSpeed: 2.1,
      windDirection: 193,
      windMeasuredAt: "2026-08-05T09:20:00.000Z",
      windDirectionMeasuredAt: "2026-08-05T09:20:00.000Z",
      maximumWindSpeed: 4.8,
      maximumWindSpeedMeasuredAt: "2026-08-05T09:20:00.000Z",
      humidity: 34,
      humidityMeasuredAt: "2026-08-05T09:20:00.000Z",
      windGust10m: 5.5,
      windGust10mMeasuredAt: "2026-08-05T09:25:00.000Z",
      precipitation10m: 0.2,
      precipitation10mMeasuredAt: "2026-08-05T09:20:00.000Z",
    });
  });

  it("preserves unique IMGW catchment codes for hydrological warnings", () => {
    const result = normalizeWarning(
      {
        numer: "1",
        zdarzenie: "Susza hydrologiczna",
        obszary: [
          { wojewodztwo: "mazowieckie", kod_zlewni: ["Z_W_WA_1", "Z_W_WA_2"] },
          { wojewodztwo: "mazowieckie", kod_zlewni: ["Z_W_WA_1"] },
        ],
      },
      "hydro",
      0,
    );

    expect(result.catchmentCodes).toEqual(["Z_W_WA_1", "Z_W_WA_2"]);
  });
});
