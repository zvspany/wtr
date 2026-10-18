import { describe, expect, it } from "vitest";
import { getSolarDetails, getSolarProgress, getSolarYearRange, solarLocalTime } from "@/lib/solar";

const minute = 60_000;
const warsaw = { latitude: 52.23, longitude: 21.01, timeZone: "Europe/Warsaw" };
const day = { date: "2026-10-18", sunrise: "2026-10-18T07:06", sunset: "2026-10-18T17:35" };

describe("solar calculations", () => {
  it("keeps the provider's rise/set and gives ordered photographic windows", () => {
    // Sunrise/sunset fixture from the live Open-Meteo response for Warsaw.
    const solar = getSolarDetails(day, warsaw)!;
    expect(solar.sunrise).toBe(Date.parse("2026-10-18T05:06Z"));
    expect(solar.sunset).toBe(Date.parse("2026-10-18T15:35Z"));
    expect(solar.duration).toBe((10 * 60 + 29) * minute);
    expect(Math.abs(solar.calculatedLength - solar.duration!)).toBeLessThan(minute);
    expect(solar.blueMorning!.start).toBeLessThan(solar.sunrise!);
    expect(solar.blueMorning!.end).toBe(solar.sunrise);
    expect(solar.goldenMorning!.start).toBe(solar.sunrise);
    expect(solar.goldenMorning!.end).toBeLessThan(solar.goldenEvening!.start);
    expect(solar.goldenEvening!.end).toBe(solar.sunset);
    expect(solar.blueEvening!.start).toBe(solar.sunset);
    expect(solar.lastLight).toBe(solar.blueEvening!.end);
    expect(solar.lastLight! - solar.sunset!).toBeGreaterThan(30 * minute);
    expect(solar.lastLight! - solar.sunset!).toBeLessThan(40 * minute);
    expect(solar.change / minute).toBeCloseTo(-4, 0);
  });

  it("uses the location's clock across DST, including nonexistent local times", () => {
    expect(solarLocalTime("2026-10-24T07:16", warsaw.timeZone)).toBe(Date.parse("2026-10-24T05:16Z"));
    expect(solarLocalTime("2026-10-25T06:18", warsaw.timeZone)).toBe(Date.parse("2026-10-25T05:18Z"));
    expect(solarLocalTime("2026-03-29T02:30", warsaw.timeZone)).toBeNull();
    expect(solarLocalTime("2026-02-30T12:00", warsaw.timeZone)).toBeNull();
    expect(solarLocalTime("2026-10-18T24:00", warsaw.timeZone)).toBeNull();
    expect(solarLocalTime(day.sunrise, "invalid/zone")).toBeNull();
  });

  it("shows live progress only on the selected location's current date", () => {
    const solar = getSolarDetails(day, warsaw)!;
    expect(getSolarProgress(day.date, warsaw.timeZone, solar, (solar.sunrise! + solar.sunset!) / 2)).toMatchObject({
      percent: 50,
      isDay: true,
      until: "sunset",
    });
    expect(getSolarProgress(day.date, warsaw.timeZone, solar, solar.sunrise! - minute)).toMatchObject({
      percent: 0,
      isDay: false,
      remaining: minute,
      until: "sunrise",
    });
    expect(getSolarProgress(day.date, warsaw.timeZone, solar, solar.sunset! + minute)).toMatchObject({
      percent: 100,
      isDay: false,
      remaining: null,
    });
    expect(getSolarProgress(day.date, warsaw.timeZone, solar, Date.parse("2026-10-17T22:30Z"))).not.toBeNull();
    expect(getSolarProgress(day.date, warsaw.timeZone, solar, Date.parse("2026-10-18T22:30Z"))).toBeNull();
  });

  it.each([
    ["Pacific/Kiritimati", 1.87, -157.43, "2026-10-19", "06:12", "18:16"],
    ["Pacific/Auckland", -36.85, 174.76, "2026-10-19", "06:31", "19:40"],
    ["America/Los_Angeles", 34.05, -118.24, "2026-10-18", "07:00", "18:14"],
  ])("keeps astronomical windows on the local date in %s", (timeZone, latitude, longitude, date, rise, set) => {
    const solar = getSolarDetails(
      { date: String(date), sunrise: `${date}T${rise}`, sunset: `${date}T${set}` },
      { latitude: Number(latitude), longitude: Number(longitude), timeZone: String(timeZone) },
    )!;
    const localDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: String(timeZone),
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    expect(localDate.format(solar.lastLight!)).toBe(date);
    expect(solar.blueMorning).not.toBeNull();
    expect(solar.goldenEvening).not.toBeNull();
  });

  it("handles polar day/night without turning midnight placeholders into sunrise", () => {
    const location = { latitude: 78.22, longitude: 15.65, timeZone: "Arctic/Longyearbyen" };
    const summer = getSolarDetails(
      { date: "2026-06-21", sunrise: "2026-06-21T00:00", sunset: "2026-06-21T00:00" },
      location,
    )!;
    expect(summer).toMatchObject({
      polar: "day",
      duration: 24 * 60 * minute,
      sunrise: null,
      sunset: null,
      lastLight: null,
      goldenMorning: null,
    });
    const winter = getSolarDetails({ date: "2026-12-21", sunrise: null, sunset: null }, location)!;
    expect(winter).toMatchObject({ polar: "night", duration: 0, sunrise: null, sunset: null });
    expect(getSolarYearRange(2026, location.latitude)).toEqual({ shortest: 0, longest: 24 * 60 * minute });
  });

  it("retains missing rise/set as missing and validates the date and coordinates", () => {
    expect(getSolarDetails({ ...day, sunrise: null, sunset: null }, warsaw)).toMatchObject({
      sunrise: null,
      sunset: null,
      duration: null,
      goldenMorning: null,
    });
    expect(getSolarDetails({ ...day, date: "2026-02-30" }, warsaw)).toBeNull();
    expect(getSolarDetails(day, { ...warsaw, latitude: NaN })).toBeNull();
    expect(getSolarDetails(day, { ...warsaw, longitude: 181 })).toBeNull();
    expect(getSolarDetails({ ...day, sunrise: "2026-10-17T07:06" }, warsaw)?.sunrise).toBeNull();
  });

  it("covers leap years and both hemispheres in annual comparisons", () => {
    for (const year of [2024, 2026]) {
      const range = getSolarYearRange(year, warsaw.latitude)!;
      expect(range.shortest / minute).toBeCloseTo(462, -1);
      expect(range.longest / minute).toBeCloseTo(1007, -1);
    }
    const south = { latitude: -33.87, longitude: 151.21, timeZone: "Australia/Sydney" };
    const june = getSolarDetails({ date: "2026-06-21", sunrise: null, sunset: null }, south)!;
    const december = getSolarDetails({ date: "2026-12-21", sunrise: null, sunset: null }, south)!;
    expect(june.calculatedLength).toBeLessThan(december.calculatedLength);
    expect(getSolarYearRange(2026, 91)).toBeNull();
  });
});
