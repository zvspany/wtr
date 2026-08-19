import { describe, expect, it } from "vitest";
import { findWarningAreaForPoint, geometryContainsPoint, warningMatchesArea } from "@/lib/warning-area-resolution";
import type { WeatherWarning } from "@/types/imgw";
import type { WarningAreaGeometryDataset, WarningAreaGeometryFeature } from "@/types/weather-map";

function feature(
  id: string,
  coordinates: number[][][] | number[][][][],
  type: "Polygon" | "MultiPolygon" = "Polygon",
): WarningAreaGeometryFeature {
  return {
    type: "Feature",
    geometry: { type, coordinates },
    properties: { id, name: id, province: "mazowieckie", areaType: "powiat" },
  };
}

function warning(overrides: Partial<WeatherWarning>): WeatherWarning {
  return {
    id: "warning",
    kind: "meteo",
    level: 1,
    title: "Burze",
    description: null,
    comment: null,
    validFrom: null,
    validTo: null,
    publishedAt: null,
    probability: 70,
    areas: [],
    terytCodes: [],
    catchmentCodes: [],
    provinces: [],
    office: null,
    ...overrides,
  };
}

const outerRing = [
  [20, 52],
  [22, 52],
  [22, 54],
  [20, 54],
  [20, 52],
];

describe("warning area point resolution", () => {
  it("finds a county for a point and excludes polygon holes", () => {
    const county = feature("1406", [
      outerRing,
      [
        [20.5, 52.5],
        [21, 52.5],
        [21, 53],
        [20.5, 53],
        [20.5, 52.5],
      ],
    ]);
    const geometry: WarningAreaGeometryDataset = {
      kind: "meteo",
      bounds: [
        [48, 14],
        [55, 25],
      ],
      features: [county],
      source: { name: "test", url: "https://example.com" },
    };

    expect(findWarningAreaForPoint(geometry, 53.5, 21)?.properties.id).toBe("1406");
    expect(findWarningAreaForPoint(geometry, 52.75, 20.75)).toBeNull();
    expect(findWarningAreaForPoint(geometry, 50, 20)).toBeNull();
  });

  it("supports multipolygons and points on their boundary", () => {
    const catchment = feature("Z_W_WA_1", [[outerRing]], "MultiPolygon");
    expect(geometryContainsPoint(catchment.geometry, 53, 20)).toBe(true);
    expect(geometryContainsPoint(catchment.geometry, 52, 21)).toBe(true);
  });

  it("matches meteo warnings by county TERYT and hydro warnings by catchment code", () => {
    const county = feature("1406", [outerRing]);
    const catchment = feature("Z_W_WA_1", [outerRing]);
    expect(warningMatchesArea(warning({ terytCodes: ["140601"] }), county)).toBe(true);
    expect(
      warningMatchesArea(warning({ kind: "hydro", terytCodes: [], catchmentCodes: ["Z_W_WA_1"] }), catchment),
    ).toBe(true);
  });
});
