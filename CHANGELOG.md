# Changelog

## Unreleased

### Security

- Validate and size-limit Web Push requests, restrict push destinations, and isolate invalid subscriptions and delivery failures.
- Bound wind query work, decoded grids, upstream response sizes, cache bytes and concurrent field loads.
- Update vulnerable production dependencies and add a production audit gate to Gitea Actions.
- Add public API rate limiting, upstream deadlines, safe error reporting and baseline security headers.

### Fixed

- Keep Open-Meteo source labels while global current conditions load or fail; do not describe missing global data as clear weather.

- Correct local-calendar advancement for tomorrow-brief deduplication in extreme timezones.
- Restore documentation formatting checks.

### Operations

- Document SQLite retention and backup requirements, serverless restrictions, ingress limits and pending licensing/release decisions.
- Add regression coverage for subscription validation, partial notification failure, public proxies and wind resource budgets.
