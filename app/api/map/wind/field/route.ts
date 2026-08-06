import { NextRequest, NextResponse } from "next/server";
import { getWindField } from "@/lib/server-wind-field";
import { isWindModel } from "@/lib/weather-map-wind";
import type { ResolvedWindModelId, WeatherMapBounds } from "@/types/weather-map";

export const runtime = "nodejs";

function parseBounds(value: string | null): WeatherMapBounds | null {
  if (!value) return null;
  const coordinates = value.split(",").map(Number);
  if (coordinates.length !== 4 || coordinates.some((coordinate) => !Number.isFinite(coordinate))) return null;
  const [south, west, north, east] = coordinates;
  if (
    south < -85 ||
    north > 85 ||
    south >= north ||
    west < -540 ||
    east > 540 ||
    west >= east ||
    north - south > 55 ||
    east - west > 90
  ) {
    return null;
  }
  return [
    [south, west],
    [north, east],
  ];
}

export async function GET(request: NextRequest) {
  const model = request.nextUrl.searchParams.get("model");
  const runTimestamp = request.nextUrl.searchParams.get("run");
  const timestamp = request.nextUrl.searchParams.get("timestamp");
  const bounds = parseBounds(request.nextUrl.searchParams.get("bounds"));
  const strideValue = request.nextUrl.searchParams.get("stride");
  const stride = strideValue === null ? undefined : Number(strideValue);
  if (
    !isWindModel(model) ||
    model === "auto" ||
    !runTimestamp ||
    !timestamp ||
    !Number.isFinite(Date.parse(runTimestamp)) ||
    !Number.isFinite(Date.parse(timestamp)) ||
    (stride !== undefined && (!Number.isInteger(stride) || stride < 1 || stride > 16)) ||
    !bounds
  ) {
    return NextResponse.json({ error: "Invalid wind field request." }, { status: 400 });
  }

  try {
    const field = await getWindField(model as ResolvedWindModelId, runTimestamp, timestamp, bounds, stride);
    return NextResponse.json(field, {
      headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=21600" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unable to load the selected wind field.",
        details: error instanceof Error ? error.message : "Unknown wind field error.",
      },
      { status: 502 },
    );
  }
}
