import { InvalidRequestError, readLimitedJson } from "@/lib/request-validation";
import { NextResponse } from "next/server";
import { getPushSubscription, removePushSubscription } from "@/lib/push-store";
import { isWebPushConfigured, sendTestNotification } from "@/lib/push-service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isWebPushConfigured()) {
    return NextResponse.json({ error: "Web Push is not configured." }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try {
    body = await readLimitedJson(request);
  } catch (error) {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: error instanceof InvalidRequestError ? error.status : 400 },
    );
  }
  if (typeof body?.endpoint !== "string" || !body.endpoint || body.endpoint.length > 4096) {
    return NextResponse.json({ error: "Invalid push subscription endpoint." }, { status: 400 });
  }

  const subscription = getPushSubscription(body.endpoint);
  if (
    !subscription ||
    (!subscription.enabled && !subscription.morningBriefEnabled && !subscription.tomorrowBriefEnabled)
  ) {
    return NextResponse.json({ error: "Push subscription was not found." }, { status: 404 });
  }

  try {
    await sendTestNotification(subscription);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const statusCode =
      typeof error === "object" && error !== null && "statusCode" in error ? Number(error.statusCode) : null;
    if (statusCode === 404 || statusCode === 410) removePushSubscription(subscription.endpoint);
    return NextResponse.json({ error: "Unable to send test notification." }, { status: 502 });
  }
}
