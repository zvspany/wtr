import { NextResponse } from "next/server";
import { compactAiPointWarnings, parseAiCoordinate } from "@/lib/ai-weather-api";
import { fetchServerPointWarnings } from "@/lib/server-point-warnings";
import type { PointWarningsResponse, WarningMapProductId } from "@/types/weather-map";

type AiWarningKind = WarningMapProductId | "all";

function parseWarningKind(value: string | null): AiWarningKind | null {
  return value === "meteo" || value === "hydro" || value === "all" ? value : null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latitude = parseAiCoordinate(searchParams.get("latitude"), -90, 90);
  const longitude = parseAiCoordinate(searchParams.get("longitude"), -180, 180);
  const kind = parseWarningKind(searchParams.get("kind"));
  if (latitude === null || longitude === null || kind === null) {
    return NextResponse.json({ error: "Invalid coordinates or warning kind." }, { status: 400 });
  }

  try {
    const kinds: WarningMapProductId[] = kind === "all" ? ["meteo", "hydro"] : [kind];
    const entries = await Promise.all(
      kinds.map(
        async (warningKind) => [warningKind, await fetchServerPointWarnings(warningKind, latitude, longitude)] as const,
      ),
    );
    const responses = Object.fromEntries(entries) as Partial<Record<WarningMapProductId, PointWarningsResponse>>;
    return NextResponse.json(compactAiPointWarnings(responses), {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unable to resolve IMGW warnings for this point.",
        details: error instanceof Error ? error.message : "Unknown point warning error.",
      },
      { status: 502 },
    );
  }
}
