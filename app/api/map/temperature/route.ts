import { NextRequest, NextResponse } from "next/server";
import { isTemperatureModel, parseTemperatureCatalog, resolveTemperatureModel } from "@/lib/weather-map-temperature";

const IMGW_TILE_CATALOG_URL = "https://tilesources-a.imgw.pl/vector/tms.xml";

function parseOptionalCoordinate(value: string | null, minimum: number, maximum: number) {
  if (value === null) return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= minimum && coordinate <= maximum ? coordinate : undefined;
}

export async function GET(request: NextRequest) {
  const requestedModel = request.nextUrl.searchParams.get("model") ?? "auto";
  if (!isTemperatureModel(requestedModel)) {
    return NextResponse.json({ error: "Unsupported temperature model." }, { status: 400 });
  }

  const latitude = parseOptionalCoordinate(request.nextUrl.searchParams.get("latitude"), -90, 90);
  const longitude = parseOptionalCoordinate(request.nextUrl.searchParams.get("longitude"), -180, 180);
  if (latitude === undefined || longitude === undefined || (latitude === null) !== (longitude === null)) {
    return NextResponse.json({ error: "Invalid coordinates." }, { status: 400 });
  }

  const model = resolveTemperatureModel(requestedModel, latitude, longitude);
  try {
    const response = await fetch(IMGW_TILE_CATALOG_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      headers: { Accept: "application/xml, text/xml;q=0.9" },
    });
    if (!response.ok) throw new Error(`IMGW tile catalog returned ${response.status}.`);

    return NextResponse.json(parseTemperatureCatalog(await response.text(), requestedModel, model), {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unable to load IMGW temperature map.",
        details: error instanceof Error ? error.message : "Unknown temperature map error.",
      },
      { status: 502 },
    );
  }
}
