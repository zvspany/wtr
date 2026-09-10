import { logServerError } from "@/lib/server-errors";
import { isBrowserPushSubscription, isIanaTimezone } from "@/lib/push-validation";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_DISTANCE_UNIT,
  DEFAULT_PRECIPITATION_UNIT,
  DEFAULT_PRESSURE_UNIT,
  DEFAULT_TEMPERATURE_UNIT,
  DEFAULT_WIND_SPEED_UNIT,
  isDistanceUnit,
  isPrecipitationUnit,
  isPressureUnit,
  isTemperatureUnit,
  isWindSpeedUnit,
} from "@/lib/weather-utils";
import type { NotificationJobStatus, NotificationJobType, WarningPushSubscription } from "@/types/notifications";
import type { Province } from "@/types/province";
import type { WeatherRegion } from "@/types/weather-region";

interface PushDatabase {
  database: Database.Database;
}

interface PushSubscriptionRow {
  endpoint: string;
  subscription_json: string;
  province: string;
  region?: string;
  language: string;
  enabled: number;
  morning_brief_enabled: number;
  tomorrow_brief_enabled: number;
  latitude: number | null;
  longitude: number | null;
  location_name: string | null;
  timezone: string | null;
  county_teryt: string | null;
  warning_area_mode: string | null;
  temperature_unit: string | null;
  wind_speed_unit: string | null;
  precipitation_unit: string | null;
  pressure_unit: string | null;
  distance_unit: string | null;
  created_at: string;
  updated_at: string;
}

interface NotificationJobStatusRow {
  job_type: string;
  last_attempt_at: string | null;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_error: string | null;
  last_result_json: string | null;
}

const globalStore = globalThis as typeof globalThis & { __wtrPushDatabase?: PushDatabase };

function getDatabasePath() {
  const configuredPath = process.env.WTR_DATABASE_PATH;
  if (configuredPath) {
    return path.isAbsolute(configuredPath)
      ? configuredPath
      : path.join(/* turbopackIgnore: true */ process.cwd(), configuredPath);
  }
  return path.join(/* turbopackIgnore: true */ process.cwd(), "data", "wtr.sqlite");
}

function ensureDatabaseDirectory(databasePath: string) {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
}

