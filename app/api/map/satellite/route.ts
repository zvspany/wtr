import { NextRequest, NextResponse } from "next/server";
import { isSatelliteProduct, parseSatelliteCatalog } from "@/lib/weather-map";

const IMGW_SATELLITE_CATALOG_URL = "https://tilesources-a.imgw.pl/vector/tms.xml";

export async function GET(request: NextRequest) {
  const product = request.nextUrl.searchParams.get("product");
  if (!isSatelliteProduct(product)) {
    return NextResponse.json({ error: "Unsupported satellite product." }, { status: 400 });
  }

  try {
    const response = await fetch(IMGW_SATELLITE_CATALOG_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      headers: { Accept: "application/xml, text/xml;q=0.9" },
    });
    if (!response.ok) throw new Error(`IMGW satellite catalog returned ${response.status}.`);

    const dataset = parseSatelliteCatalog(await response.text(), product);
    return NextResponse.json(dataset, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unable to load IMGW satellite data.",
        details: error instanceof Error ? error.message : "Unknown satellite data error.",
      },
      { status: 502 },
    );
  }
}
