import { NextResponse } from "next/server";
import {
  compactAiForecast,
  parseAiCoordinate,
  parseAiForecastDays,
  parseAiForecastDetail,
  parseAiForecastStartDate,
  parseAiRegion,
} from "@/lib/ai-weather-api";
import { fetchServerForecast } from "@/lib/server-forecast";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latitude = parseAiCoordinate(searchParams.get("latitude"), -90, 90);
  const longitude = parseAiCoordinate(searchParams.get("longitude"), -180, 180);
  const region = parseAiRegion(searchParams.get("region"));
  const startDate = parseAiForecastStartDate(searchParams.get("startDate"));
  const days = parseAiForecastDays(searchParams.get("days"));
  const detail = parseAiForecastDetail(searchParams.get("detail"));

  if (
    latitude === null ||
    longitude === null ||
    region === null ||
    startDate === null ||
    days === null ||
    detail === null
  ) {
    return NextResponse.json({ error: "Invalid forecast parameters." }, { status: 400 });
  }

  try {
    const forecast = await fetchServerForecast(latitude, longitude, region);
    return NextResponse.json(compactAiForecast(forecast, { startDate, days, detail }), {
      headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800" },
    });
  } catch {
    return NextResponse.json({ error: "Forecast service is unavailable." }, { status: 502 });
  }
}
