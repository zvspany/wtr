import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/warnings/point/route";

const polygon = [
  [
    [20, 52],
    [21, 52],
    [21, 53],
    [20, 53],
    [20, 52],
  ],
];

function mockImgw(kind: "meteo" | "hydro") {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes(kind === "meteo" ? "out1proc" : "zlew.json")) {
        return Response.json({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: { type: "Polygon", coordinates: polygon },
              properties:
                kind === "meteo"
                  ? { jpt_kod_je: "1406", jpt_nazwa_: "grójecki" }
                  : { KOD: "Z_W_WA_1", NAZWA: "Wisła", TYP: "zlewnia", WER_WOJ: "mazowieckie" },
            },
          ],
        });
      }
      return Response.json([
        kind === "meteo"
          ? { id: "meteo-1", zdarzenie: "Burze", teryt: ["140601"], prawdopodobienstwo: "70" }
          : {
              id: "hydro-1",
              zdarzenie: "Gwałtowne wzrosty stanów wody",
              obszary: [{ wojewodztwo: "mazowieckie", kod_zlewni: ["Z_W_WA_1"] }],
            },
      ]);
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("GET /api/warnings/point", () => {
  it("validates coordinates and warning kind", async () => {
    expect((await GET(new Request("http://localhost/api/warnings/point?longitude=21&kind=meteo"))).status).toBe(400);
    expect(
      (await GET(new Request("http://localhost/api/warnings/point?latitude=52&longitude=21&kind=other"))).status,
    ).toBe(400);
  });

  it.each(["meteo", "hydro"] as const)("returns only the resolved %s area and its warnings", async (kind) => {
    mockImgw(kind);
    const response = await GET(
      new Request(`http://localhost/api/warnings/point?latitude=52.5&longitude=20.5&kind=${kind}`),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.kind).toBe(kind);
    expect(body.area.id).toBe(kind === "meteo" ? "1406" : "Z_W_WA_1");
    expect(body.area.geometry).toBeUndefined();
    expect(body.warnings).toHaveLength(1);
    expect(response.headers.get("cache-control")).toContain("s-maxage=300");
  });

  it("returns an empty result when the point is outside supported areas", async () => {
    mockImgw("meteo");
    const response = await GET(
      new Request("http://localhost/api/warnings/point?latitude=50&longitude=20.5&kind=meteo"),
    );
    expect(await response.json()).toMatchObject({ kind: "meteo", area: null, warnings: [] });
  });
});
