export function getDueNotificationJobs({ now, lastRunAt, heartbeatIntervalMs, warningIntervalMs, briefIntervalMs }) {
  const jobs = [];
  if (now - lastRunAt.heartbeat >= heartbeatIntervalMs) {
    jobs.push({ key: "heartbeat", path: "/api/notifications/heartbeat", init: { method: "POST" } });
  }
  if (now - lastRunAt.warnings >= warningIntervalMs) {
    jobs.push({ key: "warnings", path: "/api/notifications/check" });
  }
  if (now - lastRunAt.morningBrief >= briefIntervalMs) {
    jobs.push({ key: "morningBrief", path: "/api/notifications/daily-brief" });
  }
  if (now - lastRunAt.tomorrowBrief >= briefIntervalMs) {
    jobs.push({ key: "tomorrowBrief", path: "/api/notifications/tomorrow-brief" });
  }
  return jobs;
}

export async function runNotificationJobsConcurrently(jobs, execute) {
  return Promise.allSettled(jobs.map((job) => Promise.resolve().then(() => execute(job.path, job.init))));
}
