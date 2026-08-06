import { NextRequest, NextResponse } from "next/server";
import { getWindDataset } from "@/lib/server-wind-field";
import { isWindModel, resolveWindModel } from "@/lib/weather-map-wind";

export const runtime = "nodejs";

function parseOptionalCoordinate(value: string | null, minimum: number, maximum: number) {
  if (value === null) return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= minimum && coordinate <= maximum ? coordinate : undefined;
}

export async function GET(request: NextRequest) {
  const product = request.nextUrl.searchParams.get("model") ?? "auto";
  if (!isWindModel(product)) return NextResponse.json({ error: "Unsupported wind model." }, { status: 400 });
  const latitude = parseOptionalCoordinate(request.nextUrl.searchParams.get("latitude"), -90, 90);
  const longitude = parseOptionalCoordinate(request.nextUrl.searchParams.get("longitude"), -180, 180);
  if (latitude === undefined || longitude === undefined || (latitude === null) !== (longitude === null)) {
    return NextResponse.json({ error: "Invalid coordinates." }, { status: 400 });
  }

  const model = resolveWindModel(product, latitude, longitude);
  try {
    const dataset = await getWindDataset(product, model);
    return NextResponse.json(dataset, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" },
    });
  } catch (primaryError) {
    if (product === "auto" && model === "icon-eu") {
      try {
        const fallback = await getWindDataset(product, "gfs");
        return NextResponse.json(fallback, {
          headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" },
        });
      } catch {
        // Return the original regional-provider error because it explains the automatic selection.
      }
    }
    return NextResponse.json(
      {
        error: "Unable to load wind forecast frames.",
        details: primaryError instanceof Error ? primaryError.message : "Unknown wind catalog error.",
      },
      { status: 502 },
    );
  }
}
