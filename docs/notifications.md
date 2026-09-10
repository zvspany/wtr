# Web Push Notifications

English | [Polski](pl/notifications.md)

Notifications include:

- new IMGW weather warnings for Poland,
- a morning daily brief,
- an evening forecast brief for tomorrow,
- a test notification sent from `/settings`.

Users configure notifications in `/settings`.

## Requirements

VAPID keys are required to send Web Push notifications:

```bash
WEB_PUSH_VAPID_PUBLIC_KEY=
WEB_PUSH_VAPID_PRIVATE_KEY=
WEB_PUSH_VAPID_SUBJECT=mailto:admin@example.com
```

Generate the keys with:

```bash
npx web-push generate-vapid-keys
```

Scheduled endpoints also require a cron secret in production:

```bash
NOTIFICATIONS_CRON_SECRET=
```

Web Push subscriptions and delivery history are stored in SQLite:

```bash
WTR_DATABASE_PATH=./data/wtr.sqlite
```

When the variable is unset, the app uses `./data/wtr.sqlite` relative to the project directory.

## Subscription Preferences

A Web Push subscription stores:

- the browser subscription endpoint,
- the `PL` or `GLOBAL` weather region,
- the province used for official IMGW warnings in Poland,
- the interface language,
- whether warnings are enabled,
- whether the morning brief is enabled,
- whether the brief for tomorrow is enabled,
- the location coordinates and name,
- the TERYT county resolved spatially for location mode,
- the presentation units selected for server-generated briefs: temperature, wind, precipitation, pressure, and distance.

In location mode, the worker resolves the county directly from the coordinates and official IMGW geometry, then filters warnings by TERYT. Manual province mode remains explicitly province-wide. The morning and evening briefs use the same geometry.

For `GLOBAL` subscriptions, official IMGW warnings are disabled, `province` may be empty, and notifications may include morning and tomorrow briefs based on the Open-Meteo model forecast.

## Self-Hosted Worker

The notification worker runs separately from the app:

```bash
npm run notifications:worker
```

It requires a running Next.js application. By default, it calls:

```bash
http://127.0.0.1:3000
```

When the application uses another address or port, set:

```bash
WTR_APP_URL=http://127.0.0.1:4000
```

The worker loads `.env` and `.env.local`. Variables set directly in the shell take precedence.

## Schedule

Default configuration:

```bash
NOTIFICATIONS_WARNING_INTERVAL_MINUTES=5
NOTIFICATIONS_BRIEF_INTERVAL_MINUTES=5
NOTIFICATIONS_MORNING_BRIEF_TIME=07:00
NOTIFICATIONS_TOMORROW_BRIEF_TIME=18:00
```

The worker:

- records a heartbeat every minute for diagnostics in `/settings`,
- checks for new warnings every 5 minutes,
- polls the brief endpoints every 5 minutes,
- lets `/api/notifications/daily-brief` send after 07:00 in the local time stored with the subscription,
- lets `/api/notifications/tomorrow-brief` send after 18:00 in the local time stored with the subscription,
- runs due tasks concurrently, so a slow IMGW warning check does not block either brief,
- limits each endpoint call and retries unsent briefs on subsequent passes.

Scheduled endpoints do not run on their own without the worker or an external cron service.

The brief endpoints return JSON diagnostics with `subscriptions`, `eligibleSubscriptions`, `sent`, `skipped`, `failed`, and `skippedReasons`. The most relevant schedule-related reasons are:

- `disabled` - the subscription exists, but that brief is not enabled in the server-side state,
- `missingLocation` - the brief is enabled, but the subscription has no coordinates,
- `beforeTime` - the subscription's local time is earlier than the configured delivery time,
- `alreadySent` - a brief for that local date has already been marked as sent,
- `noBrief` - the forecast could not produce brief content.

## Diagnostics

SQLite stores one worker heartbeat plus the last attempt, success, failure, and result for each scheduled task. It does not create an unbounded execution log.

In `/settings`, a device can read:

- whether the worker heartbeat is no more than 2 minutes old,
- the time of the latest successful warning check,
- the latest morning and evening briefs sent to that device's Web Push endpoint.

`/api/notifications/status` requires an existing subscription endpoint and does not return the history of other devices.

## External Cron

When `npm run notifications:worker` is not used, an external cron service should call:

```text
POST /api/notifications/heartbeat
GET /api/notifications/check
GET /api/notifications/daily-brief
GET /api/notifications/tomorrow-brief
```

In production, include either header:

```http
Authorization: Bearer <NOTIFICATIONS_CRON_SECRET>
x-cron-secret: <NOTIFICATIONS_CRON_SECRET>
```

## Platforms

- iOS/iPadOS requires installing the PWA on the Home Screen and opening it from its icon.
- Android and desktop are not blocked by a `standalone` requirement when the browser supports Web Push.
- GPS and notifications require a secure HTTPS context, except for cases such as `localhost`.

## Limitations

`lib/push-store.ts` stores subscriptions and delivery history in local SQLite through `better-sqlite3`. Data survives a process restart when the file selected by `WTR_DATABASE_PATH` is in persistent storage. Use SQLite online backup for a consistent live snapshot, or stop the app and worker before copying database/WAL files. Live file copies taken independently are not reliable backups.

The test notification is sent to the specific subscription endpoint provided by `/settings`; it is not broadcast to every device.

Subscriptions have no inactivity TTL and brief history has no automatic age-based pruning. Deletion cascades to delivery history; backup expiry is an operator responsibility. See [security and retention](security-and-release.md) for validation limits, push destination support, deployment constraints and the complete retention table.
