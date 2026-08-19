import { NextResponse } from "next/server";
import { compactAiCurrentWeather, parseAiCoordinate, parseAiRegion } from "@/lib/ai-weather-api";
import { fetchServerCurrentWeather } from "@/lib/server-current-weather";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latitude = parseAiCoordinate(searchParams.get("latitude"), -90, 90);
  const longitude = parseAiCoordinate(searchParams.get("longitude"), -180, 180);
  const region = parseAiRegion(searchParams.get("region"));
  if (latitude === null || longitude === null || region === null) {
    return NextResponse.json({ error: "Invalid coordinates or region." }, { status: 400 });
  }

  try {
    return NextResponse.json(compactAiCurrentWeather(await fetchServerCurrentWeather(latitude, longitude, region)), {
      headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300" },
    });
  } catch {
    return NextResponse.json({ error: "Current weather service is unavailable." }, { status: 502 });
  }
}
