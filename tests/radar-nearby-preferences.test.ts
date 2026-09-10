import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createJSONStorage } from "zustand/middleware";
import { useWeatherStore } from "@/lib/store";

const { values, storage } = vi.hoisted(() => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  vi.stubGlobal("window", { localStorage: storage });
  return { values, storage };
});

afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
  values.clear();
  useWeatherStore.persist.setOptions({ storage: createJSONStorage(() => storage) });
  useWeatherStore.setState(useWeatherStore.getInitialState(), true);
});

describe("nearby precipitation preferences", () => {
  it("persists a changed radius and restores it after hydration", async () => {
    useWeatherStore.getState().setRadarNearbyRadiusKm(50);
    expect(JSON.parse(values.get("wtr:preferences")!).state.radarNearbyRadiusKm).toBe(50);
    await useWeatherStore.persist.rehydrate();
    expect(useWeatherStore.getState().radarNearbyRadiusKm).toBe(50);
  });

  it.each([undefined, -5, "30", 100])(
    "defaults an old or invalid saved radius (%s) without losing preferences",
    async (radius) => {
      values.set(
        "wtr:preferences",
        JSON.stringify({ state: { favorites: ["123"], distanceUnit: "mi", radarNearbyRadiusKm: radius }, version: 0 }),
      );
      await useWeatherStore.persist.rehydrate();
      expect(useWeatherStore.getState().radarNearbyRadiusKm).toBe(20);
      expect(useWeatherStore.getState().favorites).toEqual(["123"]);
      expect(useWeatherStore.getState().distanceUnit).toBe("mi");
    },
  );
});
