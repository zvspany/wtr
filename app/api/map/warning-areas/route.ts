import { NextRequest, NextResponse } from "next/server";
import { isWarningMapProduct, parseWarningAreaGeometry } from "@/lib/weather-warning-map";

const WARNING_AREA_URLS = {
  meteo: "https://meteo.imgw.pl/dyn/data/out1proc.json?v=1.2",
  hydro: "https://meteo.imgw.pl/dyn/data/zlew.json?v=1.38",
} as const;

export async function GET(request: NextRequest) {
  const kind = request.nextUrl.searchParams.get("kind");
  if (!isWarningMapProduct(kind)) {
    return NextResponse.json({ error: "Unsupported warning area kind." }, { status: 400 });
  }

  try {
    const response = await fetch(WARNING_AREA_URLS[kind], {
      headers: { Accept: "application/geo+json, application/json;q=0.9" },
      next: { revalidate: 86_400 },
    });
    if (!response.ok) throw new Error(`IMGW warning geometry returned ${response.status}.`);

    return NextResponse.json(parseWarningAreaGeometry(await response.json(), kind), {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unable to load IMGW warning geometry.",
        details: error instanceof Error ? error.message : "Unknown warning geometry error.",
      },
      { status: 502 },
    );
  }
}
