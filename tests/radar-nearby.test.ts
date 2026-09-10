import { describe, expect, it } from "vitest";
import {
  analyzeNearbyPrecipitation,
  isRadarFrameFresh,
  normalizeRadarNearbyRadius,
  radarPixelCoordinates,
  RADAR_NEARBY_MAX_AGE_MS,
} from "@/lib/radar-nearby";
import type { WeatherMapBounds } from "@/types/weather-map";

const bounds: WeatherMapBounds = [
  [51.5, 19.5],
  [52.5, 20.5],
];
const width = 101;
const height = 101;
const center = radarPixelCoordinates(50, 50, width, height, bounds);

function fixture() {
  const image = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  const pixel = (x: number, y: number, value = [0, 180, 255, 255]) => image.data.set(value, (y * width + x) * 4);
  const cluster = (x: number, y: number) => {
    pixel(x, y);
    pixel(x + 1, y);
    pixel(x, y + 1);
  };
  const analyze = (radius = 20, latitude = center.latitude, longitude = center.longitude) =>
    analyzeNearbyPrecipitation(image, bounds, latitude, longitude, radius);
  return { image, pixel, cluster, analyze };
}

describe("nearby radar precipitation", () => {
  it("uses Web Mercator latitude and native pixel centres", () => {
    const point = radarPixelCoordinates(0, 0, 1, 1, [
      [0, 10],
      [60, 20],
    ]);
    expect(point.longitude).toBe(15);
    expect(point.latitude).toBeCloseTo(35.2643897);
  });

  it("detects three connected threshold pixels as local precipitation", () => {
    const { cluster, analyze } = fixture();
    cluster(50, 50);
    expect(analyze()).toEqual({ status: "local", distanceKm: 0 });
  });

  it("measures the nearest cluster, respects the chosen radius and location changes", () => {
    const { cluster, analyze } = fixture();
    cluster(65, 50);
    expect(analyze(5)).toEqual({ status: "no-echo" });
    expect(analyze(20)).toMatchObject({ status: "nearby", distanceKm: expect.any(Number) });
    const result = analyze(20);
    if (result.status === "nearby") expect(result.distanceKm).toBeCloseTo(10.16, 1);
    const next = radarPixelCoordinates(65, 50, width, height, bounds);
    expect(analyze(5, next.latitude, next.longitude)).toEqual({ status: "local", distanceKm: 0 });
  });

  it("rejects isolated pixels, diagonal speckle and sub-threshold echoes", () => {
    const { pixel, analyze } = fixture();
    pixel(50, 50);
    pixel(51, 51);
    pixel(52, 52);
    pixel(60, 50, [18, 97, 255, 255]);
    pixel(61, 50, [18, 97, 255, 255]);
    pixel(60, 51, [18, 97, 255, 255]);
    expect(analyze()).toEqual({ status: "no-echo" });
  });

  it("does not let a closer isolated echo replace the distance to a real cluster", () => {
    const { pixel, cluster, analyze } = fixture();
    pixel(50, 50);
    cluster(65, 50);
    expect(analyze()).toMatchObject({ status: "nearby" });
  });

  it("distinguishes transparent no-echo from no coverage, watermark and unknown colours", () => {
    const { pixel, analyze } = fixture();
    pixel(50, 50, [0, 0, 0, 2]);
    expect(analyze()).toEqual({ status: "no-echo" });
    for (const value of [
      [150, 150, 150, 100],
      [51, 51, 51, 255],
      [0, 0, 0, 62],
    ]) {
      pixel(50, 50, value);
      expect(analyze()).toEqual({ status: "unavailable" });
    }
  });

  it("can report a detected cluster even when another part of the circle lacks data", () => {
    const { pixel, cluster, analyze } = fixture();
    pixel(55, 55, [150, 150, 150, 100]);
    cluster(50, 50);
    expect(analyze()).toMatchObject({ status: "local" });
  });

  it("does not report a negative result outside or across image bounds", () => {
    const { analyze, image } = fixture();
    expect(analyze(20, 52, 19)).toEqual({ status: "unavailable" });
    expect(analyze(20, 52, 19.51)).toEqual({ status: "unavailable" });
    expect(analyze(20, NaN, 20)).toEqual({ status: "unavailable" });
    expect(analyzeNearbyPrecipitation({ ...image, data: new Uint8ClampedArray(0) }, bounds, 52, 20, 20)).toEqual({
      status: "unavailable",
    });
  });

  it("expires at 15 minutes and rejects invalid and future timestamps", () => {
    const timestamp = "2026-09-10T12:00:00Z";
    const time = Date.parse(timestamp);
    expect(isRadarFrameFresh(timestamp, time)).toBe(true);
    expect(isRadarFrameFresh(timestamp, time + RADAR_NEARBY_MAX_AGE_MS - 1)).toBe(true);
    expect(isRadarFrameFresh(timestamp, time + RADAR_NEARBY_MAX_AGE_MS)).toBe(false);
    expect(isRadarFrameFresh(timestamp, time - 1)).toBe(false);
    expect(isRadarFrameFresh("invalid", time)).toBe(false);
  });

  it("normalizes absent and invalid persisted radii", () => {
    for (const value of [undefined, null, "10", 0, -5, 100, NaN]) expect(normalizeRadarNearbyRadius(value)).toBe(20);
    for (const value of [5, 10, 20, 30, 50]) expect(normalizeRadarNearbyRadius(value)).toBe(value);
  });
});
