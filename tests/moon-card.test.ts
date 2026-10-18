import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoonCard } from "@/components/forecast/moon-card";
import { calculateMoonDetails } from "@/lib/server-moon";
import { I18nProvider, translate } from "@/lib/i18n";
import type { MoonDetails } from "@/types/moon";

const query = vi.hoisted(() => ({
  data: undefined as MoonDetails | undefined,
  pending: false,
  error: false,
  unit: "km" as "km" | "mi",
}));
vi.mock("@/lib/store", () => ({
  useWeatherStore: (selector: (state: { distanceUnit: "km" | "mi" }) => unknown) =>
    selector({ distanceUnit: query.unit }),
}));
vi.mock("@/hooks/use-moon", () => ({
  useMoon: () => ({ data: query.data, isPending: query.pending, isError: query.error, refetch: vi.fn() }),
}));
const moon = calculateMoonDetails("2026-10-18", "Europe/Warsaw", new Date("2026-10-18T12:00Z"));
function render() {
  return renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      null,
      React.createElement(MoonCard, { date: moon.date, timeZone: moon.timeZone }),
    ),
  );
}
beforeEach(() => {
  vi.stubGlobal("React", React);
  query.data = moon;
  query.pending = false;
  query.error = false;
  query.unit = "km";
});
afterEach(() => {
  vi.unstubAllGlobals();
});
describe("Moon card", () => {
  it("shows the calculated phase, illumination, age, distance, zodiac, phases and global eclipses", () => {
    const html = render();
    for (const value of [
      "Księżyc",
      "48,5%",
      "Oświetlenie tarczy",
      "Pierwsza kwadra",
      "Koziorożec",
      "403",
      "km",
      "Nadchodzące zaćmienia · świat",
      "obrączkowe",
      "półcieniowe",
      "Nadchodzące fazy",
      "Astronomy Engine",
      "Stan na 14:00",
      "Europe/Warsaw",
    ])
      expect(html).toContain(value);
    expect(html).toContain("Dziś:");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('role="img"');
    expect(html).toContain("nie gwiazdozbiór");
  });
  it("uses fixed local noon and date-specific copy for other days", () => {
    query.data = calculateMoonDetails("2026-10-26", "Europe/Warsaw", new Date("2026-10-18T12:00Z"));
    const html = render();
    expect(html).toContain("Faza tego dnia:");
    expect(html).toContain("Dane dla godz. 12:00");
    expect(html).not.toContain("Dziś:");
  });
  it("honors distance units and shows readable loading and retry states", () => {
    query.unit = "mi";
    expect(render()).toContain("250\u00a0tys. mi</dd>");
    expect(render()).not.toContain("403");
    query.pending = true;
    query.data = undefined;
    expect(render()).toContain('aria-busy="true"');
    expect(render()).not.toContain("48,5%");
    query.pending = false;
    query.error = true;
    expect(render()).toContain("Nie udało się");
    expect(render()).toContain("Spróbuj ponownie");
    expect(render()).not.toContain("403");
  });
  it("provides matching English copy", () => {
    expect(translate("en", "moon.title")).toBe("Moon");
    expect(translate("en", "moon.phase.waningGibbous")).toBe("Waning gibbous");
    expect(translate("en", "moon.eclipseScope")).toContain("worldwide");
    expect(translate("en", "moon.conventions")).toContain("not a constellation");
  });
});
