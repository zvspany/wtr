import { NextResponse } from "next/server";
import { fetchServerCloudObservation } from "@/lib/server-cloud-observations";
import { parseForecastCoordinate } from "@/lib/server-forecast";
import { getWeatherCapabilities } from "@/types/weather-region";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const latitude = parseForecastCoordinate(params.get("latitude"), -90, 90);
  const longitude = parseForecastCoordinate(params.get("longitude"), -180, 180);
  const region = params.get("region") ?? "PL";
  if (latitude === null || longitude === null || (region !== "PL" && region !== "GLOBAL"))
    return NextResponse.json({ error: "Invalid location." }, { status: 400 });
  if (!getWeatherCapabilities(region).stationCloudObservations) return NextResponse.json({ observation: null });
  try {
    return NextResponse.json(
      { observation: await fetchServerCloudObservation(latitude, longitude) },
      {
        headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Cloud observations are unavailable." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
