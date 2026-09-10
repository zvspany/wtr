import { describe, expect, it, vi } from "vitest";

import { getDueNotificationJobs, runNotificationJobsConcurrently } from "../scripts/notification-worker-scheduler.mjs";

describe("notification worker scheduling", () => {
  it("keeps both brief checks eligible for retry on every brief interval", () => {
    const jobs = getDueNotificationJobs({
      now: 300_000,
      lastRunAt: {
        heartbeat: 240_000,
        warnings: 0,
        morningBrief: 0,
        tomorrowBrief: 0,
      },
      heartbeatIntervalMs: 60_000,
      warningIntervalMs: 300_000,
      briefIntervalMs: 300_000,
    });

    expect(jobs.map((job) => job.path)).toEqual([
      "/api/notifications/heartbeat",
      "/api/notifications/check",
      "/api/notifications/daily-brief",
      "/api/notifications/tomorrow-brief",
    ]);
  });

  it("starts the morning brief without waiting for the warning check", async () => {
    let finishWarningCheck;
    const warningCheck = new Promise((resolve) => {
      finishWarningCheck = resolve;
    });
    const started = [];
    const execute = vi.fn(async (path) => {
      started.push(path);
      if (path === "/api/notifications/check") await warningCheck;
    });

    const runningJobs = runNotificationJobsConcurrently(
      [{ path: "/api/notifications/check" }, { path: "/api/notifications/daily-brief" }],
      execute,
    );

    await vi.waitFor(() => {
      expect(started).toContain("/api/notifications/daily-brief");
    });
    finishWarningCheck();
    await runningJobs;

    expect(execute).toHaveBeenCalledTimes(2);
  });
});

describe("notification worker partial failures", () => {
  it("settles every job even when one throws synchronously", async () => {
    const execute = vi.fn((path) => {
      if (path === "broken") throw new Error("failure");
      return Promise.resolve();
    });
    const results = await runNotificationJobsConcurrently([{ path: "broken" }, { path: "brief" }], execute);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(results.map((result) => result.status)).toEqual(["rejected", "fulfilled"]);
  });
});
