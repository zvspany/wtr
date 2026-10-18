import { describe, expect, it } from "vitest";
import { CLOUD_BASE_RANGES, isCloudObservationFresh, parseSynopCloudBulletin } from "@/lib/synop-clouds";

const modified = "Sun, 18 Oct 2026 09:12:22 GMT";
const bulletin = (reports: string, date = "18091") => `SIPL20 SOWR 180900\nAAXX ${date}\n${reports}`;

describe("SYNOP cloud decoding", () => {
  it("decodes real section-1 cloud codes and the lowest base range", () => {
    const [report] = parseSynopCloudBulletin(
      bulletin("12375 41260 50204 10091 20070 30124 40256 52016 70142 82602\n333 82706 91204="),
      modified,
    );
    expect(report).toEqual({
      stationId: "12375",
      measuredAt: "2026-10-18T09:00:00.000Z",
      cloudCoverOctas: 5,
      skyObscured: false,
      baseCode: 2,
      lowType: 6,
      middleType: 0,
      highType: 2,
    });
    expect(CLOUD_BASE_RANGES[report.baseCode!]).toEqual([100, 200]);
  });

  it("never treats section-3 cloud layer groups as section-1 cloud types", () => {
    const [report] = parseSynopCloudBulletin(bulletin("12375 41260 50204 10091 333 82706="), modified);
    expect(report).toMatchObject({ baseCode: 2, lowType: null, middleType: null, highType: null });
  });

  it("distinguishes absent clouds from unobserved types", () => {
    const [report] = parseSynopCloudBulletin(bulletin("12375 41260 50204 886/0="), modified);
    expect(report).toMatchObject({ lowType: 6, middleType: null, highType: 0 });
  });

  it("does not turn code 9 into a cloud height for clear, obscured or unknown skies", () => {
    const reports = parseSynopCloudBulletin(
      bulletin("12375 41960 00204=\n12424 41960 90204=\n12580 41960 /0204 8////=\n12120 41960 80204 885//= "),
      modified,
    );
    expect(reports).toHaveLength(3);
    expect(reports[0]).toMatchObject({ cloudCoverOctas: 0, baseCode: null });
    expect(reports[1]).toMatchObject({ skyObscured: true, baseCode: null });
    expect(reports[2]).toMatchObject({ cloudCoverOctas: 8, baseCode: 9 });
  });

  it("rejects automatic reports with ambiguous base height codes and malformed records", () => {
    expect(
      parseSynopCloudBulletin(bulletin("12375 45260 50204 88602=\n12375 NIL=\n12375 invalid 50204="), modified),
    ).toEqual([]);
    expect(parseSynopCloudBulletin("<html>Error</html>", modified)).toEqual([]);
    expect(parseSynopCloudBulletin(bulletin("12375 41260 50204 88602="), "invalid")).toEqual([]);
    expect(parseSynopCloudBulletin(bulletin("12375 41260 50204 88602=").repeat(1000), modified)).toEqual([]);
  });

  it("anchors day-only report dates to Last-Modified across month and year changes", () => {
    expect(
      parseSynopCloudBulletin(bulletin("12375 41260 50204 88602=", "31231"), "Fri, 01 Jan 2027 00:05:00 GMT")[0]
        .measuredAt,
    ).toBe("2026-12-31T23:00:00.000Z");
    expect(
      parseSynopCloudBulletin(bulletin("12375 41260 50204 88602=", "31091"), "Sat, 28 Feb 2026 09:12:00 GMT"),
    ).toEqual([]);
    const old = parseSynopCloudBulletin(bulletin("12375 41260 50204 88602="), "Fri, 18 Sep 2026 09:12:00 GMT")[0];
    expect(isCloudObservationFresh(old.measuredAt, Date.parse("2026-10-18T11:00:00Z"))).toBe(false);
  });

  it("expires observations after six hours and rejects future timestamps", () => {
    const now = Date.parse("2026-10-18T15:00:00Z");
    expect(isCloudObservationFresh("2026-10-18T09:00:00Z", now)).toBe(true);
    expect(isCloudObservationFresh("2026-10-18T08:59:59Z", now)).toBe(false);
    expect(isCloudObservationFresh("2026-10-18T16:00:00Z", now)).toBe(false);
    expect(isCloudObservationFresh("invalid", now)).toBe(false);
  });
});
