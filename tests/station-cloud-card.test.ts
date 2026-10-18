import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StationCloudCard } from "@/components/forecast/station-cloud-card";
import { I18nProvider } from "@/lib/i18n";
import type { StationCloudObservation } from "@/types/cloud-observation";

const query = vi.hoisted(() => ({ observation: null as StationCloudObservation | null, pending: false, error: false }));
vi.mock("@/hooks/use-cloud-observation", () => ({
  useCloudObservation: () => ({
    data: { observation: query.observation },
    isPending: query.pending,
    isError: query.error,
    refetch: vi.fn(),
  }),
}));

const observation: StationCloudObservation = {
  stationId: "12375",
  stationName: "Warszawa",
  distanceKm: 33,
  measuredAt: "2026-10-18T09:00:00Z",
  baseCode: 2,
  cloudCoverOctas: 5,
  skyObscured: false,
  lowType: 6,
  middleType: 0,
  highType: 2,
  source: "SYNOP",
  distributor: "NOAA/NWS",
};
function render() {
  return renderToStaticMarkup(
    React.createElement(I18nProvider, null, React.createElement(StationCloudCard, { latitude: 52, longitude: 21 })),
  );
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-10-18T11:00:00Z"));
  query.observation = observation;
  query.pending = false;
  query.error = false;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("station cloud card", () => {
  it("shows the reported range, station context, source and expandable code descriptions", () => {
    const html = render();
    expect(html).toContain("100–200 m");
    expect(html).toContain("Warszawa");
    expect(html).toContain("33 km");
    expect(html).toContain("NOAA/NWS");
    expect(html).toContain("Ci spi/cas/flo");
    expect(html).toContain("Gęste płaty, wieżyczki lub kłaczki Cirrus.");
    expect(html).toContain("Cirrus spissatus / castellanus / floccus</p>");
    const lowLayer = [...html.matchAll(/<details\b[^>]*>([\s\S]*?)<\/details>/g)][2][1];
    const heading = lowLayer.indexOf("Niskie chmury warstwowe Stratus</h4>");
    const latin = lowLayer.indexOf("Stratus nebulosus / fractus</p>");
    const description = lowLayer.indexOf("Jednolita lub postrzępiona warstwa chmur Stratus.");
    expect(heading).toBeGreaterThan(0);
    expect(latin).toBeGreaterThan(heading);
    expect(description).toBeGreaterThan(latin);
    expect(lowLayer.split("</summary>")[0]).not.toContain("Stratus nebulosus");
    expect(html).not.toContain("Cumulonimbus");
    expect(html).not.toContain("Altocumulus");
    expect(html).not.toContain("Altocumulus · Altostratus · Nimbostratus");
    expect(html).not.toContain("Cumulus · Stratus · Stratocumulus · Cumulonimbus");
    expect(html.match(/<details/g)).toHaveLength(3);
    expect(html).toContain("co najmniej 30 km");
    expect(html).not.toContain("znacznie ograniczona widzialność");
  });
  it("shows unknown cloud types differently from reported absence", () => {
    query.observation = { ...observation, lowType: null };
    const html = render();
    expect(html).toContain("Rodzaj nie został podany");
    expect(html).toContain("nie stwierdzono chmur tej grupy");
    expect(html).not.toContain("Stratus nebulosus / fractus");
    expect(html).not.toContain("Altocumulus");
    expect(html).not.toContain("Altostratus");
  });
  it("updates Latin labels to match the reported types and omits absent layers", () => {
    query.observation = { ...observation, lowType: 9, middleType: 3, highType: 0 };
    const html = render();
    expect(html).toContain(">Cumulonimbus capillatus</p>");
    expect(html).toContain(">Altocumulus translucidus</p>");
    expect(html).not.toContain("Cirrus spissatus");
    expect(html).not.toContain("Stratus nebulosus");
  });
  it("hides expired observations and offers retry, loading and error states", () => {
    vi.setSystemTime(new Date("2026-10-18T15:01:00Z"));
    expect(render()).not.toContain("100–200 m");
    expect(render()).toContain("Brak obserwacji");
    query.error = true;
    expect(render()).toContain("Nie udało się");
    expect(render()).toContain("Spróbuj ponownie");
    query.pending = true;
    expect(render()).toContain('aria-busy="true"');
  });
  it("does not show a base height for clear or obscured skies", () => {
    query.observation = { ...observation, cloudCoverOctas: 0, baseCode: null };
    expect(render()).toContain("Bezchmurnie");
    query.observation = { ...observation, skyObscured: true, baseCode: null };
    expect(render()).toContain("Niebo niewidoczne");
    expect(render()).not.toContain("100–200 m");
  });
});
