import { describe, expect, it } from "vitest";

import { getConnectionFailureStatus, isConnectionUnverified } from "@/lib/connection-status";

describe("connection status", () => {
  it("distinguishes a browser offline state from an unavailable server", () => {
    expect(getConnectionFailureStatus(false)).toBe("offline");
    expect(getConnectionFailureStatus(true)).toBe("server-unreachable");
  });

  it("treats reconnecting and unavailable states as unverified", () => {
    expect(isConnectionUnverified("online")).toBe(false);
    expect(isConnectionUnverified("offline")).toBe(true);
    expect(isConnectionUnverified("reconnecting")).toBe(true);
    expect(isConnectionUnverified("server-unreachable")).toBe(true);
  });
});
