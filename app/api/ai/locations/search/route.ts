import { NextResponse } from "next/server";
import { compactAiLocationResults } from "@/lib/ai-weather-api";
import { parseLocationLanguage, searchServerLocations } from "@/lib/server-locations";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query")?.trim() ?? "";
  const language = parseLocationLanguage(searchParams.get("language"));
  if (query.length < 2 || query.length > 80) return NextResponse.json([]);

  try {
    return NextResponse.json(compactAiLocationResults(await searchServerLocations(query, language)), {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch {
    return NextResponse.json({ error: "Location search is unavailable." }, { status: 502 });
  }
}
