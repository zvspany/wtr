import { NextRequest, NextResponse } from "next/server";
import { fetchWarningAreaGeometry } from "@/lib/server-warning-areas";
import { isWarningMapProduct } from "@/lib/weather-warning-map";

export async function GET(request: NextRequest) {
  const kind = request.nextUrl.searchParams.get("kind");
  if (!isWarningMapProduct(kind)) {
    return NextResponse.json({ error: "Unsupported warning area kind." }, { status: 400 });
  }

  try {
    return NextResponse.json(await fetchWarningAreaGeometry(kind), {
      headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Unable to load IMGW warning geometry.",
        details: error instanceof Error ? error.message : "Unknown warning geometry error.",
      },
      { status: 502 },
    );
  }
}
