import { NextResponse } from "next/server";
import { fetchWarningAreaGeometry } from "@/lib/server-warning-areas";
import { fetchWarningsByKind } from "@/lib/server-warnings";
import { findWarningAreaForPoint, warningMatchesArea } from "@/lib/warning-area-resolution";
import { isWarningUnexpired } from "@/lib/warning-status";
import { isWarningMapProduct, sortMapWarnings } from "@/lib/weather-warning-map";

function parseCoordinate(value: string | null, minimum: number, maximum: number) {
  if (value === null) return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= minimum && coordinate <= maximum ? coordinate : null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latitude = parseCoordinate(searchParams.get("latitude"), -90, 90);
  const longitude = parseCoordinate(searchParams.get("longitude"), -180, 180);
  const kind = searchParams.get("kind");

  if (latitude === null || longitude === null) {
    return NextResponse.json({ error: "Invalid coordinates." }, { status: 400 });
  }
  if (!isWarningMapProduct(kind)) {
    return NextResponse.json({ error: "Unsupported warning kind." }, { status: 400 });
  }

  try {
    const [geometry, warnings] = await Promise.all([fetchWarningAreaGeometry(kind), fetchWarningsByKind(kind)]);
    const area = findWarningAreaForPoint(geometry, latitude, longitude);
    const now = Date.now();

    return NextResponse.json(
      {
        kind,
        area: area?.properties ?? null,
        warnings: area
          ? sortMapWarnings(
              warnings.filter((warning) => warningMatchesArea(warning, area) && isWarningUnexpired(warning, now)),
            )
          : [],
      },
      { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
    );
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
