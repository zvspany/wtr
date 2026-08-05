import { describe, expect, it } from "vitest";

import {
  buildWarningMapDataset,
  countWarningMapAreas,
  isWarningMapFilter,
  parseWarningAreaGeometry,
} from "@/lib/weather-warning-map";
import type { WeatherWarning } from "@/types/imgw";

const NOW = Date.parse("2026-08-05T12:00:00.000Z");

function warning(overrides: Partial<WeatherWarning> = {}): WeatherWarning {
  return {
    id: "meteo-1",
    kind: "meteo",
    level: 1,
    title: "Upał",
    description: null,
    comment: null,
    validFrom: "2026-08-05T10:00:00.000Z",
    validTo: "2026-08-05T18:00:00.000Z",
    publishedAt: "2026-08-05T08:00:00.000Z",
    probability: 80,
    areas: ["mazowieckie"],
    terytCodes: ["146501"],
    catchmentCodes: [],
    provinces: ["mazowieckie"],
    office: null,
    ...overrides,
  };
}

function polygon() {
  return [
    [
      [20, 52],
      [21, 52],
      [21, 53],
      [20, 53],
      [20, 52],
    ],
  ];
}

describe("warning map geometry", () => {
  it("normalizes official IMGW county and catchment feature properties", () => {
    const meteo = parseWarningAreaGeometry(
      {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "Polygon", coordinates: polygon() },
            properties: { jpt_kod_je: "1465", jpt_nazwa_: "Warszawa" },
          },
        ],
      },
      "meteo",
    );
    const hydro = parseWarningAreaGeometry(
      {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "MultiPolygon", coordinates: [polygon()] },
            properties: { KOD: "Z_W_WA_1", NAZWA: "Wisła", TYP: "zlewnia", WER_WOJ: "mazowieckie" },
          },
        ],
      },
      "hydro",
    );

    expect(meteo.features[0].properties).toMatchObject({ id: "1465", province: "mazowieckie" });
    expect(hydro.features[0].properties).toMatchObject({ id: "Z_W_WA_1", areaType: "zlewnia" });
  });

  it("rejects unsupported geometry payloads", () => {
    expect(() => parseWarningAreaGeometry({ type: "FeatureCollection", features: [] }, "meteo")).toThrow(
      "contains no supported areas",
    );
  });
});

describe("warning map joining and filters", () => {
  const geometry = parseWarningAreaGeometry(
    {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Polygon", coordinates: polygon() },
          properties: { jpt_kod_je: "1465", jpt_nazwa_: "Warszawa" },
        },
        {
          type: "Feature",
          geometry: { type: "Polygon", coordinates: polygon() },
          properties: { jpt_kod_je: "0201", jpt_nazwa_: "bolesławiecki" },
        },
      ],
    },
    "meteo",
  );

  it("uses the highest active level and keeps every matching warning in details", () => {
    const dataset = buildWarningMapDataset({
      geometry,
      warnings: [
        warning(),
        warning({ id: "storm", level: 3, title: "Burze", publishedAt: "2026-08-05T09:00:00.000Z" }),
        warning({ id: "expired", level: 2, validTo: "2026-08-05T11:00:00.000Z" }),
      ],
      product: "meteo",
      filter: "all",
      province: "mazowieckie",
      now: NOW,
    });

    expect(dataset.features[0].properties).toMatchObject({
      warningIds: ["storm", "meteo-1"],
      level: 3,
      status: "active",
    });
    expect(countWarningMapAreas(dataset)).toBe(1);
  });

  it("filters categories and limits the province view to its geometry", () => {
    const heat = buildWarningMapDataset({
      geometry,
      warnings: [warning(), warning({ id: "storm", title: "Burze" })],
      product: "meteo",
      filter: "heat",
      province: "mazowieckie",
      now: NOW,
    });
    const province = buildWarningMapDataset({
      geometry,
      warnings: [warning(), warning({ id: "silesia", terytCodes: ["0201"], provinces: ["dolnośląskie"] })],
      product: "meteo",
      filter: "province",
      province: "mazowieckie",
      now: NOW,
    });

    expect(heat.features[0].properties.warningIds).toEqual(["meteo-1"]);
    expect(province.features[1].properties.warningIds).toEqual([]);
  });

  it("marks warnings whose validity has not started as upcoming", () => {
    const dataset = buildWarningMapDataset({
      geometry,
      warnings: [warning({ validFrom: "2026-08-05T13:00:00.000Z" })],
      product: "meteo",
      filter: "all",
      province: null,
      now: NOW,
    });

    expect(dataset.features[0].properties.status).toBe("upcoming");
  });

  it("joins hydrological warnings by catchment code and supports drought filters", () => {
    const hydroGeometry = parseWarningAreaGeometry(
      {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "MultiPolygon", coordinates: [polygon()] },
            properties: { KOD: "Z_W_WA_1", NAZWA: "Wisła", TYP: "zlewnia", WER_WOJ: "mazowieckie" },
          },
        ],
      },
      "hydro",
    );
    const dataset = buildWarningMapDataset({
      geometry: hydroGeometry,
      warnings: [
        warning({
          id: "drought",
          kind: "hydro",
          level: -1,
          title: "Susza hydrologiczna",
          terytCodes: [],
          catchmentCodes: ["Z_W_WA_1"],
        }),
      ],
      product: "hydro",
      filter: "drought",
      province: "mazowieckie",
      now: NOW,
    });

    expect(dataset.features[0].properties).toMatchObject({ warningIds: ["drought"], level: -1 });
    expect(isWarningMapFilter("storms", "meteo")).toBe(true);
    expect(isWarningMapFilter("storms", "hydro")).toBe(false);
  });
});
