import { describe, expect, it } from "vitest";

import { isWarningActive, isWarningUnexpired } from "@/lib/warning-status";
import type { WeatherWarning } from "@/types/imgw";

const warning: WeatherWarning = {
  id: "warning-1",
  kind: "meteo",
  title: "Test",
  description: null,
  comment: null,
  level: 1,
  probability: null,
  validFrom: "2026-08-04T10:00:00.000Z",
  validTo: "2026-08-04T12:00:00.000Z",
  publishedAt: null,
  provinces: [],
  terytCodes: [],
  catchmentCodes: [],
  areas: [],
  office: null,
};

describe("warning status", () => {
  it("recognizes active and upcoming warnings", () => {
    expect(isWarningActive(warning, Date.parse("2026-08-04T09:00:00.000Z"))).toBe(false);
    expect(isWarningActive(warning, Date.parse("2026-08-04T11:00:00.000Z"))).toBe(true);
  });

  it("removes warnings after their validity period", () => {
    expect(isWarningUnexpired(warning, Date.parse("2026-08-04T11:00:00.000Z"))).toBe(true);
    expect(isWarningUnexpired(warning, Date.parse("2026-08-04T12:00:00.000Z"))).toBe(false);
  });
});
