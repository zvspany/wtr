import { describe, expect, it } from "vitest";

import { getTemperatureExtremeIds, selectCurrentObservationPoints } from "@/lib/weather-map-observations";

describe("current observation marker selection", () => {
  it("keeps the primary point and removes colliding labels", () => {
    const selected = selectCurrentObservationPoints(
      [
        { id: "nearby", x: 104, y: 102, distanceFromCenter: 5, isPrimary: false },
        { id: "primary", x: 100, y: 100, distanceFromCenter: 0, isPrimary: true },
        { id: "separate", x: 250, y: 100, distanceFromCenter: 150, isPrimary: false },
      ],
      390,
      7,
      "temperature",
    );

    expect(selected.map((point) => point.id)).toEqual(["primary", "separate"]);
  });

  it("uses wider spacing and a conservative mobile limit for wind labels", () => {
    const points = Array.from({ length: 30 }, (_, index) => ({
      id: String(index),
      x: index * 130,
      y: index % 2 === 0 ? 80 : 160,
      distanceFromCenter: index,
      isPrimary: false,
    }));
    const selected = selectCurrentObservationPoints(points, 390, 6, "wind");

    expect(selected.length).toBeLessThanOrEqual(10);
  });

  it("identifies the coldest and hottest visible temperature markers", () => {
    expect(
      getTemperatureExtremeIds([
        { id: "middle", temperature: 18 },
        { id: "coldest", temperature: 12 },
        { id: "hottest", temperature: 25 },
      ]),
    ).toEqual({ coldestId: "coldest", hottestId: "hottest" });

    expect(
      getTemperatureExtremeIds([
        { id: "first", temperature: 18 },
        { id: "second", temperature: 18 },
      ]),
    ).toEqual({ coldestId: null, hottestId: null });
  });
});
