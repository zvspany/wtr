# Security and Release Readiness

## Public API limits

`proxy.ts` applies fixed one-minute budgets per Node.js process: 120 public notification requests, 600 wind requests, and 1,200 other API requests. Exceeded budgets return `429`, `Retry-After: 60`, and `Cache-Control: no-store`. Scheduled notification endpoints use their existing cron authorization instead of these public budgets.

By default, no client IP header is trusted. If a reverse proxy **overwrites** a single-IP header and direct access to the application port is blocked, set `WTR_RATE_LIMIT_IP_HEADER` to that header (for example, `x-real-ip`). Additional per-IP budgets are 20 notification, 180 wind, and 120 other API requests per minute. Missing/invalid configured IP headers are rejected. Do not point this setting at an untrusted, client-controlled header or a comma-separated forwarding chain. IPs are hashed in bounded process memory and are not logged or persisted.

These limits are a single-process backstop. Multiple replicas and serverless instances have independent counters, and restarting a process clears them. Enforce shared limits at your ingress/WAF for a public deployment. Configure an ingress body limit of 16 KiB for public notification POST/DELETE requests, a body-read timeout, connection limits, and restricted outbound access. The application also checks the actual streamed body size (16 KiB), with a five-second body deadline; it does not trust `Content-Length` alone. Malformed data returns `400`, oversized bodies `413`, and body timeouts `408`.

## Push subscription boundary

