import { ECDH } from "node:crypto";
import { InvalidRequestError, isRecord } from "@/lib/request-validation";
import { normalizeProvinceName } from "@/lib/provinces";
import {
  isDistanceUnit,
  isPrecipitationUnit,
  isPressureUnit,
  isTemperatureUnit,
  isWindSpeedUnit,
} from "@/lib/weather-utils";
import type { BrowserPushSubscription } from "@/types/notifications";

export function isIanaTimezone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 80 || !/^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(value))
    return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 4096 || value.trim() !== value) return false;
  try {
    const url = new URL(value);
    const host = url.hostname;
    const trustedHost =
      host === "fcm.googleapis.com" ||
      host === "updates.push.services.mozilla.com" ||
      host === "web.push.apple.com" ||
      host.endsWith(".push.apple.com") ||
      host === "notify.windows.com" ||
      host.endsWith(".notify.windows.com");
    return (
      trustedHost &&
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      url.pathname !== "/"
    );
  } catch {
    return false;
  }
}

function decodeKey(value: unknown, bytes: number) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value) || value.length !== Math.ceil((bytes * 4) / 3))
    return null;
  const decoded = Buffer.from(value, "base64url");
  return decoded.length === bytes && decoded.toString("base64url") === value ? decoded : null;
}

export function isBrowserPushSubscription(value: unknown): value is BrowserPushSubscription {
  if (!isRecord(value) || !isPushEndpoint(value.endpoint) || !isRecord(value.keys)) return false;
  if (
    value.expirationTime !== undefined &&
    value.expirationTime !== null &&
    (typeof value.expirationTime !== "number" || !Number.isFinite(value.expirationTime) || value.expirationTime < 0)
  )
    return false;
  const publicKey = decodeKey(value.keys.p256dh, 65);
  if (!publicKey || publicKey[0] !== 4 || !decodeKey(value.keys.auth, 16)) return false;
  try {
    ECDH.convertKey(publicKey, "prime256v1");
    return true;
  } catch {
    return false;
  }
}

export function validatePushPreferences(body: Record<string, unknown>) {
  const invalid = (field: string): never => {
    throw new InvalidRequestError(`Invalid ${field}.`);
  };
  if (!isBrowserPushSubscription(body.subscription)) invalid("push subscription");
  for (const field of ["enabled", "morningBriefEnabled", "tomorrowBriefEnabled"]) {
    if (body[field] !== undefined && typeof body[field] !== "boolean") invalid(field);
  }
  const enums: Record<string, readonly string[]> = {
    region: ["PL", "GLOBAL"],
    language: ["pl", "en"],
    warningAreaMode: ["location", "province"],
  };
  for (const [field, values] of Object.entries(enums)) {
    if (body[field] !== undefined && !values.includes(body[field] as string)) invalid(field);
  }
  for (const [field, limit] of [
    ["latitude", 90],
    ["longitude", 180],
  ] as const) {
    const value = body[field];
    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > limit)
    )
      invalid(field);
  }
  if ((body.latitude == null) !== (body.longitude == null)) invalid("coordinates");
  for (const field of ["locationName", "province"]) {
    const value = body[field];
    if (value !== undefined && value !== null && (typeof value !== "string" || !value.trim() || value.length > 80))
      invalid(field);
  }
  if (body.province != null && !normalizeProvinceName(body.province as string)) invalid("province");
  if (body.timezone != null && !isIanaTimezone(body.timezone)) invalid("timezone");
  if (body.countyTeryt != null && (typeof body.countyTeryt !== "string" || !/^\d{4}$/.test(body.countyTeryt)))
    invalid("countyTeryt");
  const units = {
    temperatureUnit: isTemperatureUnit,
    windSpeedUnit: isWindSpeedUnit,
    precipitationUnit: isPrecipitationUnit,
    pressureUnit: isPressureUnit,
    distanceUnit: isDistanceUnit,
  };
  for (const [field, validate] of Object.entries(units))
    if (body[field] !== undefined && !validate(body[field])) invalid(field);
}
