import { describe, expect, it } from "vitest";

import {
  createCurrentObservationDataset,
  CURRENT_OBSERVATION_BOUNDS,
  getTimelineNowPosition,
  isCurrentObservationProduct,
  isLightningProduct,
  isRadarProduct,
  isSatelliteProduct,
  isWeatherMapLayer,
  LIGHTNING_BOUNDS,
  parseLightningCatalog,
  parseRadarResponse,
  parseSatelliteCatalog,
  RADAR_BOUNDS,
  SATELLITE_BOUNDS,
} from "@/lib/weather-map";
import {
  isTemperatureModel,
  parseTemperatureCatalog,
  parseTemperaturePointResponse,
  resolveTemperatureModel,
  TEMPERATURE_MODEL_CONFIG,
} from "@/lib/weather-map-temperature";
import { getAdministrativeBoundaryStyle, needsAdministrativeBoundaryOverlay } from "@/lib/weather-map-boundaries";
import type { WeatherMapFrame } from "@/types/weather-map";

describe("weather map radar data", () => {
  it("accepts only supported radar products", () => {
    expect(isRadarProduct("sri")).toBe(true);
    expect(isRadarProduct("cmax")).toBe(true);
    expect(isRadarProduct("satellite")).toBe(false);
  });

  it("recognizes supported layers and satellite products", () => {
    expect(isWeatherMapLayer("radar")).toBe(true);
    expect(isWeatherMapLayer("current")).toBe(true);
    expect(isWeatherMapLayer("temperature")).toBe(true);
    expect(isWeatherMapLayer("satellite")).toBe(true);
    expect(isWeatherMapLayer("lightning")).toBe(true);
    expect(isWeatherMapLayer("warnings")).toBe(true);
    expect(isSatelliteProduct("clouds")).toBe(true);
    expect(isSatelliteProduct("color")).toBe(true);
    expect(isSatelliteProduct("microphysics")).toBe(true);
    expect(isSatelliteProduct("water-vapor")).toBe(true);
    expect(isSatelliteProduct("mtg-wv-63")).toBe(false);
    expect(isLightningProduct("perun")).toBe(true);
    expect(isLightningProduct("lightning")).toBe(false);
    expect(isCurrentObservationProduct("temperature")).toBe(true);
    expect(isCurrentObservationProduct("wind")).toBe(true);
    expect(isCurrentObservationProduct("pressure")).toBe(false);
    expect(isTemperatureModel("auto")).toBe(true);
    expect(isTemperatureModel("icon2k5")).toBe(true);
    expect(isTemperatureModel("ecmwf")).toBe(false);
  });

  it("selects a regional temperature model before the GFS fallback", () => {
    expect(resolveTemperatureModel("auto", 52.23, 21.01)).toBe("icon2k5");
    expect(resolveTemperatureModel("auto", 48.2, 5)).toBe("alaro4k0");
    expect(resolveTemperatureModel("auto", 51.5, -0.1)).toBe("gfs0d25");
    expect(resolveTemperatureModel("gfs0d25", 52.23, 21.01)).toBe("gfs0d25");
  });

  it("positions the current time within the available map timeline", () => {
    const frames = [
      { timestamp: "2026-08-05T10:00:00.000Z" },
      { timestamp: "2026-08-05T11:00:00.000Z" },
      { timestamp: "2026-08-05T12:00:00.000Z" },
    ] as WeatherMapFrame[];

    expect(getTimelineNowPosition(frames, Date.parse("2026-08-05T10:30:00.000Z"))).toBe(25);
    expect(getTimelineNowPosition(frames, Date.parse("2026-08-05T12:30:00.000Z"))).toBeNull();
    expect(getTimelineNowPosition(frames.slice(0, 1), Date.parse("2026-08-05T10:00:00.000Z"))).toBeNull();
  });

  it("positions the current time on the slider index scale for uneven forecast intervals", () => {
    const frames = [
      { timestamp: "2026-08-05T18:00:00.000Z" },
      { timestamp: "2026-08-05T19:00:00.000Z" },
      { timestamp: "2026-08-05T20:00:00.000Z" },
      { timestamp: "2026-08-05T21:00:00.000Z" },
      { timestamp: "2026-08-06T00:00:00.000Z" },
      { timestamp: "2026-08-06T03:00:00.000Z" },
    ] as WeatherMapFrame[];

    expect(getTimelineNowPosition(frames, Date.parse("2026-08-05T20:30:00.000Z"))).toBe(50);
    expect(getTimelineNowPosition(frames, Date.parse("2026-08-05T22:30:00.000Z"))).toBe(70);
  });

  it("styles global country and first-level region boundaries without a glow layer", () => {
    expect(needsAdministrativeBoundaryOverlay("temperature")).toBe(true);
    expect(needsAdministrativeBoundaryOverlay("satellite")).toBe(true);
    expect(needsAdministrativeBoundaryOverlay("lightning")).toBe(false);
    expect(getAdministrativeBoundaryStyle(2, "satellite")).toEqual({
      color: "rgba(248, 250, 252, 0.88)",
      width: 1.45,
    });
    expect(getAdministrativeBoundaryStyle("4", "temperature")).toEqual({
      color: "rgba(17, 24, 39, 0.48)",
      width: 0.85,
    });
    expect(getAdministrativeBoundaryStyle(6, "radar")).toBeNull();
  });

  it("extracts forecast temperature tile frames for the resolved model", () => {
    const data = parseTemperatureCatalog(
      [
        '<TileMap title="icon2k5-t-2-agl-20260805T130000Z"/>',
        '<TileMap title="alaro4k0-t-2-agl-20260805T130000Z"/>',
        '<TileMap title="icon2k5-t-2-agl-20260805T120000Z"/>',
        '<TileMap title="icon2k5-t-2-agl-20260805T130000Z"/>',
      ].join(""),
      "auto",
      "icon2k5",
    );

    expect(data).toMatchObject({
      layer: "temperature",
      product: "auto",
      model: "icon2k5",
      modelName: "ICON 2.5 km",
      renderMode: "tile",
      intervalMinutes: 60,
      unit: "°C",
      bounds: TEMPERATURE_MODEL_CONFIG.icon2k5.bounds,
    });
    expect(data.frames).toHaveLength(2);
    expect(data.frames[1].tileUrlTemplate).toBe(
      "https://tilesources-{s}.imgw.pl/tileserver.php?/index.json?/icon2k5-t-2-agl-20260805T130000Z/{z}/{y}/{x}.png",
    );
  });

  it("matches point temperature to the selected model frame and converts Kelvin", () => {
    expect(
      parseTemperaturePointResponse(
        {
          Data: [
            { Date: "2026-08-05T12:00:00Z", Temperature: "293.15" },
            { Date: "2026-08-05T13:00:00Z", Temperature: "294.65" },
          ],
        },
        "icon2k5",
        52.23,
        21.01,
        "2026-08-05T13:00:00.000Z",
      ),
    ).toMatchObject({
      timestamp: "2026-08-05T13:00:00.000Z",
      temperatureC: 21.5,
      model: "icon2k5",
      modelName: "ICON 2.5 km",
    });
  });

  it("keeps only recent measurements for the selected current product", () => {
    const shared = {
      name: "Station",
      latitude: 52,
      longitude: 21,
      establishedYear: null,
      elevation: null,
      measuredAt: "2026-08-05T10:00:00.000Z",
      groundTemperature: null,
      groundTemperatureMeasuredAt: null,
      windSpeed: 3,
      windDirection: 180,
      windMeasuredAt: "2026-08-05T10:00:00.000Z",
      windDirectionMeasuredAt: "2026-08-05T10:00:00.000Z",
      maximumWindSpeed: null,
      maximumWindSpeedMeasuredAt: null,
      humidity: null,
      humidityMeasuredAt: null,
      windGust10m: null,
      windGust10mMeasuredAt: null,
      precipitation10m: null,
      precipitation10mMeasuredAt: null,
    };
    const data = createCurrentObservationDataset(
      [
        {
          ...shared,
          id: "fresh",
          temperature: 23,
          temperatureMeasuredAt: "2026-08-05T10:00:00.000Z",
        },
        {
          ...shared,
          id: "recent",
          temperature: 22,
          temperatureMeasuredAt: "2026-08-05T08:30:00.000Z",
        },
        {
          ...shared,
          id: "stale",
          temperature: 18,
          temperatureMeasuredAt: "2026-08-05T07:30:00.000Z",
        },
        {
          ...shared,
          id: "missing",
          temperature: null,
          temperatureMeasuredAt: "2026-08-05T10:00:00.000Z",
        },
      ],
      "temperature",
    );

    expect(data).toMatchObject({
      layer: "current",
      product: "temperature",
      renderMode: "markers",
      bounds: CURRENT_OBSERVATION_BOUNDS,
      latestMeasuredAt: "2026-08-05T10:00:00.000Z",
    });
    expect(data.observations.map((observation) => observation.id)).toEqual(["fresh", "recent"]);
  });

  it("normalizes, sorts and deduplicates IMGW radar frames", () => {
    const data = parseRadarResponse(
      {
        sri: {
          interval: "5",
          list: [
            {
              id: 2,
              date: 1_720_000_300,
              url: "http://res4.imgw.pl/products/radars/img/pl/sri/900/second.png",
              valid: { from: 1_720_000_300, to: 1_720_000_599 },
            },
            {
              id: 1,
              date: 1_720_000_000,
              url: "http://res4.imgw.pl/products/radars/img/pl/sri/900/first.png",
              valid: { from: 1_720_000_000, to: 1_720_000_299 },
            },
            {
              id: 3,
              date: 1_720_000_300,
              url: "http://res4.imgw.pl/products/radars/img/pl/sri/900/replacement.png",
            },
          ],
        },
      },
      "sri",
    );

    expect(data).toMatchObject({
      layer: "radar",
      product: "sri",
      renderMode: "image-overlay",
      intervalMinutes: 5,
      unit: "mm/h",
      bounds: RADAR_BOUNDS,
    });
    expect(data.frames).toHaveLength(2);
    expect(data.frames[0].imageUrl).toBe("https://res4.imgw.pl/products/radars/img/pl/sri/900/first.png");
    expect(data.frames[1].imageUrl).toContain("replacement.png");
  });

  it("rejects untrusted image hosts and empty responses", () => {
    expect(() =>
      parseRadarResponse(
        {
          cmax: {
            interval: "5",
            list: [
              {
                date: 1_720_000_000,
                url: "https://example.com/products/radars/img/pl/cmax/frame.png",
              },
            ],
          },
        },
        "cmax",
      ),
    ).toThrow("does not contain usable frames");
  });

  it("extracts, sorts and normalizes satellite tile frames", () => {
    const data = parseSatelliteCatalog(
      [
        '<TileMap title="sat-mtg-hrv-eurol-20260805T075000Z"/>',
        '<TileMap title="sat-mtg-natural-color-20260805T080000Z"/>',
        '<TileMap title="sat-mtg-hrv-eurol-20260805T074000Z"/>',
        '<TileMap title="sat-mtg-hrv-eurol-20260805T075000Z"/>',
      ].join(""),
      "clouds",
    );

    expect(data).toMatchObject({
      layer: "satellite",
      product: "clouds",
      renderMode: "tile",
      intervalMinutes: 10,
      unit: null,
      bounds: SATELLITE_BOUNDS,
    });
    expect(data.frames).toHaveLength(2);
    expect(data.frames[0]).toMatchObject({
      renderMode: "tile",
      sourceTimestamp: "2026-08-05T07:40:00.000Z",
      timestamp: "2026-08-05T07:50:00.000Z",
    });
    expect(data.frames[1].tileUrlTemplate).toBe(
      "https://tilesources-{s}.imgw.pl/tileserver.php?/index.json?/sat-mtg-hrv-eurol-20260805T075000Z/{z}/{y}/{x}.png",
    );
  });

  it("rejects a satellite catalog without the selected product", () => {
    expect(() =>
      parseSatelliteCatalog('<TileMap title="sat-mtg-natural-color-20260805T080000Z"/>', "water-vapor"),
    ).toThrow("does not contain usable frames");
  });

  it("extracts, sorts and deduplicates IMGW PERUN frames", () => {
    const data = parseLightningCatalog(
      [
        '<TileMap title="lightnings-5-minute-base-20260805T075500Z"/>',
        '<TileMap title="sat-mtg-hrv-eurol-20260805T080000Z"/>',
        '<TileMap title="lightnings-5-minute-base-20260805T075000Z"/>',
        '<TileMap title="lightnings-5-minute-base-20260805T075500Z"/>',
      ].join(""),
    );

    expect(data).toMatchObject({
      layer: "lightning",
      product: "perun",
      renderMode: "tile",
      intervalMinutes: 5,
      unit: null,
      bounds: LIGHTNING_BOUNDS,
      tileOptions: {
        maxNativeZoom: 9,
        maxZoom: 16,
        subdomains: "abcd",
      },
    });
    expect(data.frames).toHaveLength(2);
    expect(data.frames[0]).toMatchObject({
      id: "perun-20260805T075000Z",
      timestamp: "2026-08-05T07:50:00.000Z",
      sourceTimestamp: "2026-08-05T07:50:00.000Z",
    });
    expect(data.frames[1].tileUrlTemplate).toBe(
      "https://tilesources-{s}.imgw.pl/tileserver.php?/index.json?/lightnings-5-minute-base-20260805T075500Z/{z}/{y}/{x}.png",
    );
    expect(data.legendUrl).toBeNull();
  });

  it("rejects a catalog without PERUN lightning frames", () => {
    expect(() => parseLightningCatalog('<TileMap title="lightnings-invalid-20260805T075000Z"/>')).toThrow(
      "does not contain usable frames",
    );
  });
});
