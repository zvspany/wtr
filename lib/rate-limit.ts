import { createHash } from "node:crypto";
import { isIP } from "node:net";

export class FixedWindowLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();
  constructor(private readonly maximumKeys = 10_000) {}
  consume(key: string, limit: number, now = Date.now()) {
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      if (this.windows.size >= this.maximumKeys) {
        for (const [id, entry] of this.windows) if (entry.resetAt <= now) this.windows.delete(id);
        // Refuse new identities instead of evicting active budgets.
        if (this.windows.size >= this.maximumKeys && !window) return false;
      }
      window = { count: 0, resetAt: now + 60_000 };
      this.windows.set(key, window);
    }
    window.count += 1;
    return window.count <= limit;
  }
}
const limiter = new FixedWindowLimiter();
export function allowPublicRequest(request: Request) {
  const path = new URL(request.url).pathname;
  const group = path.startsWith("/api/notifications/")
    ? "notifications"
    : path.startsWith("/api/map/wind")
      ? "wind"
      : "api";
  const globalLimit = group === "notifications" ? 120 : group === "wind" ? 600 : 1200;
  if (!limiter.consume(`global:${group}`, globalLimit)) return false;
  // Only trust a header explicitly configured for an ingress that overwrites it.
  const header = process.env.WTR_RATE_LIMIT_IP_HEADER;
  if (!header) return true;
  const ip = request.headers.get(header)?.trim();
  if (!ip || !isIP(ip)) return false;
  const identity = createHash("sha256").update(ip).digest("hex");
  return limiter.consume(`${group}:${identity}`, group === "notifications" ? 20 : group === "wind" ? 180 : 120);
}
