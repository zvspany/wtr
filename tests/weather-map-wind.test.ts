import { Buffer } from "node:buffer";
import { describe, expect, it } from "vitest";

import { parseGfsForecastHours } from "@/lib/server-wind-field";
import {
  getWindLatitudeCorrection,
  getWindFieldRequests,
  getWindParticleVelocityScale,
  decodeWindField,
  getMeteorologicalWindDirection,
  interpolateWindVector,
  mergeWindFields,
  normalizeWindRequestBounds,
  resolveWindModel,
  resolveWindViewportModel,
  selectWindGridStride,
} from "@/lib/weather-map-wind";
import type { EncodedWindField } from "@/types/weather-map";

function encode(values: number[], scale: number, noDataValue: number) {
  const bytes = Buffer.alloc(values.length * 2);
  values.forEach((value, index) => {
    bytes.writeInt16LE(Number.isFinite(value) ? Math.round(value / scale) : noDataValue, index * 2);
  });
  return bytes.toString("base64");
}

function createPayload(
  u: number[],
  v: number[],
  bounds: EncodedWindField["bounds"] = [
    [50, 20],
    [51, 21],
  ],
): EncodedWindField {
  const scale = 0.01;
  const noDataValue = -32_768;
  return {
    layer: "wind",
    model: "icon-eu",
    modelName: "ICON-EU 7 km",
    timestamp: "2026-08-06T12:00:00.000Z",
    runTimestamp: "2026-08-06T00:00:00.000Z",
    bounds,
    cols: 2,
    rows: 2,
    deltaX: 1,
    deltaY: -1,
    encoding: "int16-base64",
    scale,
    noDataValue,
    u: encode(u, scale, noDataValue),
    v: encode(v, scale, noDataValue),
    minimumSpeed: 0,
    maximumSpeed: 10,
    source: { name: "test", url: "https://example.com" },
  };
}

describe("weather map wind fields", () => {
  it("selects ICON-EU inside its domain and GFS elsewhere", () => {
    expect(resolveWindModel("auto", 52.23, 21.01)).toBe("icon-eu");
    expect(resolveWindModel("auto", 40.71, -74.01)).toBe("gfs");
    expect(resolveWindModel("gfs", 52.23, 21.01)).toBe("gfs");
  });

  it("uses GFS for broad automatic overviews and ICON-EU after zooming in", () => {
    expect(
      resolveWindViewportModel("auto", [
        [35, -12],
        [70, 40],
      ]),
    ).toBe("gfs");
    expect(
      resolveWindViewportModel("auto", [
        [48, 13],
        [56, 28],
      ]),
    ).toBe("auto");
    expect(
      resolveWindViewportModel("icon-eu", [
        [35, -12],
        [70, 40],
      ]),
    ).toBe("icon-eu");
  });

  it("pads and caps viewport requests", () => {
    const bounds = normalizeWindRequestBounds([
      [48, -20],
      [70, 80],
    ]);
    expect(bounds[1][0] - bounds[0][0]).toBeLessThanOrEqual(52);
    expect(bounds[1][1] - bounds[0][1]).toBeLessThanOrEqual(82);
  });

  it("keeps small grids intact and reduces large grids", () => {
    expect(selectWindGridStride(100, 100)).toBe(1);
    expect(selectWindGridStride(1_000, 1_000)).toBeGreaterThan(1);
  });

  it("uses stable ICON-EU chunk tiles for overlapping viewports", () => {
    const first = getWindFieldRequests("icon-eu", [
      [35, -12],
      [70, 40],
    ]);
    const shifted = getWindFieldRequests("icon-eu", [
      [35, -10],
      [70, 42],
    ]);
    expect(first.length).toBeGreaterThan(1);
    expect(first.every((request) => request.stride === first[0].stride)).toBe(true);
    expect(shifted.some((request) => first.some((candidate) => candidate.id === request.id))).toBe(true);
  });

  it("does not request ICON-EU tiles outside the model domain", () => {
    expect(
      getWindFieldRequests("icon-eu", [
        [35, -100],
        [45, -80],
      ]),
    ).toEqual([]);
  });

  it("changes the GFS request key when the viewport changes", () => {
    const first = getWindFieldRequests("gfs", [
      [40, 10],
      [55, 30],
    ]);
    const shifted = getWindFieldRequests("gfs", [
      [40, 15],
      [55, 35],
    ]);
    expect(first[0].id).not.toBe(shifted[0].id);
  });

  it("merges adjacent wind tiles onto one interpolation grid", () => {
    const left = decodeWindField(createPayload([1, 2, 3, 4], [5, 6, 7, 8]));
    const right = decodeWindField(
      createPayload(
        [2, 9, 4, 10],
        [6, 11, 8, 12],
        [
          [50, 21],
          [51, 22],
        ],
      ),
    );
    const merged = mergeWindFields([left, right]);
    expect(merged?.cols).toBe(3);
    expect(merged?.rows).toBe(2);
    expect(merged?.u).toEqual([1, 2, 9, 3, 4, 10]);
    expect(merged?.v).toEqual([5, 6, 11, 7, 8, 12]);
  });

  it("keeps particle displacement stable in screen pixels across zoom levels", () => {
    for (const zoom of [4, 8, 12]) {
      const degreesPerPixel = 360 / (256 * 2 ** zoom);
      const displacement = (10 * getWindParticleVelocityScale(zoom)) / degreesPerPixel;
      expect(displacement).toBeCloseTo(4.5, 6);
    }
    expect(getWindParticleVelocityScale(9)).toBeCloseTo(getWindParticleVelocityScale(8) / 2, 10);
  });

  it("compensates north-south movement for Web Mercator latitude stretching", () => {
    expect(getWindLatitudeCorrection(0)).toBeCloseTo(1, 6);
    expect(getWindLatitudeCorrection(60)).toBeCloseTo(0.5, 6);
    expect(getWindLatitudeCorrection(-60)).toBeCloseTo(0.5, 6);
  });

  it("decodes and interpolates both vector components", () => {
    const field = decodeWindField(createPayload([2, 4, 6, 8], [0, 2, 4, 6]));
    expect(field.u).toEqual([2, 4, 6, 8]);
    expect(interpolateWindVector(field, 20.5, 50.5)).toEqual({
      u: 5,
      v: 3,
      speed: Math.hypot(5, 3),
    });
  });

  it("does not interpolate through missing model cells", () => {
    const field = decodeWindField(createPayload([2, 4, Number.NaN, 8], [0, 2, 4, 6]));
    expect(interpolateWindVector(field, 20.5, 50.5)).toBeNull();
  });

  it("returns meteorological direction from which the wind blows", () => {
    expect(getMeteorologicalWindDirection(1, 0)).toBe(270);
    expect(getMeteorologicalWindDirection(0, -1)).toBe(0);
  });

  it("extracts unique three-hour GFS frames up to five days", () => {
    const listing = [
      "gfs.t06z.pgrb2.0p25.f000",
      "gfs.t06z.pgrb2.0p25.f003",
      "gfs.t06z.pgrb2.0p25.f003.idx",
      "gfs.t06z.pgrb2.0p25.f121",
      "gfs.t12z.pgrb2.0p25.f006",
    ].join("\n");
    expect(parseGfsForecastHours(listing, "06")).toEqual([0, 3]);
  });
});
