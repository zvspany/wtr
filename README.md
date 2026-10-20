# wtr.

English | [Polski](README.pl.md)

`wtr.` is a mobile-first weather PWA with a full-featured mode for Poland and global model forecasts powered by Open-Meteo.

The app presents current IMGW Hybrid analysis for Poland, Open-Meteo modelled current conditions outside Poland, hourly and 7-day forecasts, IMGW warnings for Poland, hydrological data, and deterministic weather briefs without using an external AI model.

## Key Features

- Current conditions: IMGW Hybrid in Poland and Open-Meteo modelled current conditions elsewhere.
- 7-day model forecast: IMGW ALARO for Poland, with Open-Meteo as the global provider and fallback.
- Global place search and optional GPS location selection.
- Spatially resolved IMGW warnings for points in Poland: weather warnings by county geometry and TERYT code, and hydrological warnings by geometry and catchment code.
- Interactive map of current IMGW observations, ICON/ALARO/GFS model temperature, animated ICON-EU/GFS wind, radar, Meteosat satellite imagery, PERUN lightning, and weather and hydrological warnings.
- Web Push notifications for new warnings, a morning daily brief, and an evening brief for tomorrow.
- Dashboard, detailed daily forecast, warnings, hydrology, station, and settings views.
- Daily forecast details include sunrise/sunset and Open-Meteo daily mean relative humidity and sea-level pressure. Pressure follows the selected unit; unavailable values are shown as `—`.
- A Sun card for each forecast day shows sunrise/sunset, photographic light windows, day length, annual comparisons and the first hourly UV maximum from Open-Meteo. Live day progress uses the location's time zone and appears only for today. Light windows and annual comparisons are astronomical estimates, independent of cloud cover; see [solar data and conventions](docs/data-sources.md#sun-card).
- A Moon card below it shows the phase, illuminated fraction, age and cycle progress, Earth–Moon distance, tropical zodiac sector, upcoming phases and worldwide eclipses. Astronomy Engine calculates ephemerides on the server without an external provider or API key; today refreshes every five minutes, other dates use local noon. Eclipse visibility is not a local forecast. See [lunar calculations and limits](docs/data-sources.md#moon-card).
- In Poland, today's details also show observed cloud-base ranges and low/middle/high cloud types from Polish SYNOP reports distributed by NOAA/NWS, with expandable explanations, station distance and observation time. Only manual reports within six hours and 150 km are used; missing observations remain unavailable. See [cloud observation sources and limits](docs/data-sources.md#station-cloud-observations).
- PWA with a manifest, custom service worker, and basic offline fallback.
- Polish and English interface.

### Nearby precipitation

For Polish locations, the main weather card checks the latest IMGW SRI radar image for nearby precipitation, independently of radar-section visibility. Settings offers radii of 5, 10, 20 (default), 30 and 50 km, saved on this device and displayed using the selected distance unit. The notice links to the SRI map and shows the image time in Europe/Warsaw.

The browser analyses native EPSG:3857 pixels fetched through the restricted `/api/map/radar/image` PNG proxy, sharing radar metadata through TanStack Query. Detection requires at least three edge-connected pixels at or above 0.18 mm/h within the selected radius; isolated echoes are ignored. Distance to the closest qualifying pixel is approximate; within 2 km the notice says precipitation is in the local area. Images expire after 15 minutes from their observation time, including cached images. Missing coverage and unrecognised pixels do not establish absence of precipitation: when no qualifying echo is found in an incomplete area, the notice reports unavailable data. Positive detections remain usable even if another part of the search area is incomplete.

This is a threshold-based interpretation of a radar image, not an official warning, precipitation-type classifier, arrival-time forecast or push notification. Light echoes and very small cells may be omitted; the fixed pixel filter depends on the native image resolution. Source data for the existing current-weather card and its animations remains unchanged.

### Appearance and theme maintenance

Settings offers Classic, Sand, Sage, Graphite, Clay, Ink, Heather and Mono palettes, each with Light, Dark and System display modes. Mono uses a pure white light background and pure black dark background with neutral greys and a black/white accent; weather colours retain their meaning. On phones, the palette picker is collapsed to the current selection and opens a scrollable list; selecting a palette or pressing Escape closes it and restores focus. Larger screens show compact rows in two columns, with an unmatched final option spanning both columns. System mode follows the device preference on every screen. Existing `wtr:theme` light/dark selections are preserved; `system` (also the fallback for missing or invalid values) follows the OS. The palette is saved separately as `wtr:palette`; missing or removed palettes fall back to Classic. If browser storage is blocked, changes still work for the current session.

`lib/theme.ts` is the single palette registry. To add a theme, append a stable `id`, PL/EN name and description keys from `lib/i18n.tsx`, and both `light` and `dark` surface/text/accent token sets to `THEME_PALETTES`. Edit those token sets to adjust an existing palette. Tailwind generates CSS variables from the registry; settings previews, pre-hydration initialisation and browser theme colours use the same data. No selector changes or extra CSS blocks are needed. Shared warning, temperature and chart colours retain their weather meaning. Check text/focus contrast and charts in both modes when adding palettes.

The custom-theme editor saves one device-local palette with separate background, card and accent HEX colours for light and dark modes. Start from any built-in palette, preview without applying, then save and apply; the saved Custom tile can be selected, edited or removed. Text, borders and additional surfaces are derived automatically. The editor rejects malformed colours and combinations below 4.5:1 for primary/accent text on the generated surfaces. Shared weather colours are not editable. Settings uses `wtr:custom-theme` (version 1, maximum 2,048 characters); invalid or missing custom data falls back to Classic. Changes follow system mode, synchronize across tabs and survive reloads. Failed writes are reported as session-only application.

`lib/custom-theme.ts` owns validation and derivation. Its self-contained `createCustomThemeTools` factory is also serialized into the startup script, keeping pre-hydration colours and validation aligned with the editor. Keep it free of runtime imports and module-scope dependencies; theme tests exercise the serialized form as well as runtime use.

The PWA manifest retains a static Classic dark launch colour because it cannot read device-local preferences. Once the page loads, its browser theme colour follows the selected palette and resolved mode. Service-worker installation and user-confirmed updates are unchanged.

## Stack

- Next.js App Router, React, TypeScript
- Tailwind CSS
- TanStack Query
- Zustand
- Framer Motion
- Recharts
- Leaflet
- Lucide React
- `web-push`
- SQLite through `better-sqlite3` for persistent Web Push subscription storage
- custom service worker and PWA manifest

## Quick Start

Node.js 20.9 or newer is required.

```bash
npm install
npm run dev
```

The app will be available at `http://localhost:3000`.

## Configuration

No API keys are required to run the core weather app. Public IMGW, Open-Meteo, and Nominatim data is fetched through Next.js route handlers.

Web Push notifications require these environment variables:

```bash
WEB_PUSH_VAPID_PUBLIC_KEY=
WEB_PUSH_VAPID_PRIVATE_KEY=
WEB_PUSH_VAPID_SUBJECT=mailto:admin@example.com
NOTIFICATIONS_CRON_SECRET=
WTR_APP_URL=http://127.0.0.1:3000
WTR_DATABASE_PATH=./data/wtr.sqlite
NOTIFICATIONS_WARNING_INTERVAL_MINUTES=5
NOTIFICATIONS_BRIEF_INTERVAL_MINUTES=5
NOTIFICATIONS_MORNING_BRIEF_TIME=07:00
NOTIFICATIONS_TOMORROW_BRIEF_TIME=18:00
```

See [.env.example](.env.example) for an example.

## Commands

| Command                        | Description                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------- |
| `npm run dev`                  | Starts the Next.js development server.                                                      |
| `npm run lint`                 | Runs ESLint.                                                                                |
| `npm run format`               | Formats supported files with Prettier.                                                      |
| `npm run format:check`         | Checks Prettier formatting without writing changes.                                         |
| `npm run test`                 | Runs weather-logic unit tests with Vitest.                                                  |
| `npm run test:watch`           | Runs Vitest in watch mode.                                                                  |
| `npm run typecheck`            | Runs `tsc --noEmit`.                                                                        |
| `npm run build`                | Creates a production build and runs the TypeScript checks performed by Next.js.             |
| `npm run start`                | Starts the built application.                                                               |
| `npm run notifications:worker` | Starts the self-hosted notification worker. A running Next.js application is also required. |

Unit tests use Vitest and cover core weather logic, including briefs, units, forecast icons, and warning-to-region matching. Formatting is handled by Prettier.

## CI

The repository uses Gitea Actions. The workflow is located at [.gitea/workflows/ci.yml](.gitea/workflows/ci.yml) and runs on pushes to `main` and on pull requests.

The pipeline runs on `ubuntu-latest`, installs dependencies with `npm ci`, and then runs:

- `npm run lint`,
- `npm run format:check`,
- `npm run typecheck`,
- `npm run test`,
- `npm run build`.

The Gitea instance must have an Actions runner compatible with the `ubuntu-latest` label.

CI is the final quality gate after a push. Choose local checks in proportion to the risk of a change: documentation normally needs only a diff review, small UI changes do not routinely require a build, and the full `lint`, `typecheck`, and `build` set is reserved for high-risk changes.

## Project Structure

```text
app/          routing, layout, route handlers, and pages
components/   view, UI, state, forecast, hydrology, and warning components
hooks/        TanStack Query hooks
lib/          fetchers, data normalization, Web Push, i18n, store, and helpers
types/        IMGW, forecast, location, and notification data types
public/       manifest, service worker, and PWA icons
scripts/      self-hosted notification worker
docs/         detailed technical documentation
```

## Documentation

- Public OpenAPI document for Open WebUI: [`https://wtr.zvcloud.net/openapi.json`](https://wtr.zvcloud.net/openapi.json)
- [Architecture and data flow](docs/architecture.md)
- [Internal API endpoints](docs/api.md)
- [Data sources and caching](docs/data-sources.md)
- [Weather logic and fallbacks](docs/weather-logic.md)
- [Web Push notifications](docs/notifications.md)
- [Deployment and operation](docs/deployment.md)
- [Security, retention and release checklist](docs/security-and-release.md)
- [Release notes](CHANGELOG.md)
- [Repository review and verification](docs/repository-review.md)

## Status and Limitations

- `lib/push-store.ts` stores Web Push subscriptions and delivery history in local SQLite. Notifications require persistent self-hosted storage and one scheduler; external cron alone does not make SQLite durable on Vercel. Use SQLite online backups and define retention for subscriptions, history and backups.
- Public APIs have per-process rate budgets; configure shared ingress limits for replicas/serverless. Push bodies are capped at 16 KiB and wind work/cache sizes are bounded. See the security guide for exact limits and trusted IP header configuration.
- Production dependencies are checked by `npm audit --omit=dev` in CI. Next.js and its ESLint configuration use patched 16.3.8 releases; overrides enforce sharp >=0.35.5 and source-map-js >=1.2.2 alongside the existing dependency fixes. Review overrides when upstream packages adopt the fixes; see the [dependency policy and advisory analysis](docs/security-and-release.md#dependency-policy). Project licensing is pending an owner decision; the security guide contains a proposal, not a license grant.
- Official weather warnings and hydrological data are available only for Poland through IMGW. Outside Poland, the app provides Open-Meteo model forecasts and briefs without official alerts.
- The IMGW Hybrid endpoint used by the dashboard belongs to the public `meteo.imgw.pl` frontend and is not part of the stable documentation for `danepubliczne.imgw.pl`.
- The public IMGW API may return `404` with `No products were found` for empty warning lists; the app treats this as no warnings.
- A forecast is model output, not an IMGW observation. Current observations, modelled current conditions, and forecasts are kept distinct in the UI.
