import { describe, expect, it } from "vitest";

import { getTemperatureExtremeIds, selectCurrentObservationPoints } from "@/lib/weather-map-observations";

describe("current observation marker selection", () => {
  it("keeps the primary point and removes colliding labels", () => {
    const selected = selectCurrentObservationPoints(
      [
        { id: "nearby", x: 104, y: 102, distanceFromCenter: 5, isPrimary: false, isPinned: false },
        { id: "primary", x: 100, y: 100, distanceFromCenter: 0, isPrimary: true, isPinned: false },
        { id: "separate", x: 250, y: 100, distanceFromCenter: 150, isPrimary: false, isPinned: false },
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
      isPinned: false,
    }));
    const selected = selectCurrentObservationPoints(points, 390, 6, "wind");

    expect(selected.length).toBeLessThanOrEqual(10);
  });

  it("identifies the coldest and hottest temperatures in the full dataset", () => {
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

  it("keeps pinned extremes even when their labels collide", () => {
    const selected = selectCurrentObservationPoints(
      [
        { id: "coldest", x: 100, y: 100, distanceFromCenter: 10, isPrimary: false, isPinned: true },
        { id: "hottest", x: 102, y: 102, distanceFromCenter: 12, isPrimary: false, isPinned: true },
        { id: "regular", x: 104, y: 104, distanceFromCenter: 2, isPrimary: true, isPinned: false },
      ],
      390,
      7,
      "temperature",
    );

    expect(selected.map((point) => point.id)).toEqual(["coldest", "hottest"]);
  });
});
