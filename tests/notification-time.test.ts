import { describe, expect, it } from "vitest";
import { getNotificationLocalDateParts, normalizeNotificationTime } from "@/lib/notification-time";
describe("notification local calendar", () => {
  it.each(["Pacific/Kiritimati", "Pacific/Pago_Pago", "Europe/Warsaw"])(
    "increments the local day once in %s",
    (zone) => {
      const now = new Date("2026-12-31T22:00:00Z");
      const today = getNotificationLocalDateParts(zone, now);
      const tomorrow = getNotificationLocalDateParts(zone, now, 1);
      expect(Date.parse(tomorrow.dateKey) - Date.parse(today.dateKey)).toBe(86_400_000);
    },
  );
  it("rejects invalid schedule times", () => {
    expect(normalizeNotificationTime("99:99", "07:00")).toBe("07:00");
    expect(normalizeNotificationTime("23:59", "07:00")).toBe("23:59");
  });
});
