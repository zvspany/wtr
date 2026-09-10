# Repository Review — 2026-09-10

## Baseline

The workspace was an existing clean clone of `https://git.zvcloud.net/zv/wtr.git`; no user changes were present or removed. Local HEAD and remote `main` both resolved to `d909b97790d208c0b6dc1e20b8da820a89350dee`. The public [Gitea run #35](https://git.zvcloud.net/zv/wtr/actions/runs/35) showed Failure for that commit. The Actions API returned `401`; the public HTML supplied the status. No remote push, tag or release was performed.

The system had Node 26 but no npm. Verification used the official Node 22.23.2 archive in `/tmp`, checked against Node's published SHA-256 sums, matching the CI Node 22 major. The lockfile was present, so installation used `npm ci`.

| Baseline check         | Result                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `npm ci`               | Passed                                                                                                             |
| `npm run format:check` | Failed in `docs/api.md`, `docs/data-sources.md`, `docs/weather-logic.md`; README was already formatted             |
| `npm run lint`         | Passed                                                                                                             |
| `npm run typecheck`    | Passed                                                                                                             |
| `npm test`             | 126 tests in 23 files passed                                                                                       |
| `npm run build`        | Sandbox could not fetch Inter from Google Fonts; passed when rerun with network access                             |
| `npm audit --omit=dev` | Sandbox DNS failure; network-enabled audit found 6 vulnerable production packages (1 critical, 3 high, 2 moderate) |

## Changes justified by risk and verification

| Priority / area                        | Concrete risk addressed                                                                                                                                                                                    | Evidence                                                                                                                                                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0: subscription boundary              | Invalid timezone could abort the whole brief job; arbitrary endpoints could direct server-side push requests to untrusted hosts; malformed keys, coordinates, types and unbounded body size reached SQLite | Subscription route tests cover valid persistence, invalid IANA names, invalid P-256 points, base64url keys, URLs, types, ranges, JSON and streamed/header body limits                                                                              |
| P0: failure isolation                  | Calendar conversion/deduplication outside a per-subscription catch and malformed stored records could prevent other devices receiving notifications                                                        | Both brief endpoint tests continue after invalid timezone, malformed subscription and expired provider endpoint; SQLite tests skip corrupt JSON/keys/timezones; scheduler tests cover synchronous failure and concurrent progress                  |
| P1: wind DoS                           | Area/stride combinations admitted huge native grids; encoded/disk caches used entry counts; a singleton bypassed the raw byte cache budget; parallel requests had no admission cap                         | Wind query tests reject extreme bounds/stride/time/duplicate parameters and accept real native tile requests; cache tests cover byte eviction, oversized entries, bounded decompression, coalescing and release of concurrency slots after failure |
| P1: production dependencies            | Next.js, sharp, PostCSS, nanoid, colord and baseline-browser-mapping advisories                                                                                                                            | Final production audit reports 0 vulnerabilities; clean `npm ci`, native sharp encoding and production build pass; CI now runs the same production audit                                                                                           |
| P2: red formatting gate                | Markdown table formatting failed the formatter                                                                                                                                                             | Corrected the three failing documents; README and all changed documentation pass Prettier                                                                                                                                                          |
| P2: public proxy / operations          | Loose station-ID/coordinate parsing, missing upstream deadlines, unbounded request rate and error details exposing request context                                                                         | Public API tests verify paths, empty coordinates, no-products handling, deadlines, rate windows/cardinality, safe errors and body timeout; real HTTP checks verify 400/404/401 and security headers                                                |
| P2: global hero                        | The browser smoke test exposed an IMGW Hybrid loading label and a clear-weather description/icon for London before model data arrived                                                                      | Two server-rendered component regressions cover loading and unavailable states; the final browser check verifies Open-Meteo labels and real global current/forecast data                                                                           |
| P2: local calendar / test notification | Tomorrow's date could shift twice in extreme timezones; devices with only global briefs enabled could not send a test notification                                                                         | Tests cover calendar advancement in UTC+14, UTC−11 and Warsaw, schedule validation and brief-only notification eligibility                                                                                                                         |
| P3: release operations                 | Documentation implied external cron made local SQLite suitable for Vercel and suggested unsafe live-file backups; retention and licensing/release status were unclear                                      | Reviewed against SQLite/Vercel documentation; added retention/limits guide, corrected English/Polish operation docs, pending license proposal and release checklist; no historical user records deleted                                            |

## Large-file assessment

- `weather-map-page.tsx`: already delegates model/layer definitions and data fetching. No mechanical split was warranted for this security work.
- `settings-page.tsx`: existing notification API helpers remain in place; validation belongs on the server, so no UI rewrite was needed.
- `weather-map-canvas.tsx`: inspected imperative Leaflet rendering and popup creation, which uses `textContent`; no unrelated renderer rewrite.
- `i18n.tsx`: dictionary/provider structure retained; the hero correction reuses existing Polish and English strings.
- `server-wind-field.ts`: extracted only reusable, tested validation and byte-cache policy; retained source decoding and stable native chunk behavior.

## Final verification

| Command / check                                                           | Result                                                                                                                                                                                                  |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci` with the updated lockfile                                        | Passed                                                                                                                                                                                                  |
| `npm run format:check`                                                    | Passed                                                                                                                                                                                                  |
| `npm run lint`                                                            | Passed                                                                                                                                                                                                  |
| `npm run typecheck`                                                       | Passed                                                                                                                                                                                                  |
| `npm test`                                                                | 211 tests in 32 files passed (85 additional regressions)                                                                                                                                                |
| `npm run build`                                                           | Passed on Next.js 16.3.4, including production type checking and page generation                                                                                                                        |
| `npm audit --omit=dev`                                                    | Passed: 0 vulnerabilities                                                                                                                                                                               |
| `git diff --check`                                                        | Passed                                                                                                                                                                                                  |
| Native sharp PNG encoding                                                 | Passed                                                                                                                                                                                                  |
| `npm run start -- --hostname 127.0.0.1 --port 3100`                       | Passed with an isolated `/tmp` database/cache configuration                                                                                                                                             |
| HTTP smoke checks                                                         | Main views, OpenAPI, manifest and service worker return 200; invalid wind requests return 400, invalid IMGW path 404, unauthenticated cron 401; security headers present and `X-Powered-By` absent      |
| Headless Brave smoke using the installed browser and temporary CDP script | Mobile location search → London global dashboard with real Open-Meteo conditions and forecast → forecast dialog → Escape → settings; mobile/desktop overflow checks and uncaught-exception check passed |

No required command remains blocked. Network restrictions initially affected audit/build, socket restrictions affected the local server, and Git metadata was read-only inside the sandbox; authorized reruns resolved those environmental restrictions. `npm audit fix` itself failed inside npm (`edgesOut`); explicit package/override updates plus a clean install replaced that failed approach. `next-env.d.ts` was regenerated by Next.js and excluded from the change.

The browser smoke was a one-off check against real public data, not a committed Playwright suite. No browser dependency was added. Tests use isolated fixtures only at test boundaries; production weather sources are unchanged.

## Remaining release decisions and operational limits

- The remote CI result remains the pre-change run until an explicitly authorized push triggers a new run; local passing checks do not prove remote CI is green.
- No project license, remote tags or releases existed at review time. The owner must choose the license and release version. `CHANGELOG.md` contains an Unreleased draft.
- Production audit is clean; the install also reports development-tool advisories, which are outside `--omit=dev` and remain a separate release review item.
- Live Web Push delivery to real devices, installed-PWA upgrade flows, backup restoration and load tests on the deployment host were not performed. They require device/deployment setup and are explicit release checklist items.
- Public rate limits are per process; shared ingress limits, persistent single-host SQLite, one worker, retention/backup policy and monitoring remain operator responsibilities. Subscription URLs remain capability secrets rather than account-authenticated resources. Cache budgets do not bound all transient upstream metadata/decompression memory.

See [security and release readiness](security-and-release.md) for exact limits, deployment constraints and the checklist.

## Changed files

- `.env.example`
- `.gitea/workflows/ci.yml`
- `AGENTS.md`
- `CHANGELOG.md`
- `README.md`
- `app/api/imgw-current/route.ts`
- `app/api/imgw/[...path]/route.ts`
- `app/api/map/lightning/route.ts`
- `app/api/map/radar/route.ts`
- `app/api/map/satellite/route.ts`
- `app/api/map/temperature/point/route.ts`
- `app/api/map/temperature/route.ts`
- `app/api/map/wind/field/route.ts`
- `app/api/map/wind/route.ts`
- `app/api/notifications/check/route.ts`
- `app/api/notifications/daily-brief/route.ts`
- `app/api/notifications/status/route.ts`
- `app/api/notifications/subscriptions/route.ts`
- `app/api/notifications/test/route.ts`
- `app/api/notifications/tomorrow-brief/route.ts`
- `components/dashboard/dashboard-page.tsx`
- `components/weather/weather-hero.tsx`
- `docs/api.md`
- `docs/data-sources.md`
- `docs/deployment.md`
- `docs/notifications.md`
- `docs/pl/deployment.md`
- `docs/pl/notifications.md`
- `docs/repository-review.md`
- `docs/security-and-release.md`
- `docs/weather-logic.md`
- `lib/byte-lru-cache.ts`
- `lib/notification-diagnostics.ts`
- `lib/notification-time.ts`
- `lib/push-store.ts`
- `lib/push-validation.ts`
- `lib/rate-limit.ts`
- `lib/request-validation.ts`
- `lib/server-current-weather.ts`
- `lib/server-errors.ts`
- `lib/server-locations.ts`
- `lib/server-warning-areas.ts`
- `lib/server-warnings.ts`
- `lib/server-wind-cache.ts`
- `lib/server-wind-field.ts`
- `lib/wind-request-validation.ts`
- `next.config.ts`
- `package-lock.json`
- `package.json`
- `proxy.ts`
- `scripts/notification-worker-scheduler.mjs`
- `scripts/notification-worker.mjs`
- `tests/fixtures/push-subscription.ts`
- `tests/notification-delivery.test.ts`
- `tests/notification-test-route.test.ts`
- `tests/notification-time.test.ts`
- `tests/notification-worker.test.mjs`
- `tests/public-api-security.test.ts`
- `tests/push-store-validation.test.ts`
- `tests/push-subscriptions-route.test.ts`
- `tests/server-current-weather.test.ts`
- `tests/weather-hero-source.test.ts`
- `tests/wind-cache.test.ts`
- `tests/wind-security.test.ts`
