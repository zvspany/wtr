# Deployment and Operation

English | [Polski](pl/deployment.md)

## Local Development

Node.js 20.9 or newer is required.

```bash
npm install
npm run dev
```

Default local address:

```text
http://localhost:3000
```

## Production Build

```bash
npm run build
npm run start
```

`npm run build` runs the Next.js build and the TypeScript checks performed by Next.js.

## Self-Hosting with the Notification Worker

The notification worker must run alongside the application:

```bash
npm run start
npm run notifications:worker
```

If the app runs on another port, set `WTR_APP_URL`:

```bash
WTR_APP_URL=http://127.0.0.1:4000 npm run notifications:worker
```

The worker loads `.env` and `.env.local` itself, while variables set in the shell take precedence.

## Vercel

1. Publish the repository through a Git service.
2. Import the project into Vercel as a Next.js application.
3. Do not add weather-data API keys: the public IMGW, Open-Meteo, and Nominatim endpoints require none in the current integration.
4. Deploy with the standard `npm run build` command.

The IMGW proxy is implemented as a Next.js route handler and is compatible with Vercel hosting.

The local SQLite notification backend requires persistent self-hosted storage. Vercel does not provide a durable shared local SQLite file; `/tmp` is not a substitute. External cron is necessary for scheduling on serverless hosting but does not solve storage. Keep notifications on a persistent host or implement a shared durable database backend before enabling them on Vercel.

## Environment Variables

```bash
WEB_PUSH_VAPID_PUBLIC_KEY=
WEB_PUSH_VAPID_PRIVATE_KEY=
WEB_PUSH_VAPID_SUBJECT=mailto:admin@example.com
NOTIFICATIONS_CRON_SECRET=
WTR_APP_URL=http://127.0.0.1:3000
WTR_DATABASE_PATH=./data/wtr.sqlite
WTR_WIND_CACHE_PATH=./data/wind-cache
WTR_WIND_BYTE_CACHE_MB=96
NOTIFICATIONS_WARNING_INTERVAL_MINUTES=5
NOTIFICATIONS_MORNING_BRIEF_TIME=07:00
NOTIFICATIONS_TOMORROW_BRIEF_TIME=18:00
```

Web Push variables are not required for normal use of the weather app. They are needed only for notifications.

`WTR_DATABASE_PATH` points to the SQLite file containing Web Push subscriptions and delivery history. When self-hosting, set it to a persistent directory such as `/home/admin/wtr-data/wtr.sqlite` if the project directory is replaced during deployment.

`WTR_WIND_CACHE_PATH` is an optional directory for the compressed ICON-EU and GFS field cache. It may point to persistent storage when self-hosting. On platforms with ephemeral or read-only filesystems, the app continues to use its memory and HTTP caches.

`WTR_WIND_BYTE_CACHE_MB` limits the in-memory cache of raw ICON-EU ranges. The default `96` MiB reduces repeated chunk transfers when panning the map or changing forecast time. A lower value can be used on low-memory systems at the cost of more upstream reads.

## Quality

The repository uses Gitea Actions as the final quality gate after a push. Local verification should be proportional to the risk of the change:

- documentation, copy, and comments: review the diff and optionally run `git diff --check`,
- small visual changes: no routine build; run `npm run lint` only when syntax or lint-rule breakage is plausible,
- logic, hook, type, parser, and weather-data changes: run `npm run typecheck`, plus `npm run lint` for TS/TSX; add `npm run test` when covered logic changes,
- Next.js routing, configuration, dependencies, `package-lock`, PWA/service worker, API/server code, build configuration, and environment handling: run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test`, and `npm run build`.

Unit tests use Vitest (`npm run test`) and cover core weather logic. Prettier handles formatting (`npm run format` and `npm run format:check`).

## Dependency Security and Release Readiness

Production dependencies are checked in CI with `npm audit --omit=dev`. See [security, retention and release readiness](security-and-release.md) for current versions, API/cache budgets, trusted ingress configuration, retention and the release checklist.
