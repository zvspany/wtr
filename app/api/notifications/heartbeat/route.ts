import { NextResponse } from "next/server";
import { isNotificationCronAuthorized } from "@/lib/notification-cron-auth";
import { recordNotificationWorkerHeartbeat } from "@/lib/push-store";

export const runtime = "nodejs";

export function POST(request: Request) {
  if (!isNotificationCronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const heartbeatAt = recordNotificationWorkerHeartbeat();
  return NextResponse.json({ ok: true, heartbeatAt });
}
