import { NextResponse } from "next/server";
import { AI_WEATHER_OPENAPI } from "@/lib/ai-weather-openapi";

export async function GET() {
  return NextResponse.json(AI_WEATHER_OPENAPI, {
    headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
  });
}
