import { NextResponse } from "next/server";
import { parseLightningCatalog } from "@/lib/weather-map";

const IMGW_LIGHTNING_CATALOG_URL = "https://tilesources-a.imgw.pl/vector/tms.xml";

export async function GET() {
  try {
    const response = await fetch(IMGW_LIGHTNING_CATALOG_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      headers: { Accept: "application/xml, text/xml;q=0.9" },
    });
    if (!response.ok) throw new Error(`IMGW lightning catalog returned ${response.status}.`);

    return NextResponse.json(parseLightningCatalog(await response.text()), {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unable to load IMGW lightning data.",
        details: error instanceof Error ? error.message : "Unknown lightning data error.",
      },
      { status: 502 },
    );
  }
}
