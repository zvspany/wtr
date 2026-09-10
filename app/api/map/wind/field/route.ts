import { logServerError } from "@/lib/server-errors";
import { NextRequest, NextResponse } from "next/server";
import { getWindField } from "@/lib/server-wind-field";
import { isWindModel } from "@/lib/weather-map-wind";
import { InvalidRequestError } from "@/lib/request-validation";
import { parseWindBounds, validateWindFieldRequest } from "@/lib/wind-request-validation";
import type { ResolvedWindModelId } from "@/types/weather-map";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  if (
    request.nextUrl.search.length > 512 ||
    [...request.nextUrl.searchParams.keys()].some(
      (key) =>
        !["model", "run", "timestamp", "bounds", "stride"].includes(key) ||
        request.nextUrl.searchParams.getAll(key).length !== 1,
    )
  )
    return NextResponse.json({ error: "Invalid wind query." }, { status: 400 });
  const model = request.nextUrl.searchParams.get("model");
  const runTimestamp = request.nextUrl.searchParams.get("run");
  const timestamp = request.nextUrl.searchParams.get("timestamp");
  const bounds = parseWindBounds(request.nextUrl.searchParams.get("bounds"));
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
    validateWindFieldRequest(model, runTimestamp, timestamp, bounds, stride);
    const field = await getWindField(model as ResolvedWindModelId, runTimestamp, timestamp, bounds, stride);
    return NextResponse.json(field, {
      headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=21600" },
    });
  } catch (error) {
    if (error instanceof InvalidRequestError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    logServerError("wind-field", error);
    return NextResponse.json(
      {
        error: "Unable to load the selected wind field.",
      },
      { status: 502 },
    );
  }
}
