import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";
import { WeatherHero } from "@/components/weather/weather-hero";
import { I18nProvider } from "@/lib/i18n";
import type { SynopStation } from "@/types/imgw";
// The application's JSX is compiled by Next.js; Vitest's classic JSX transform
// needs React in scope for imported components that only import named hooks.
vi.stubGlobal("React", React);
afterAll(() => vi.unstubAllGlobals());
const station: SynopStation = {
  id: "global:51.5,0",
  name: "London",
  measuredAt: null,
  temperature: null,
  windSpeed: null,
  windDirection: null,
  humidity: null,
  rainfall: null,
  pressure: null,
};
describe("global hero source while data is unavailable", () => {
  it.each([true, false])("never labels global data as IMGW (loading=%s)", (currentWeatherLoading) => {
    const html = renderToStaticMarkup(
      React.createElement(
        I18nProvider,
        null,
        React.createElement(WeatherHero, { station, region: "GLOBAL", currentWeatherLoading }),
      ),
    );
    expect(html).toContain("Open-Meteo");
    expect(html).not.toContain("IMGW");
    expect(html).not.toContain("Pogodnie");
    expect(html).not.toContain("lucide-sun");
    expect(html).toContain(currentWeatherLoading ? "Ładowanie danych" : "Brak danych");
  });
});
