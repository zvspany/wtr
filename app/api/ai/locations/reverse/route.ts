import { NextResponse } from "next/server";
import { compactAiReverseLocation } from "@/lib/ai-weather-api";
import { parseLocationCoordinate, parseLocationLanguage, reverseServerLocation } from "@/lib/server-locations";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latitude = parseLocationCoordinate(searchParams.get("latitude"), -90, 90);
  const longitude = parseLocationCoordinate(searchParams.get("longitude"), -180, 180);
  const language = parseLocationLanguage(searchParams.get("language"));
  if (latitude === null || longitude === null) {
    return NextResponse.json({ error: "Invalid coordinates." }, { status: 400 });
  }

  try {
    const location = await reverseServerLocation(latitude, longitude, language);
    if (!location) return NextResponse.json({ error: "Place name is unavailable." }, { status: 404 });
    return NextResponse.json(compactAiReverseLocation(location), {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch {
    return NextResponse.json({ error: "Reverse geocoding is unavailable." }, { status: 502 });
  }
}