export function initializePushDatabase(database: Database.Database) {
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  database.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      subscription_json TEXT NOT NULL,
      province TEXT NOT NULL DEFAULT 'global',
      region TEXT NOT NULL DEFAULT 'PL',
      language TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      morning_brief_enabled INTEGER NOT NULL DEFAULT 0,
      tomorrow_brief_enabled INTEGER NOT NULL DEFAULT 0,
      latitude REAL,
      longitude REAL,
      location_name TEXT,
      timezone TEXT,
      county_teryt TEXT,
      warning_area_mode TEXT NOT NULL DEFAULT 'location',
      temperature_unit TEXT NOT NULL DEFAULT '${DEFAULT_TEMPERATURE_UNIT}',
      wind_speed_unit TEXT NOT NULL DEFAULT '${DEFAULT_WIND_SPEED_UNIT}',
      precipitation_unit TEXT NOT NULL DEFAULT '${DEFAULT_PRECIPITATION_UNIT}',
      pressure_unit TEXT NOT NULL DEFAULT '${DEFAULT_PRESSURE_UNIT}',
      distance_unit TEXT NOT NULL DEFAULT '${DEFAULT_DISTANCE_UNIT}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sent_warnings (
      endpoint TEXT NOT NULL,
      warning_id TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      PRIMARY KEY (endpoint, warning_id),
      FOREIGN KEY (endpoint) REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sent_morning_briefs (
      endpoint TEXT NOT NULL,
      date_key TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      PRIMARY KEY (endpoint, date_key),
      FOREIGN KEY (endpoint) REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sent_tomorrow_briefs (
      endpoint TEXT NOT NULL,
      date_key TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      PRIMARY KEY (endpoint, date_key),
      FOREIGN KEY (endpoint) REFERENCES push_subscriptions(endpoint) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notification_worker_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      last_heartbeat_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_job_status (
      job_type TEXT PRIMARY KEY,
      last_attempt_at TEXT,
      last_success_at TEXT,
      last_failure_at TEXT,
      last_error TEXT,
      last_result_json TEXT
    );
  `);
  const columns = database.prepare("PRAGMA table_info(push_subscriptions)").all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === "region")) {
    database.prepare("ALTER TABLE push_subscriptions ADD COLUMN region TEXT NOT NULL DEFAULT 'PL'").run();
  }
  if (!columns.some((column) => column.name === "timezone")) {
    database.prepare("ALTER TABLE push_subscriptions ADD COLUMN timezone TEXT").run();
  }
  if (!columns.some((column) => column.name === "precipitation_unit")) {
    database
      .prepare(
        `ALTER TABLE push_subscriptions ADD COLUMN precipitation_unit TEXT NOT NULL DEFAULT '${DEFAULT_PRECIPITATION_UNIT}'`,
      )
      .run();
  }
  if (!columns.some((column) => column.name === "pressure_unit")) {
    database
      .prepare(
        `ALTER TABLE push_subscriptions ADD COLUMN pressure_unit TEXT NOT NULL DEFAULT '${DEFAULT_PRESSURE_UNIT}'`,
      )
      .run();
  }
  if (!columns.some((column) => column.name === "distance_unit")) {
    database
      .prepare(
        `ALTER TABLE push_subscriptions ADD COLUMN distance_unit TEXT NOT NULL DEFAULT '${DEFAULT_DISTANCE_UNIT}'`,
      )
      .run();
  }
  if (!columns.some((column) => column.name === "warning_area_mode")) {
    database
      .prepare("ALTER TABLE push_subscriptions ADD COLUMN warning_area_mode TEXT NOT NULL DEFAULT 'location'")
      .run();
  }
}

function getDatabase() {
  if (!globalStore.__wtrPushDatabase) {
    const databasePath = getDatabasePath();
    ensureDatabaseDirectory(databasePath);
    const database = new Database(databasePath);
    initializePushDatabase(database);
    globalStore.__wtrPushDatabase = { database };
  }
  return globalStore.__wtrPushDatabase.database;
}

function parseSubscription(row: PushSubscriptionRow): WarningPushSubscription | null {
  try {
    const subscription = JSON.parse(row.subscription_json) as WarningPushSubscription["subscription"];
    if (
      !isBrowserPushSubscription(subscription) ||
      subscription.endpoint !== row.endpoint ||
      (row.timezone !== null && !isIanaTimezone(row.timezone)) ||
      (row.latitude !== null && (!Number.isFinite(row.latitude) || Math.abs(row.latitude) > 90)) ||
      (row.longitude !== null && (!Number.isFinite(row.longitude) || Math.abs(row.longitude) > 180)) ||
      (row.latitude === null) !== (row.longitude === null)
    ) {
      logServerError("invalid-stored-subscription");
      return null;
    }
    const region: WeatherRegion = row.region === "GLOBAL" || row.province === "global" ? "GLOBAL" : "PL";
    return {
      endpoint: row.endpoint,
      subscription,
      province: row.province === "global" ? null : (row.province as Province),
      region,
      language: row.language === "en" ? "en" : "pl",
      enabled: row.enabled === 1,
      morningBriefEnabled: row.morning_brief_enabled === 1,
      tomorrowBriefEnabled: row.tomorrow_brief_enabled === 1,
      latitude: row.latitude,
      longitude: row.longitude,
      locationName: row.location_name,
      timezone: row.timezone,
      countyTeryt: row.county_teryt,
      warningAreaMode: row.warning_area_mode === "province" ? "province" : "location",
      temperatureUnit: isTemperatureUnit(row.temperature_unit) ? row.temperature_unit : DEFAULT_TEMPERATURE_UNIT,
      windSpeedUnit: isWindSpeedUnit(row.wind_speed_unit) ? row.wind_speed_unit : DEFAULT_WIND_SPEED_UNIT,
      precipitationUnit: isPrecipitationUnit(row.precipitation_unit)
        ? row.precipitation_unit
        : DEFAULT_PRECIPITATION_UNIT,
      pressureUnit: isPressureUnit(row.pressure_unit) ? row.pressure_unit : DEFAULT_PRESSURE_UNIT,
      distanceUnit: isDistanceUnit(row.distance_unit) ? row.distance_unit : DEFAULT_DISTANCE_UNIT,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch {
    logServerError("invalid-stored-subscription");
    return null;
  }
}

export function upsertPushSubscription(
  subscription: WarningPushSubscription,
  database: Database.Database = getDatabase(),
) {
  database
    .prepare(
      `
    INSERT INTO push_subscriptions (
      endpoint,
      subscription_json,
      province,
      region,
      language,
      enabled,
      morning_brief_enabled,
      tomorrow_brief_enabled,
      latitude,
      longitude,
      location_name,
      timezone,
      county_teryt,
      warning_area_mode,
      temperature_unit,
      wind_speed_unit,
      precipitation_unit,
      pressure_unit,
      distance_unit,
      created_at,
      updated_at
    ) VALUES (
      @endpoint,
      @subscriptionJson,
      @province,
      @region,
      @language,
      @enabled,
      @morningBriefEnabled,
      @tomorrowBriefEnabled,
      @latitude,
      @longitude,
      @locationName,
      @timezone,
      @countyTeryt,
      @warningAreaMode,
      @temperatureUnit,
      @windSpeedUnit,
      @precipitationUnit,
      @pressureUnit,
      @distanceUnit,
      @createdAt,
      @updatedAt
    )
    ON CONFLICT(endpoint) DO UPDATE SET
      subscription_json = excluded.subscription_json,
      province = excluded.province,
      region = excluded.region,
      language = excluded.language,
      enabled = excluded.enabled,
      morning_brief_enabled = excluded.morning_brief_enabled,
      tomorrow_brief_enabled = excluded.tomorrow_brief_enabled,
      latitude = excluded.latitude,
      longitude = excluded.longitude,
      location_name = excluded.location_name,
      timezone = excluded.timezone,
      county_teryt = excluded.county_teryt,
      warning_area_mode = excluded.warning_area_mode,
      temperature_unit = excluded.temperature_unit,
      wind_speed_unit = excluded.wind_speed_unit,
      precipitation_unit = excluded.precipitation_unit,
      pressure_unit = excluded.pressure_unit,
      distance_unit = excluded.distance_unit,
      updated_at = excluded.updated_at
  `,
    )
    .run({
      endpoint: subscription.endpoint,
      subscriptionJson: JSON.stringify(subscription.subscription),
      province: subscription.province ?? "global",
      region: subscription.region,
      language: subscription.language,
      enabled: subscription.enabled ? 1 : 0,
      morningBriefEnabled: subscription.morningBriefEnabled ? 1 : 0,
      tomorrowBriefEnabled: subscription.tomorrowBriefEnabled ? 1 : 0,
      latitude: subscription.latitude,
      longitude: subscription.longitude,
      locationName: subscription.locationName,
      timezone: subscription.timezone,
      countyTeryt: subscription.countyTeryt,
      warningAreaMode: subscription.warningAreaMode,
      temperatureUnit: subscription.temperatureUnit,
      windSpeedUnit: subscription.windSpeedUnit,
      precipitationUnit: subscription.precipitationUnit,
      pressureUnit: subscription.pressureUnit,
      distanceUnit: subscription.distanceUnit,
      createdAt: subscription.createdAt,
      updatedAt: subscription.updatedAt,
    });
}

export function removePushSubscription(endpoint: string) {
  getDatabase().prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(endpoint);
}

export function getPushSubscriptions(database: Database.Database = getDatabase()) {
  return database
    .prepare("SELECT * FROM push_subscriptions ORDER BY created_at ASC")
    .all()
    .map((row) => parseSubscription(row as PushSubscriptionRow))
    .filter((subscription): subscription is WarningPushSubscription => subscription !== null);
}

export function getPushSubscription(endpoint: string) {
  const row = getDatabase().prepare("SELECT * FROM push_subscriptions WHERE endpoint = ?").get(endpoint);
  return row ? parseSubscription(row as PushSubscriptionRow) : null;
}

export function hasSentWarning(endpoint: string, warningId: string) {
  const row = getDatabase()
    .prepare("SELECT 1 FROM sent_warnings WHERE endpoint = ? AND warning_id = ?")
    .get(endpoint, warningId);
  return Boolean(row);
}

export function markWarningSent(endpoint: string, warningId: string) {
  getDatabase()
    .prepare("INSERT OR IGNORE INTO sent_warnings (endpoint, warning_id, sent_at) VALUES (?, ?, ?)")
    .run(endpoint, warningId, new Date().toISOString());
}

export function pruneSentWarnings(activeWarningIds: Set<string>) {
  const database = getDatabase();
  if (!activeWarningIds.size) {
    database.prepare("DELETE FROM sent_warnings").run();
    return;
  }

  database.transaction((warningIds: string[]) => {
    const placeholders = warningIds.map(() => "?").join(", ");
    database.prepare(`DELETE FROM sent_warnings WHERE warning_id NOT IN (${placeholders})`).run(...warningIds);
  })(Array.from(activeWarningIds));
}

export function hasSentMorningBrief(endpoint: string, dateKey: string) {
  const row = getDatabase()
    .prepare("SELECT 1 FROM sent_morning_briefs WHERE endpoint = ? AND date_key = ?")
    .get(endpoint, dateKey);
  return Boolean(row);
}

export function markMorningBriefSent(endpoint: string, dateKey: string, database: Database.Database = getDatabase()) {
  database
    .prepare("INSERT OR IGNORE INTO sent_morning_briefs (endpoint, date_key, sent_at) VALUES (?, ?, ?)")
    .run(endpoint, dateKey, new Date().toISOString());
}

export function hasSentTomorrowBrief(endpoint: string, dateKey: string) {
  const row = getDatabase()
    .prepare("SELECT 1 FROM sent_tomorrow_briefs WHERE endpoint = ? AND date_key = ?")
    .get(endpoint, dateKey);
  return Boolean(row);
}

export function markTomorrowBriefSent(endpoint: string, dateKey: string, database: Database.Database = getDatabase()) {
  database
    .prepare("INSERT OR IGNORE INTO sent_tomorrow_briefs (endpoint, date_key, sent_at) VALUES (?, ?, ?)")
    .run(endpoint, dateKey, new Date().toISOString());
}

const NOTIFICATION_JOB_TYPES: NotificationJobType[] = ["warnings", "morning-brief", "tomorrow-brief"];

function emptyNotificationJobStatus(jobType: NotificationJobType): NotificationJobStatus {
  return {
    jobType,
    lastAttemptAt: null,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastError: null,
    lastResult: null,
  };
}

function parseNotificationJobStatus(row: NotificationJobStatusRow): NotificationJobStatus | null {
  if (!NOTIFICATION_JOB_TYPES.includes(row.job_type as NotificationJobType)) return null;
  let lastResult: Record<string, unknown> | null = null;
  if (row.last_result_json) {
    try {
      const parsed = JSON.parse(row.last_result_json) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        lastResult = parsed as Record<string, unknown>;
      }
    } catch {
      lastResult = null;
    }
  }
  return {
    jobType: row.job_type as NotificationJobType,
    lastAttemptAt: row.last_attempt_at,
    lastSuccessAt: row.last_success_at,
    lastFailureAt: row.last_failure_at,
    lastError: row.last_error,
    lastResult,
  };
}

export function recordNotificationWorkerHeartbeat(
  heartbeatAt = new Date().toISOString(),
  database: Database.Database = getDatabase(),
) {
  database
    .prepare(
      `INSERT INTO notification_worker_state (id, last_heartbeat_at)
       VALUES (1, ?)
       ON CONFLICT(id) DO UPDATE SET last_heartbeat_at = excluded.last_heartbeat_at`,
    )
    .run(heartbeatAt);
  return heartbeatAt;
}

export function getNotificationWorkerHeartbeat(database: Database.Database = getDatabase()) {
  const row = database.prepare("SELECT last_heartbeat_at FROM notification_worker_state WHERE id = 1").get() as
    | { last_heartbeat_at: string }
    | undefined;
  return row?.last_heartbeat_at ?? null;
}

export function recordNotificationJobAttempt(
  jobType: NotificationJobType,
  attemptedAt = new Date().toISOString(),
  database: Database.Database = getDatabase(),
) {
  database
    .prepare(
      `INSERT INTO notification_job_status (job_type, last_attempt_at)
       VALUES (?, ?)
       ON CONFLICT(job_type) DO UPDATE SET last_attempt_at = excluded.last_attempt_at`,
    )
    .run(jobType, attemptedAt);
}

export function recordNotificationJobSuccess(
  jobType: NotificationJobType,
  result: Record<string, unknown>,
  succeededAt = new Date().toISOString(),
  database: Database.Database = getDatabase(),
) {
  database
    .prepare(
      `INSERT INTO notification_job_status (
         job_type, last_attempt_at, last_success_at, last_failure_at, last_error, last_result_json
       ) VALUES (?, ?, ?, NULL, NULL, ?)
       ON CONFLICT(job_type) DO UPDATE SET
         last_success_at = excluded.last_success_at,
         last_result_json = excluded.last_result_json`,
    )
    .run(jobType, succeededAt, succeededAt, JSON.stringify(result));
}

export function recordNotificationJobFailure(
  jobType: NotificationJobType,
  error: string,
  failedAt = new Date().toISOString(),
  database: Database.Database = getDatabase(),
) {
  database
    .prepare(
      `INSERT INTO notification_job_status (
         job_type, last_attempt_at, last_failure_at, last_error
       ) VALUES (?, ?, ?, ?)
       ON CONFLICT(job_type) DO UPDATE SET
         last_failure_at = excluded.last_failure_at,
         last_error = excluded.last_error`,
    )
    .run(jobType, failedAt, failedAt, error.slice(0, 500));
}

export function getNotificationJobStatuses(database: Database.Database = getDatabase()) {
  const statuses = Object.fromEntries(
    NOTIFICATION_JOB_TYPES.map((jobType) => [jobType, emptyNotificationJobStatus(jobType)]),
  ) as Record<NotificationJobType, NotificationJobStatus>;
  const rows = database.prepare("SELECT * FROM notification_job_status").all() as NotificationJobStatusRow[];
  for (const row of rows) {
    const status = parseNotificationJobStatus(row);
    if (status) statuses[status.jobType] = status;
  }
  return statuses;
}

export function getDeviceBriefHistory(endpoint: string, database: Database.Database = getDatabase()) {
  const morning = database
    .prepare("SELECT MAX(sent_at) AS sent_at FROM sent_morning_briefs WHERE endpoint = ?")
    .get(endpoint) as { sent_at: string | null };
  const tomorrow = database
    .prepare("SELECT MAX(sent_at) AS sent_at FROM sent_tomorrow_briefs WHERE endpoint = ?")
    .get(endpoint) as { sent_at: string | null };
  return {
    lastMorningBriefAt: morning.sent_at,
    lastTomorrowBriefAt: tomorrow.sent_at,
  };
}
