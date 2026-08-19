import type { Language } from "@/lib/i18n";
import type { Province } from "@/types/province";
import type { DistanceUnit, PrecipitationUnit, PressureUnit, TemperatureUnit, WindSpeedUnit } from "@/types/units";
import type { WeatherRegion } from "@/types/weather-region";

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface BrowserPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: PushSubscriptionKeys;
}

export interface WarningPushSubscription {
  endpoint: string;
  subscription: BrowserPushSubscription;
  province: Province | null;
  region: WeatherRegion;
  language: Language;
  enabled: boolean;
  morningBriefEnabled: boolean;
  tomorrowBriefEnabled: boolean;
  latitude: number | null;
  longitude: number | null;
  locationName: string | null;
  timezone: string | null;
  countyTeryt: string | null;
  warningAreaMode: "location" | "province";
  temperatureUnit: TemperatureUnit;
  windSpeedUnit: WindSpeedUnit;
  precipitationUnit: PrecipitationUnit;
  pressureUnit: PressureUnit;
  distanceUnit: DistanceUnit;
  createdAt: string;
  updatedAt: string;
}

export type NotificationJobType = "warnings" | "morning-brief" | "tomorrow-brief";
export type NotificationWorkerHealth = "active" | "inactive" | "unknown";

export interface NotificationJobStatus {
  jobType: NotificationJobType;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  lastResult: Record<string, unknown> | null;
}

export interface NotificationDiagnostics {
  worker: {
    health: NotificationWorkerHealth;
    lastHeartbeatAt: string | null;
  };
  jobs: Record<NotificationJobType, NotificationJobStatus>;
  device: {
    lastMorningBriefAt: string | null;
    lastTomorrowBriefAt: string | null;
  };
}
