import { describe, expect, it } from "vitest";
import { getFavoriteLocationKey, isFavoriteLocation } from "@/lib/favorite-locations";

describe("favorite locations", () => {
  it("matches the same place despite insignificant coordinate precision", () => {
    const favorite = { latitude: 52.386205, longitude: 20.837421 };
    const samePlace = { latitude: 52.3862049, longitude: 20.8374212 };

    expect(getFavoriteLocationKey(favorite)).toBe("52.38620:20.83742");
    expect(isFavoriteLocation([favorite], samePlace)).toBe(true);
  });

  it("does not match another location", () => {
    expect(
      isFavoriteLocation([{ latitude: 52.386205, longitude: 20.837421 }], {
        latitude: 52.22977,
        longitude: 21.01178,
      }),
    ).toBe(false);
  });
});
