import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getAiForecast } from "@/app/api/ai/forecast/route";
import { GET as searchAiLocations } from "@/app/api/ai/locations/search/route";
import { GET as getAiPointWarnings } from "@/app/api/ai/warnings/point/route";
import { GET as getFullForecast } from "@/app/api/forecast/route";
import { GET as searchFullLocations } from "@/app/api/locations/search/route";
import { GET as getFullPointWarnings } from "@/app/api/warnings/point/route";

function buildForecastPayload() {
  const dates = ["2026-08-20", "2026-08-21", "2026-08-22"];
  const hours = dates.flatMap((date) =>
    Array.from({ length: 24 }, (_, hour) => `${date}T${hour.toString().padStart(2, "0")}:00`),
  );
  return {
    latitude: 51.1,
    longitude: 17.03,
    timezone: "Europe/Warsaw",
    hourly: {
      time: hours,
      temperature_2m: hours.map((_, index) => 18 + index / 10),
      apparent_temperature: hours.map((_, index) => 17 + index / 10),
      precipitation_probability: hours.map((_, index) => index % 100),
      precipitation: hours.map(() => 0.2),
      weather_code: hours.map(() => 2),
      wind_speed_10m: hours.map((_, index) => 2 + (index % 8)),
    },
    daily: {
      time: dates,
      temperature_2m_max: [27, 28, 29],
      temperature_2m_min: [17, 18, 19],
      precipitation_probability_max: [30, 40, 50],
      precipitation_sum: [1, 2, 3],
      weather_code: [2, 61, 95],
      sunrise: dates.map((date) => `${date}T05:30`),
      sunset: dates.map((date) => `${date}T20:00`),
    },
  };
}

function mockWarningSources() {
  const polygon = [
    [
      [16, 50],
      [18, 50],
      [18, 52],
      [16, 52],
      [16, 50],
    ],
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("out1proc")) {
        return Response.json({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: { type: "Polygon", coordinates: polygon },
              properties: { jpt_kod_je: "0264", jpt_nazwa_: "Wrocław" },
            },
          ],
        });
      }
      if (url.includes("zlew.json")) {
        return Response.json({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: { type: "Polygon", coordinates: polygon },
              properties: { KOD: "ODRA_1", NAZWA: "Odra", TYP: "zlewnia", WER_WOJ: "dolnośląskie" },
            },
          ],
        });
      }
      if (url.includes("warningsmeteo")) {
        return Response.json([
          {
            id: "meteo-1",
            zdarzenie: "Burze",
            stopien: "2",
            prawdopodobienstwo: "85",
            tresc: "Prognozowane są burze z silnym opadem deszczu.",
            teryt: ["026401"],
          },
        ]);
      }
      return Response.json([
        {
          id: "hydro-1",
          zdarzenie: "Gwałtowne wzrosty stanów wody",
          tresc: "Możliwe gwałtowne wzrosty stanów wody.",
          obszary: [{ wojewodztwo: "dolnośląskie", kod_zlewni: ["ODRA_1"] }],
        },
      ]);
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("compact AI weather routes", () => {
  it("limits location search to three compact results without changing the full endpoint", async () => {
    const results = Array.from({ length: 5 }, (_, index) => ({
      id: index + 1,
      name: `Place ${index + 1}`,
      latitude: 51 + index / 10,
      longitude: 17 + index / 10,
      admin1: "Lower Silesia",
      admin2: "District",
      country: "Poland",
      country_code: "PL",
      timezone: "Europe/Warsaw",
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ results })),
    );

    const aiResponse = await searchAiLocations(
      new Request("http://localhost/api/ai/locations/search?query=Place&language=en"),
    );
    const fullResponse = await searchFullLocations(
      new Request("http://localhost/api/locations/search?query=Place&language=en"),
    );
    const aiBody = await aiResponse.json();
    const fullBody = await fullResponse.json();

    expect(aiBody).toHaveLength(3);
    expect(aiBody[0]).not.toHaveProperty("id");
    expect(aiBody[0]).not.toHaveProperty("province");
    expect(aiBody[0]).not.toHaveProperty("admin2");
    expect(fullBody).toHaveLength(5);
    expect(fullBody[0]).toHaveProperty("province", "Lower Silesia");
  });

  it("returns one compact daily forecast by default and keeps the full endpoint unchanged", async () => {
    const payload = buildForecastPayload();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(payload)),
    );

    const aiResponse = await getAiForecast(
      new Request("http://localhost/api/ai/forecast?latitude=51.1&longitude=17.03&region=GLOBAL&startDate=2026-08-20"),
    );
    const fullResponse = await getFullForecast(
      new Request("http://localhost/api/forecast?latitude=51.1&longitude=17.03&region=GLOBAL"),
    );
    const aiBody = await aiResponse.json();
    const fullBody = await fullResponse.json();

    expect(aiBody.detail).toBe("daily");
    expect(aiBody.days).toHaveLength(1);
    expect(aiBody).not.toHaveProperty("hours");
    expect(aiBody).not.toHaveProperty("hourly");
    expect(fullBody.hourly).toHaveLength(72);
    expect(JSON.stringify(aiBody).length).toBeLessThan(JSON.stringify(fullBody).length / 4);
  });

  it("limits hourly forecasts to the requested range and at most 48 hours", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(buildForecastPayload())),
    );

    const response = await getAiForecast(
      new Request(
        "http://localhost/api/ai/forecast?latitude=51.1&longitude=17.03&region=GLOBAL&startDate=2026-08-21&days=7&detail=hourly",
      ),
    );
    const body = await response.json();

    expect(body.detail).toBe("hourly");
    expect(body.hours).toHaveLength(48);
    expect(body.hours[0].time).toBe("2026-08-21T00:00");
    expect(body.hours.at(-1).time).toBe("2026-08-22T23:00");
  });

  it("returns compact meteo and hydro warnings for kind=all", async () => {
    mockWarningSources();

    const response = await getAiPointWarnings(
      new Request("http://localhost/api/ai/warnings/point?latitude=51.1&longitude=17.03&kind=all"),
    );
    const body = await response.json();
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(body.meteo.warnings).toHaveLength(1);
    expect(body.hydro.warnings).toHaveLength(1);
    expect(body.meteo.warnings[0].description).toContain("burze");
    expect(serialized).not.toMatch(/terytCodes|catchmentCodes|areas|provinces/);
  });

  it("keeps matching metadata in the existing point warnings endpoint", async () => {
    mockWarningSources();
    const response = await getFullPointWarnings(
      new Request("http://localhost/api/warnings/point?latitude=51.1&longitude=17.03&kind=meteo"),
    );
    const body = await response.json();

    expect(body.warnings[0].terytCodes).toEqual(["026401"]);
    expect(body.area.id).toBe("0264");
  });
});
