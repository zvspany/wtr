import { NextRequest, NextResponse } from "next/server";
import {
  isTemperatureModel,
  parseTemperaturePointResponse,
  resolveTemperatureModel,
  TEMPERATURE_MODEL_CONFIG,
} from "@/lib/weather-map-temperature";

const IMGW_FORECAST_TOKEN = "cf91c88878cda27ceria76da208a06aeb9";

function parseCoordinate(value: string | null, minimum: number, maximum: number) {
  if (!value || value.length > 24 || !/^-?\d+(?:\.\d+)?$/.test(value)) return null;
  const coordinate = Number(value);
  return value !== null && Number.isFinite(coordinate) && coordinate >= minimum && coordinate <= maximum
    ? coordinate
    : null;
}

export async function GET(request: NextRequest) {
  const requestedModel = request.nextUrl.searchParams.get("model");
  const latitude = parseCoordinate(request.nextUrl.searchParams.get("latitude"), -90, 90);
  const longitude = parseCoordinate(request.nextUrl.searchParams.get("longitude"), -180, 180);
  const timestamp = request.nextUrl.searchParams.get("timestamp");
  if (
    !isTemperatureModel(requestedModel) ||
    requestedModel === "auto" ||
    latitude === null ||
    longitude === null ||
    !timestamp ||
    !Number.isFinite(Date.parse(timestamp))
  ) {
    return NextResponse.json({ error: "Invalid temperature point request." }, { status: 400 });
  }

  const model = resolveTemperatureModel(requestedModel);
  const definition = TEMPERATURE_MODEL_CONFIG[model];
  const upstreamUrl = new URL(definition.pointApiUrl);
  upstreamUrl.search = new URLSearchParams({
    lat: latitude.toFixed(4),
    lon: longitude.toFixed(4),
    z: "0",
    m: definition.pointModel,
    lasttime: "0",
    p: "mobile",
    t: IMGW_FORECAST_TOKEN,
  }).toString();

  try {
    const response = await fetch(upstreamUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`IMGW point forecast returned ${response.status}.`);
    return NextResponse.json(
      parseTemperaturePointResponse(await response.json(), model, latitude, longitude, timestamp),
      { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unable to load the point temperature forecast.",
        details: error instanceof Error ? error.message : "Unknown point forecast error.",
      },
      { status: 502 },
    );
  }
}
