import { InvalidRequestError, readLimitedJson } from "@/lib/request-validation";
import { NextResponse } from "next/server";
import { getNotificationWorkerHealth } from "@/lib/notification-diagnostics";
import {
  getDeviceBriefHistory,
  getNotificationJobStatuses,
  getNotificationWorkerHeartbeat,
  getPushSubscription,
} from "@/lib/push-store";
import type { NotificationDiagnostics } from "@/types/notifications";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await readLimitedJson(request);
  } catch (error) {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: error instanceof InvalidRequestError ? error.status : 400 },
    );
  }
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
  if (!endpoint || endpoint.length > 4_096) {
    return NextResponse.json({ error: "Invalid subscription endpoint." }, { status: 400 });
  }
  if (!getPushSubscription(endpoint)) {
    return NextResponse.json({ error: "Subscription not found." }, { status: 404 });
  }

  const lastHeartbeatAt = getNotificationWorkerHeartbeat();
  const diagnostics: NotificationDiagnostics = {
    worker: {
      health: getNotificationWorkerHealth(lastHeartbeatAt),
      lastHeartbeatAt,
    },
    jobs: getNotificationJobStatuses(),
    device: getDeviceBriefHistory(endpoint),
  };
  return NextResponse.json(diagnostics, { headers: { "Cache-Control": "no-store" } });
}
