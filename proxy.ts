import { NextRequest, NextResponse } from "next/server";
import { allowPublicRequest } from "@/lib/rate-limit";

const scheduledPaths = new Set([
  "/api/notifications/check",
  "/api/notifications/daily-brief",
  "/api/notifications/tomorrow-brief",
  "/api/notifications/heartbeat",
]);

export function proxy(request: NextRequest) {
  // These endpoints enforce their own cron authorization and must survive public traffic spikes.
  if (scheduledPaths.has(request.nextUrl.pathname) || allowPublicRequest(request)) return NextResponse.next();
  return NextResponse.json(
    { error: "Too many requests. Retry shortly." },
    {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    },
  );
}
export const config = { matcher: "/api/:path*" };
