import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchImgwHybridCurrentWeather, fetchServerCurrentWeather } from "@/lib/server-current-weather";

describe("server current weather fetches", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("bypasses the persistent Next.js cache for IMGW Hybrid", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { Valid: true, Data: [] },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchImgwHybridCurrentWeather(52.38888, 20.75918);

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("m=hybrid"), {
      cache: "no-store",
      signal: expect.any(AbortSignal),
    });
  });

  it("bypasses the persistent Next.js cache for global current conditions", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          current: {
            time: "2026-08-04T21:00:00.000Z",
            temperature_2m: 23,
          },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchServerCurrentWeather(41.9028, 12.4964, "GLOBAL");

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("api.open-meteo.com"), {
      cache: "no-store",
      signal: expect.any(AbortSignal),
    });
  });
});