Subscriptions require an HTTPS endpoint on FCM, Mozilla Autopush, Apple Push, or Windows Push. URL credentials, fragments, nonstandard ports, arbitrary hosts and literal IP destinations are rejected. Supporting a different push service requires a reviewed allowlist change in `lib/push-validation.ts`. Apple subdomains follow [Apple's documented push destination policy](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers).

The server validates the P-256 public key (including curve membership), 16-byte authentication secret, base64url encoding, optional expiration, IANA timezone, coordinate ranges/pairing, string lengths, enum values and boolean types before writing SQLite. Omitted optional preferences retain existing defaults; an omitted timezone retains the existing Europe/Warsaw fallback. Invalid legacy JSON, mismatched endpoints, malformed push keys and invalid stored timezones are skipped. Subscription processing and worker jobs isolate partial failures. Expired push endpoints (`404`/`410`) are removed during delivery.

The subscription endpoint remains a capability: knowledge of its complete URL authorizes updating/deleting it and reading its device diagnostics. It must be treated as a secret. There is no account-based ownership layer. Do not log request bodies, subscription URLs, push keys, coordinates, or cron authorization headers at the ingress.

## Wind resource budgets

- ICON-EU accepts areas up to 40,000 native grid points (the map continues to request native 219 × 153 chunks), integer stride 1–16, and at most 40,000 output points. A wider view is assembled from the existing stable tile requests.
- GFS accepts up to 100,000 source points and automatically downsamples to at most 40,000 output points. Caller-specified GFS stride/resolution is rejected.
- Both models limit bounds to 55° latitude × 90° longitude, validate finite coordinates and hourly UTC timestamps, reject runs older than seven days or more than one hour in the future, and limit forecast leads to 120 hours. GFS uses six-hour runs and three-hour forecast steps.
- Point limits are checked before cache access, native reads, decoding and output allocation. GFS responses are capped at 4 MiB and catalog text at 2 MiB. Requests use abort deadlines; catalog lookups are coalesced, and at most eight distinct field loads are in flight per process. Excess loads return `503`.
- Encoded fields are limited to 512 KiB each, with a 32 MiB memory budget and a maximum of 192 entries. The compressed disk cache is limited to 128 MiB / 512 entries and pruned after serialized writes. A write can temporarily exceed the disk budget by one bounded entry. Disk reads have compressed and decompressed byte limits. Cache I/O failures leave the application operational.
- Raw ICON byte caching defaults to 96 MiB (`WTR_WIND_BYTE_CACHE_MB`, capped at 256 MiB) and 4,096 entries. Oversized individual entries are not retained. Icechunk's internal manifest cache is separately limited to two entries; upstream metadata and decompression can still require transient memory beyond the raw-byte budget. These are cache limits, not a maximum process RSS guarantee.

## SQLite, retention and deployment

The notification database requires a writable persistent local volume and a single host. WAL mode and foreign keys are enabled. Run one notification scheduler; multiple schedulers can race between delivery and recording the deduplication key. The design does not provide a distributed delivery lock or exactly-once delivery.

| Data                                  | Current retention                                                                            |
| ------------------------------------- | -------------------------------------------------------------------------------------------- |
| Subscriptions, location and push keys | Until explicit deletion or a provider `404`/`410`; there is no inactivity TTL                |
| Invalid legacy subscriptions          | Skipped on reads, retained until explicitly deleted                                          |
| Warning delivery history              | Pruned against current warning IDs during warning checks; also removed with the subscription |
| Morning/evening brief history         | Retained while the subscription exists; no automatic age-based pruning                       |
| Worker heartbeat / job diagnostics    | One heartbeat and the latest state for each of the three jobs                                |
| Wind disk cache                       | Up to 48 hours, subject to the byte/entry budgets; cleanup runs on writes                    |
| Browser preferences and PWA caches    | Kept on the user's device until cleared by the user or the service worker's cache lifecycle  |

Operators must set and disclose a retention policy for their deployment, monitor database size, and arrange reviewed maintenance for inactive records and brief history. This release does not silently delete historical user data. Restrict the database directory to the application account (for example, directory mode `0700`), keep it outside public assets, and encrypt/protect backups. Deletion cascades through notification history but does not retroactively remove data from existing backups; backup expiry belongs in the deployment retention policy.

For a consistent live backup, use [SQLite's online backup API](https://www.sqlite.org/backup.html)/CLI `.backup` command and test restoration. Alternatively stop both the app and worker, then copy the database and any remaining WAL files together. Independently copying a live database and WAL files is not a reliable backup procedure. Do not share a WAL database across hosts via network storage.

Vercel can serve weather routes, but the current local SQLite notification backend is **not a durable Vercel deployment**, consistent with [Vercel’s SQLite guidance](https://vercel.com/kb/guide/is-sqlite-supported-in-vercel). A writable `/tmp` database is ephemeral, isolated by instance, and can lose subscriptions/deduplication history. External cron alone does not solve storage. Keep notifications on a persistent self-hosted instance, or implement and test a durable shared database backend before enabling them on serverless hosting. In-memory wind caches and rate limits are also per instance; persistent wind disk caching is optional.

## Error reporting and headers

`lib/server-errors.ts` emits only fixed event names, validated HTTP status codes and timestamps, at most once per event per minute. It excludes raw messages, stacks, URLs and user data. Notification diagnostics store generic failure categories. Monitor `failed` counts in successful batch responses too: partial delivery failure does not make the whole batch fail. Worker output excludes upstream response bodies and configured application URLs.

Next.js removes `X-Powered-By` and sends `nosniff`, frame denial, a strict referrer policy, self-only geolocation with camera/microphone disabled, and a baseline CSP (`base-uri`, `object-src`, `frame-ancestors`). Production adds HSTS for the current host. This CSP does not restrict script sources; adding a nonce-based script policy requires separate PWA/Leaflet/Next.js compatibility work. Verify final headers at the TLS ingress, which may override them. HSTS assumes production is served over HTTPS.

## Dependency policy

Use the committed lockfile with `npm ci`. CI runs `npm audit --omit=dev` and fails on any reported production vulnerability. As checked on 2026-09-10, the production audit is clean after updating Next.js to 16.3.4, sharp to 0.35.4, PostCSS to 8.5.28 and nanoid to 3.3.18, plus colord and baseline-browser-mapping. Review `package.json` overrides when upstream packages adopt patched versions; do not remove them without reinstalling, auditing and building.

The [Next.js August security release](https://nextjs.org/blog/august-2026-security-release) addresses critical image-optimization and Windows-server issues. The [sharp advisory](https://github.com/lovell/sharp/security/advisories/GHSA-rgj7-g3m4-5g8c) identifies 0.35.4 as the patched release. Audit results are time-dependent, not a guarantee that no vulnerabilities exist. Development dependencies require their own audit review; the production gate deliberately excludes them.

## License proposal — owner decision pending

The repository has no project license and no recorded licensing preference was found. A proposal for review is MIT for the application code, subject to the owner's decision and a review of bundled assets and dependency/data-source notices. No license is applied by this proposal and no `LICENSE` file is added. Keep IMGW, Open-Meteo, OpenStreetMap, EUMETSAT and other required attribution independent of that decision.

## Release checklist

- [ ] The owner selects a project license and approves the final `LICENSE` text.
- [ ] `npm ci`, `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm audit --omit=dev` pass on the release commit.
- [ ] Gitea Actions is green on that exact commit after an explicitly authorized push.
- [ ] Review dependency overrides and separately triage development-tool advisories.
- [ ] Test location search → selected-place dashboard → forecast, map layers, settings persistence and keyboard navigation on mobile and desktop; preserve source attribution and unavailable-data states.
- [ ] Test Web Push on supported platforms using real disposable subscriptions, including expiry and partial provider outage; check morning/evening delivery in the selected timezone.
- [ ] Verify PWA installation and the existing user-confirmed update flow on an existing installation.
- [ ] Configure HTTPS, cron secret, persistent SQLite, one worker, trusted ingress rate limits/body limits and a tested backup/restore procedure.
- [ ] Publish the deployment retention policy and define backup expiry and database-size monitoring.
- [ ] Test configured headers and realistic wind memory/concurrency budgets on the target host.
- [ ] Review `CHANGELOG.md`, select the release version, create an annotated tag and publish release notes. No release/tag is created automatically by this review.

The project uses Vitest and does not install Playwright. A browser automation dependency and browser downloads are not added solely for this security repair. Route integration tests exercise the security boundaries; the user-facing and PWA checks above remain release checks, not claims of automated browser coverage.
