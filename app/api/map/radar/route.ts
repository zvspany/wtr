import { NextResponse } from "next/server";
import { isRadarProduct, parseRadarResponse } from "@/lib/weather-map";

const IMGW_RADAR_URL = "https://meteo.imgw.pl/api/radars/v1/list";

export async function GET(request: Request) {
  const product = new URL(request.url).searchParams.get("product") ?? "sri";
  if (!isRadarProduct(product)) {
    return NextResponse.json({ error: "Unsupported radar product." }, { status: 400 });
  }

  try {
    const response = await fetch(`${IMGW_RADAR_URL}/${product}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return NextResponse.json({ error: "IMGW radar service is unavailable." }, { status: 502 });
    }

    return NextResponse.json(parseRadarResponse(await response.json(), product), {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch {
    return NextResponse.json({ error: "IMGW radar service is unavailable." }, { status: 502 });
  }
}
