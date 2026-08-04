import { describe, expect, it } from "vitest";

import { getOldestFetchedAt, getResponseFreshness } from "@/lib/data-freshness";

describe("data freshness", () => {
  it("reads cache metadata from a response", () => {
    const response = new Response(null, {
      headers: {
        "x-wtr-fetched-at": "2026-08-04T10:15:00.000Z",
        "x-wtr-response-source": "cache",
      },
    });

    expect(getResponseFreshness(response)).toEqual({
      fetchedAt: "2026-08-04T10:15:00.000Z",
      responseSource: "cache",
    });
  });

  it("does not invent a timestamp when response metadata is unavailable", () => {
    expect(getResponseFreshness(new Response(null))).toEqual({
      fetchedAt: null,
      responseSource: "network",
    });
  });

  it("uses the oldest timestamp for a combined resource", () => {
    expect(getOldestFetchedAt(["2026-08-04T10:16:00.000Z", "2026-08-04T10:15:00.000Z"])).toBe(
      "2026-08-04T10:15:00.000Z",
    );
  });
});
