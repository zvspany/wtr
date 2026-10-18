import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SunCard } from "@/components/forecast/sun-card";
import { I18nProvider, translate } from "@/lib/i18n";
import type { DailyForecast } from "@/types/forecast";

const day: DailyForecast = {
  date: "2026-10-18",
  sunrise: "2026-10-18T07:06",
  sunset: "2026-10-18T17:35",
  temperatureMax: null,
  temperatureMin: null,
  weatherCode: null,
  precipitation: null,
  precipitationProbability: null,
  humidityMean: null,
  pressureMean: null,
  uvIndexMax: 2.75,
  uvIndexMaxTime: "2026-10-18T13:00",
  sources: ["open-meteo"],
};
function render(selected = day, latitude = 52.23, timeZone = "Europe/Warsaw") {
  return renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      null,
      React.createElement(SunCard, { day: selected, location: { latitude, longitude: 21.01, timeZone } }),
    ),
  );
}
beforeEach(() => vi.stubGlobal("React", React));
afterEach(() => vi.unstubAllGlobals());
describe("sun card", () => {
  it("renders solar events, photographic windows, annual comparisons and sourced UV", () => {
    const html = render();
    for (const text of [
      "Słońce",
      "07:06",
      "17:35",
      "Złota godzina",
      "Błękitna godzina",
      "Najkrótszy dzień",
      "Najdłuższy dzień",
      "Ostatnie światło",
      "2,8",
      "13:00",
      "Open-Meteo",
      "NOAA",
      "Europe/Warsaw",
    ])
      expect(html).toContain(text);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('scope="col"');
    expect(html).toContain('scope="row"');
    // No live status before the client clock is available; future days have no fabricated progress.
    expect(html).toContain("Wybrany dzień");
    expect(html).not.toContain("Pozostało");
    expect(html).not.toContain("Postęp dnia");
  });
  it("shows missing values instead of calculated replacements and handles invalid location metadata", () => {
    const html = render({ ...day, sunrise: null, sunset: null, uvIndexMax: null, uvIndexMaxTime: null });
    expect(html).not.toContain("07:06");
    expect(html).not.toContain("13:00");
    expect(html).toContain("—");
    expect(render(day, NaN)).toContain("Dane słoneczne są niedostępne");
    expect(render(day, 52.23, "invalid/zone")).toContain("Dane słoneczne są niedostępne");
  });
  it("names polar states and provides English copy", () => {
    expect(render({ ...day, date: "2026-06-21", sunrise: null, sunset: null }, 89)).toContain("Dzień polarny");
    expect(render({ ...day, date: "2026-12-21", sunrise: null, sunset: null }, 89)).toContain("Noc polarna");
    expect(translate("en", "sun.photoLight")).toBe("Light for photography");
    expect(translate("en", "sun.untilSunset", { duration: "1 h 30 min" })).toBe("1 h 30 min until sunset");
    expect(translate("en", "sun.calculation")).toContain("NOAA");
  });
});
