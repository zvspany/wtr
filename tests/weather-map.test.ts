import { describe, expect, it } from "vitest";

import { isRadarProduct, parseRadarResponse, RADAR_BOUNDS } from "@/lib/weather-map";

describe("weather map radar data", () => {
  it("accepts only supported radar products", () => {
    expect(isRadarProduct("sri")).toBe(true);
    expect(isRadarProduct("cmax")).toBe(true);
    expect(isRadarProduct("satellite")).toBe(false);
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
});
