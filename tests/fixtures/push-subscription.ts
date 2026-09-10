import { createECDH } from "node:crypto";
import type { WarningPushSubscription } from "@/types/notifications";

const key = createECDH("prime256v1");
key.generateKeys();
export const validPushPreference: WarningPushSubscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/test-device",
  subscription: {
    endpoint: "https://fcm.googleapis.com/fcm/send/test-device",
    expirationTime: null,
    keys: { p256dh: key.getPublicKey().toString("base64url"), auth: Buffer.alloc(16, 1).toString("base64url") },
  },
  region: "GLOBAL",
  province: null,
  language: "en",
  enabled: false,
  morningBriefEnabled: true,
  tomorrowBriefEnabled: true,
  latitude: 52.2,
  longitude: 21,
  locationName: "Warszawa",
  timezone: "Europe/Warsaw",
  countyTeryt: null,
  warningAreaMode: "location",
  temperatureUnit: "c",
  windSpeedUnit: "kmh",
  precipitationUnit: "mm",
  pressureUnit: "hpa",
  distanceUnit: "km",
  createdAt: "2026-09-10T00:00:00.000Z",
  updatedAt: "2026-09-10T00:00:00.000Z",
};
