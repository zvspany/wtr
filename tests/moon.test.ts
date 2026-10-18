import { describe, expect, it } from "vitest";
import { calculateMoonDetails, getMoonDayWindow, getServerMoonDetails } from "@/lib/server-moon";
import { getMoonCalendarOffset, getMoonPhase } from "@/lib/moon-utils";

const now = new Date("2026-10-18T12:00:00Z");
const zone = "Europe/Warsaw";

describe("lunar ephemerides", () => {
  it("agrees with independent NASA illumination, distance and age data", () => {
    // NASA SVS Dial-a-Moon, 2026-10-18T12:00: phase 48.47%, age 7.84 d, distance 403158 km.
    // https://svs.gsfc.nasa.gov/api/dialamoon/2026-10-18T12:00
    const moon = calculateMoonDetails("2026-10-18", zone, now);
    expect(Math.abs(moon.illumination * 100 - 48.47)).toBeLessThan(0.02);
    expect(Math.abs(moon.ageDays - 7.84)).toBeLessThan(0.02);
    expect(Math.abs(moon.distanceKm - 403158)).toBeLessThan(100);
    expect(moon.zodiacIndex).toBe(9);
    expect(moon.referenceTime).toBe(now.toISOString());
    expect(moon.isCurrentDay).toBe(true);
    expect(moon.cycleLengthDays).toBeGreaterThan(29.5);
    expect(moon.cycleLengthDays).toBeLessThan(29.8);
  });
  it("agrees with USNO primary phase times and uses local dates for the daily highlight", () => {
    // https://aa.usno.navy.mil/api/moon/phases/date?date=2026-10-01&nump=8
    const moon = calculateMoonDetails("2026-10-18", zone, now);
    expect(moon.phaseOnDate?.phase).toBe("firstQuarter");
    expect(Math.abs(Date.parse(moon.phaseOnDate!.time) - Date.parse("2026-10-18T16:12Z"))).toBeLessThan(2 * 60_000);
    const full = moon.upcomingPhases.find((event) => event.phase === "full")!;
    expect(Math.abs(Date.parse(full.time) - Date.parse("2026-10-26T04:12Z"))).toBeLessThan(2 * 60_000);
    expect(Math.abs(Date.parse(moon.nextNewMoon) - Date.parse("2026-11-09T07:02Z"))).toBeLessThan(2 * 60_000);
    expect(moon.upcomingPhases.map((event) => event.phase)).toEqual([
      "firstQuarter",
      "waxingGibbous",
      "full",
      "waningGibbous",
    ]);
    expect(calculateMoonDetails("2026-10-25", "America/Los_Angeles", now).phaseOnDate?.phase).toBe("full");
    expect(calculateMoonDetails("2026-10-25", zone, now).phaseOnDate).toBeNull();
    expect(calculateMoonDetails("2026-10-19", "Pacific/Kiritimati", now).phaseOnDate?.phase).toBe("firstQuarter");
  });
  it("agrees with NASA's next global eclipse dates, kinds and peak times", () => {
    // https://eclipse.gsfc.nasa.gov/OH/OH2027.html (Universal Time)
    const moon = calculateMoonDetails("2026-10-18", zone, now);
    const [solar, lunar] = moon.eclipses;
    expect(solar).toMatchObject({ body: "sun", kind: "annular" });
    expect(Math.abs(Date.parse(solar.peak) - Date.parse("2027-02-06T16:00Z"))).toBeLessThan(2 * 60_000);
    expect(lunar).toMatchObject({ body: "moon", kind: "penumbral" });
    expect(Math.abs(Date.parse(lunar.peak) - Date.parse("2027-02-20T23:13Z"))).toBeLessThan(2 * 60_000);
    expect(getMoonCalendarOffset(lunar.peak, "2027-02-20", zone)).toBe(1);
  });
  it("uses noon for other dates, and excludes already-passed events from upcoming lists", () => {
    const future = calculateMoonDetails("2026-10-19", zone, now);
    expect(future.isCurrentDay).toBe(false);
    expect(future.referenceTime).toBe("2026-10-19T10:00:00.000Z");
    const afterQuarter = calculateMoonDetails("2026-10-18", zone, new Date("2026-10-18T18:00Z"));
    expect(afterQuarter.phaseOnDate?.phase).toBe("firstQuarter");
    expect(afterQuarter.upcomingPhases[0].phase).toBe("waxingGibbous");
    expect(
      afterQuarter.upcomingPhases.every((event) => Date.parse(event.time) > Date.parse(afterQuarter.referenceTime)),
    ).toBe(true);
  });
  it("handles 23/25-hour dates, midnight DST gaps, leap days and skipped dates", () => {
    const spring = getMoonDayWindow("2026-03-29", zone)!;
    const autumn = getMoonDayWindow("2026-10-25", zone)!;
    expect(spring.end - spring.start).toBe(23 * 3_600_000);
    expect(autumn.end - autumn.start).toBe(25 * 3_600_000);
    const santiago = getMoonDayWindow("2026-09-06", "America/Santiago")!;
    expect(santiago).not.toBeNull();
    expect(santiago.end - santiago.start).toBe(23 * 3_600_000);
    expect(getMoonDayWindow("2024-02-29", zone)).not.toBeNull();
    expect(getMoonDayWindow("2026-02-29", zone)).toBeNull();
    expect(getMoonDayWindow("2011-12-30", "Pacific/Apia")).toBeNull();
    expect(getMoonDayWindow("2026-10-18", "invalid/zone")).toBeNull();
    expect(getMoonDayWindow("9999-10-18", zone)).toBeNull();
  });
  it("refreshes cached live values and switches a cached future date to live at local midnight", () => {
    const first = getServerMoonDetails("2026-10-18", zone, now);
    expect(getServerMoonDetails("2026-10-18", zone, new Date(now.getTime() + 60_000))).toBe(first);
    expect(getServerMoonDetails("2026-10-18", zone, new Date(now.getTime() + 301_000)).referenceTime).not.toBe(
      first.referenceTime,
    );
    expect(getServerMoonDetails("2026-10-19", zone, new Date("2026-10-18T21:59Z")).isCurrentDay).toBe(false);
    expect(getServerMoonDetails("2026-10-19", zone, new Date("2026-10-18T22:01Z")).referenceTime).toBe(
      "2026-10-18T22:01:00.000Z",
    );
  });
  it("classifies waxing and waning phases separately", () => {
    expect(getMoonPhase(45)).toBe("waxingCrescent");
    expect(getMoonPhase(135)).toBe("waxingGibbous");
    expect(getMoonPhase(225)).toBe("waningGibbous");
    expect(getMoonPhase(315)).toBe("waningCrescent");
    expect(getMoonPhase(359)).toBe("new");
  });
});
