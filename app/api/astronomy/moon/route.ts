import { NextResponse } from "next/server";
import { getMoonDayWindow, getServerMoonDetails } from "@/lib/server-moon";
import { logServerError } from "@/lib/server-errors";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const date = params.get("date") ?? "";
  const timeZone = params.get("timezone") ?? "";
  if (!getMoonDayWindow(date, timeZone))
    return NextResponse.json(
      { error: "Invalid date or time zone." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  try {
    return NextResponse.json(getServerMoonDetails(date, timeZone), {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" },
    });
  } catch (error) {
    logServerError("moon-ephemeris", error);
    return NextResponse.json(
      { error: "Moon data is unavailable." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
