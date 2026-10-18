type ServerErrorEvent =
  | "moon-ephemeris"
  | "subscription-write"
  | "wind-field"
  | "wind-catalog"
  | "imgw-proxy"
  | "notification-delivery"
  | "invalid-stored-subscription";
const lastLogged = new Map<ServerErrorEvent, number>();

// Deliberately exclude messages, URLs, endpoints, coordinates, keys and stack traces.
export function logServerError(event: ServerErrorEvent, error?: unknown) {
  const now = Date.now();
  if (now - (lastLogged.get(event) ?? 0) < 60_000) return;
  lastLogged.set(event, now);
  const status =
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof error.statusCode === "number" &&
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : undefined;
  console.error(JSON.stringify({ event, status, at: new Date(now).toISOString() }));
}
