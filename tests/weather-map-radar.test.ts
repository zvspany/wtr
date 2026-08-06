import { describe, expect, it } from "vitest";

import { decodeRadarPixel, formatRadarReading } from "@/lib/weather-map-radar";

describe("weather map radar point readings", () => {
  it("decodes exact and nearby SRI palette colours into value ranges", () => {
    expect(decodeRadarPixel("sri", [255, 30, 0, 255])).toEqual({
      status: "value",
      lowerBound: 8,
      upperBound: 12,
    });
    expect(decodeRadarPixel("sri", [250, 35, 3, 255])).toEqual({
      status: "value",
      lowerBound: 8,
      upperBound: 12,
    });
  });

  it("decodes CMAX palette colours into reflectivity ranges", () => {
    expect(decodeRadarPixel("cmax", [246, 70, 210, 255])).toEqual({
      status: "value",
      lowerBound: 59.1,
      upperBound: 62,
    });
  });

  it("distinguishes no echo from pixels outside the usable radar palette", () => {
    expect(decodeRadarPixel("sri", [0, 0, 0, 2])).toEqual({ status: "no-echo" });
    expect(decodeRadarPixel("sri", [150, 150, 150, 100])).toEqual({ status: "unavailable" });
    expect(decodeRadarPixel("cmax", [30, 30, 30, 255])).toEqual({ status: "unavailable" });
  });

  it("formats SRI ranges in the selected precipitation unit", () => {
    const reading = decodeRadarPixel("sri", [255, 30, 0, 255]);

    expect(formatRadarReading("sri", reading, "pl", "mm")).toBe("8\u201312 mm/h");
    expect(formatRadarReading("sri", reading, "pl", "cm")).toBe("0,8\u20131,2 cm/h");
    expect(formatRadarReading("sri", reading, "en", "in")).toBe("0.315\u20130.472 in/h");
  });

  it("keeps CMAX readings in dBZ", () => {
    const reading = decodeRadarPixel("cmax", [255, 105, 230, 255]);
    expect(formatRadarReading("cmax", reading, "pl", "in")).toBe("> 62 dBZ");
  });

  it("formats missing echoes as zero in the active product unit", () => {
    const noEcho = decodeRadarPixel("sri", [0, 0, 0, 2]);

    expect(formatRadarReading("sri", noEcho, "pl", "mm")).toBe("0 mm/h");
    expect(formatRadarReading("sri", noEcho, "en", "in")).toBe("0 in/h");
    expect(formatRadarReading("cmax", noEcho, "pl", "cm")).toBe("0 dBZ");
  });
});
