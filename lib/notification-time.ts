export function normalizeNotificationTime(value: string | undefined, fallback: string) {
  return value && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fallback;
}

export function getNotificationLocalDateParts(timeZone: string | null, date = new Date(), dayOffset = 0) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? "";
  // Shift the local calendar date, without converting it through the timezone again.
  const shifted = new Date(Date.UTC(Number(part("year")), Number(part("month")) - 1, Number(part("day")) + dayOffset));
  return { dateKey: shifted.toISOString().slice(0, 10), time: `${part("hour")}:${part("minute")}` };
}
