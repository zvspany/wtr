import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { getPushSubscriptions, initializePushDatabase, upsertPushSubscription } from "@/lib/push-store";
import { validPushPreference } from "./fixtures/push-subscription";

describe("stored subscription isolation", () => {
  it("skips corrupt JSON, keys, mismatched endpoints and legacy invalid timezones", () => {
    const db = new Database(":memory:");
    try {
      initializePushDatabase(db);
      for (const suffix of ["good", "json", "keys", "timezone", "endpoint"]) {
        const endpoint = `${validPushPreference.endpoint}-${suffix}`;
        upsertPushSubscription(
          { ...validPushPreference, endpoint, subscription: { ...validPushPreference.subscription, endpoint } },
          db,
        );
      }
      db.prepare("UPDATE push_subscriptions SET subscription_json = ? WHERE endpoint = ?").run(
        "{",
        `${validPushPreference.endpoint}-json`,
      );
      db.prepare("UPDATE push_subscriptions SET subscription_json = ? WHERE endpoint = ?").run(
        JSON.stringify({ ...validPushPreference.subscription, keys: {} }),
        `${validPushPreference.endpoint}-keys`,
      );
      db.prepare("UPDATE push_subscriptions SET timezone = ? WHERE endpoint = ?").run(
        "Bad/Zone",
        `${validPushPreference.endpoint}-timezone`,
      );
      db.prepare("UPDATE push_subscriptions SET subscription_json = ? WHERE endpoint = ?").run(
        JSON.stringify(validPushPreference.subscription),
        `${validPushPreference.endpoint}-endpoint`,
      );
      expect(getPushSubscriptions(db).map((row) => row.endpoint)).toEqual([`${validPushPreference.endpoint}-good`]);
    } finally {
      db.close();
    }
  });
});
