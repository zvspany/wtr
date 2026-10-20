# AGENTS.md

## Project

`wtr.` is a mobile weather PWA with a full-featured mode for Poland and global model forecasts. For Poland, it presents current IMGW Hybrid analysis, synoptic observations, hydrological data and warnings from public IMGW APIs, plus a model forecast combining IMGW ALARO with Open-Meteo. Outside Poland, it presents Open-Meteo modelled current conditions and forecasts without official IMGW warnings. Open-Meteo Geocoding provides global place search, while Nominatim/OpenStreetMap provides optional reverse geocoding after the user grants GPS permission.

Stack: Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query, Zustand, Framer Motion, Recharts, Leaflet, Lucide React, `web-push`, and SQLite through `better-sqlite3`. The PWA uses a manifest and a custom service worker.

Main directories:

- `app/` - routing, layout, global styles, and proxy route handlers.
- `components/` - weather, forecast, hydrology, warning, layout, UI, and screen-state components.
- `hooks/` - TanStack Query hooks.
- `lib/` - fetchers, data normalization, translations, helpers, Web Push, and the Zustand store.
- `types/` - IMGW, forecast, location, and notification data types.
- `public/` - manifest, service worker, and PWA icons.

## Commands

Node.js 20.9 or newer is required.

```bash
npm install
npm run dev
npm run lint
npm run format
npm run format:check
npm run test
npm run test:watch
npm run typecheck
npm run build
npm run start
npm run notifications:worker
npm audit --omit=dev
```

`npm run test` runs unit tests with Vitest, and `npm run test:watch` runs them in watch mode. `npm run format` and `npm run format:check` use Prettier. `npm run typecheck` runs `tsc --noEmit`, and `npm run build` runs a production Next.js build. `npm run notifications:worker` starts a separate Node process that periodically calls the Web Push endpoints when self-hosting; it loads `.env` and `.env.local`, but still requires a concurrently running `npm run start` process or a valid `WTR_APP_URL`. Do not describe or run nonexistent commands as part of the standard workflow.

## Code Conventions

- Use TypeScript consistently and use absolute `@/...` imports. Runtime imports in `lib/theme.ts` use relative paths because Tailwind's Node config loader also imports it and does not resolve `@/`.
- Name components and types in `PascalCase`, and functions and hooks in `camelCase`; hook names start with `use`.
- Keep routing in `app/`, functional components in the appropriate `components/` subdirectory, Query requests in `hooks/`, fetchers and normalization in `lib/`, and data types in `types/`.
- Add `"use client"` only when a component or module uses hooks, browser state, or interactions.
- Fetch external data through Next.js route handlers. Do not bypass the allowlist in `app/api/imgw/[...path]/route.ts`.
- Public `GET /openapi.json` describes only the five compact `app/api/ai/*` endpoints for LLM clients. The AI API transforms existing full data without its own weather engine; hourly forecasts are limited to 48 hours. Keep the schema and `operationId` values aligned with endpoint responses, and do not add notifications, cron jobs, maps, health checks, or raw IMGW endpoints.
- Treat IMGW as the source of current observations, hydrology, and warnings only for Poland. Outside Poland, use Open-Meteo as the model source for current conditions and forecasts. Do not generate fictional data, present a forecast as an IMGW observation, or present model signals as official alerts.
- A location has a `PL` or `GLOBAL` region. Prefer the capabilities and source metadata in `types/weather-region.ts` instead of scattering country-specific conditions throughout the UI.
- The dashboard hero uses the public Hybrid endpoint from the official IMGW portal through `app/api/imgw-current/route.ts`, with hourly `synop` as a fallback. External current-condition requests bypass the persistent Next.js Data Cache; short caching remains on the route-handler response and in the service worker. Hybrid includes 10-minute precipitation; do not present it as a station's accumulated precipitation.
- Select Hybrid data from the first complete analysis record returned for the location, preferring `Type_Ten_Minutes` and then `Type_Hour`. Require actual numeric values; do not treat `null` as a complete field or base selection on the browser clock. If a complete `Type_Ten_Minutes` record is more than 2 hours older than a complete `Type_Hour` record in the same response, use the newer `Type_Hour` record so stale Hybrid data does not overwrite the current fallback. If IMGW returns only local MERGE precipitation without complete parameters, preserve it as a partial local analysis and fill the other parameters with an explicit `synop` fallback.
- In the UI, separate local Hybrid analysis for the place coordinates from contextual information about the nearest observation station. Label the `synop` fallback explicitly; when the station is at least 30 km away, retain the warning that local conditions may differ.
- The forecast route handler fetches the full 7 days from Open-Meteo and, for `PL`, hourly IMGW ALARO data. During hours covered by ALARO, IMGW parameters take precedence; Open-Meteo supplies precipitation probability and the longer horizon, while ALARO failure leaves a working Open-Meteo fallback. For `GLOBAL`, do not query ALARO and use Open-Meteo with the local time zone. The dashboard shows a rule-based daily brief, the next 24 future hours, and charts for the full current day; the detailed day view uses every hour for the selected date. Determine the “Today” label from the date in the forecast time zone, not record position, and discard past days from cached responses.
- `synop.suma_opadu` is accumulated precipitation. Do not use it as a signal that it is raining now or to control the rain animation.
- Daily forecast details use Open-Meteo `relative_humidity_2m_mean` and `pressure_msl_mean` as daily means (`humidityMean` in %, `pressureMean` in hPa), including for Poland. Keep their source and sea-level pressure meaning explicit; honor pressure unit preferences and show missing values as unavailable.
- The Sun card uses Open-Meteo sunrise/sunset and hourly `uv_index` to expose daily `uvIndexMax` and its first peak time; zero-only UV has no peak time. Correct these solar timestamps using the response's fixed UTC offset and location IANA zone across DST. `lib/solar.ts` calculates approximate photographic windows and annual day lengths with NOAA/Meeus equations, without new external requests or dependencies. Keep these estimates distinct from cloud-dependent light quality, handle polar/missing events explicitly, and show live progress only for today's date in the location's zone.
- The Moon card uses server-side `astronomy-engine` 2.1.19 (MIT, no transitive dependencies) through `/api/astronomy/moon`; do not bundle the engine in the client. `lib/server-moon.ts` calculates current-day snapshots or local noon for other dates, exact phase events, geocentric illumination/distance, age since the previous new moon and actual lunation length. Keep eclipse dates/types explicitly worldwide, tropical zodiac sectors distinct from constellations, and the north-up phase disc schematic. Validate 1900–2099 local dates/IANA zones, handle DST calendar boundaries, and retain the bounded 256 KiB/64-entry five-minute cache and standard public API limits. This route is outside the compact AI OpenAPI.
- The Poland-only cloud card appears in today's day details via `/api/cloud-observations`. Decode manual Polish SYNOP collectives from NOAA/NWS using WMO 1600/0513/0515/0509, anchor dates to `Last-Modified`, and use the nearest located reporting station within 150 km and six hours. Keep station distance/time and NOAA attribution visible; expire observations in the UI, distinguish zero from unreported types, and never infer visibility, precipitation or forecasts from cloud-base height. Automatic h codes are excluded because sensor limits make them ambiguous. Fetch only fixed collective URLs with deadlines/byte limits and share one bounded, coalesced cache.
- Weather warnings contain county TERYT codes, while hydrological warnings contain catchment codes. Resolve the local area from coordinates and official geometries through `lib/warning-area-resolution.ts`; do not maintain manual county-name maps or filter warnings only by text descriptions.
- The warning map joins weather warnings to official county geometries by TERYT code and hydrological warnings to catchment geometries by `kod_zlewni`. Do not replace these areas with simplified province boundaries or geometry inferred from message text.
- IMGW HTTP `404` responses for warnings with JSON `{"status":false,"message":"No products were found"}` mean no products and must be normalized to an empty list, not a UI or worker error.
- Warning lists prioritize the local area and show weather warnings before hydrological warnings within each group. When a location has a resolved county TERYT code, filter weather warnings by that county; otherwise use a province fallback. Within each warning type, retain newest-first publication order.
- The dashboard compactly displays only active and upcoming weather warnings for the selected area. Filter them by `validTo` against browser time and remove expired messages automatically without a page reload.
- Generate the daily brief and tomorrow brief deterministically in `lib/weather-brief.ts` from the model forecast and, for `PL`, IMGW warnings. Do not treat them as AI model responses or require an OpenAI API key. The tomorrow brief uses the complete next forecast day and may mention thunderstorms from model codes even without an official IMGW warning.
- Define dashboard sections below the main weather card centrally in `lib/dashboard-sections.ts`; persist visibility and order in the store, and render the dashboard from the normalized order.
- Define weather-map layers centrally in `lib/weather-map.ts`, temperature models in `lib/weather-map-temperature.ts`, and wind models in `lib/weather-map-wind.ts`. The `Current` layer displays point temperature and wind observations from `/api/imgw/meteo`; do not interpolate between stations, filter stale records, and limit labels with collision awareness. The separate `Temperature` layer is a 2 m forecast from ICON 2.5 km, ALARO 4 km, or GFS 0.25°; automatic mode prefers regional models, and a click reading must come from the same model and time as the tile. The `Wind` layer uses ICON-EU 10 m forecasts in Europe and GFS globally; in automatic mode, wide views switch to GFS and zoomed European views to ICON-EU without overriding manual selection. Fetch ICON-EU as stable tiles aligned to native chunks, retain a shared grid stride, and combine available fragments progressively. Do not return to caching based on the exact viewport rectangle. Keep source `u`/`v` in `m/s`, respect the UI unit preference and reduced motion for particle animation. Observation markers link to `/station/meteo/[id]`, which displays only available parameters with separate measurement times. IMGW radar has separate SRI (`mm/h`) and CMAX (`dBZ`) products; do not present CMAX as direct precipitation intensity. The satellite layer uses Meteosat tiles distributed by the IMGW frontend, retains EUMETSAT attribution, and separates the source tile time from the time presented by IMGW. The lightning layer uses five-minute PERUN tiles and is an observation for Poland, not a forecast or warning. Add future sources through layer definitions and rendering modes rather than conditions scattered throughout the UI.
- Temperature, wind, precipitation, pressure, and distance preferences are presentation settings. Source data and weather-logic thresholds remain in `°C`, `m/s`, `mm`, `hPa`, and `km`; save selected units in the Web Push subscription so server-side briefs use the same format as the UI.
- The dashboard nearby-precipitation notice is a Poland-only interpretation of native SRI EPSG:3857 pixels, independent of radar-section visibility. Use `lib/radar-nearby.ts` for the 0.18 mm/h threshold, three edge-connected pixel filter, 2 km local label and 15-minute frame expiry. Persist the radius (5/10/20/30/50 km, default 20) in the store; distance units only affect presentation. Fetch PNGs through the restricted `/api/map/radar/image` proxy, preserving no-echo versus missing coverage. Do not infer precipitation type, arrival time, official warnings or hero animations from this notice.
- Configure Web Push notifications for weather warnings, the morning brief, and the evening tomorrow brief through `/settings`, `public/sw.js`, route handlers under `app/api/notifications/*`, including the test endpoint `/api/notifications/test`, and the self-hosted worker `scripts/notification-worker.mjs`. Scheduled endpoints do not run by themselves without the worker or an external cron service. Briefs are deduplicated by the subscription's local date and sent after the configured time in the location time zone stored with the subscription. The worker polls tasks concurrently with a timeout so slow warning checks do not block briefs, records a heartbeat, and each scheduled endpoint records its latest task result; diagnostics in `/settings` combine this state with brief history only for the current Web Push endpoint. VAPID keys are required in environment variables. iOS/iPadOS requires a Home Screen PWA, but Android and desktop must not be blocked by a `standalone` requirement. `lib/push-store.ts` stores subscriptions, delivery history, and diagnostics in SQLite selected by `WTR_DATABASE_PATH`, defaulting to `./data/wtr.sqlite`.
- GPS requires informed user consent and HTTPS. Round coordinates before use and keep visible OpenStreetMap attribution for Nominatim reverse geocoding.
- Normalize external responses and handle `null`, empty fields, and invalid values. Display missing data explicitly instead of replacing it with estimates.
- Use TanStack Query for data fetching with a sensible `queryKey`, cache, and retry policy. Preserve loading, error, retry, and empty states in the UI.
- Add interface copy in Polish and English together in `lib/i18n.tsx`. Do not automatically translate station names or IMGW content.
- Define palettes centrally in `lib/theme.ts` (`THEME_PALETTES`, both light/dark token sets and PL/EN translation keys). Tailwind generates their CSS; previews, initialisation and browser theme colours use the same registry. Keep display mode (`wtr:theme`: light/dark/system) separate from palette (`wtr:palette`), preserve existing choices and keep shared weather colours semantic. `ThemeProvider` follows system changes globally and synchronizes tabs.
- Custom themes use one versioned `wtr:custom-theme` record (2,048 characters maximum), with background/card/accent HEX colours for both modes. Keep normalization, contrast validation and derived tokens in `lib/custom-theme.ts`; its self-contained factory also runs in the pre-hydration bootstrap. Preserve semantic weather colours, clear inline overrides when selecting a preset and synchronize saved edits/removal across tabs.
- Persist user preferences through the existing Zustand store in `lib/store.ts` or existing `localStorage` keys.
- Store favorite SYNOP stations by station ID and favorite places as complete `SelectedLocation` values; selecting a place tile must restore its coordinates and region, not only the nearest IMGW station.
- Preserve a mobile-first UI, keyboard accessibility, `aria-label` attributes, focus states, and a calm glassmorphism style.
- Close full-screen interactive layers with both a button and `Escape`, lock background scrolling, and restore focus after closing.
- The map renders global country (`admin_level=2`) and first-level region (`admin_level=4`) boundaries from OpenStreetMap Shortbread vector tiles in a separate non-interactive pane above opaque weather imagery. Use single lines without casing or glow; the coverage slider must not affect their visibility. Do not add this overlay to transparent point layers such as PERUN.
- Do not edit `next-env.d.ts` manually; Next.js generates it.

Error handling:

- Route handlers return controlled JSON responses with HTTP status codes.
- Fetchers in `lib/` throw `Error`, and components present a readable error state and retry action.
- Use `lib/server-errors.ts` for bounded server error events. Never log raw messages, stacks, subscription URLs/keys, coordinates or request bodies; do not add incidental `console.log` calls.

- Public API traffic passes through `proxy.ts` and `lib/rate-limit.ts`. Budgets are per process; trust `WTR_RATE_LIMIT_IP_HEADER` only behind an ingress that overwrites it. Scheduled routes retain cron authorization. Use ingress limits for shared/multi-instance protection.
- Push request validation lives in `lib/push-validation.ts`; public push bodies use `readLimitedJson` (16 KiB, five seconds). Keep provider allowlists, IANA validation, actual P-256 key validation and per-subscription failure isolation. Use `lib/notification-time.ts` for local calendar dates.
- Wind request/allocation limits live in `lib/wind-request-validation.ts`; preserve native ICON chunk requests. Caches need byte and entry budgets, including oversized-entry rejection. Keep upstream deadlines and the eight-field concurrency cap.
- CI includes `npm audit --omit=dev`; review dependency overrides when upstream versions catch up. Notification SQLite needs a persistent local volume and one scheduler; serverless `/tmp` is not durable. Retention and release requirements are documented in `docs/security-and-release.md`.
- Keep Next.js and `eslint-config-next` on matching patched releases (minimum 16.3.8). Production overrides require sharp >=0.35.5 and source-map-js >=1.2.2; retain the existing nanoid, PostCSS, colord and baseline-browser-mapping overrides until an audited upstream replacement is verified.

## Frontend Changes

This is an existing product application. Do not rebuild the frontend from scratch when the goal is to improve its appearance. Preserve routing, data flow, component structure, and business logic. Restyling should start with global styles, theme, tokens, layout, and shared components before individual views.

Target visual direction:

- calm, practical, and product-focused;
- modern without trend-driven effects;
- a neutral color base with one consistent accent color;
- clear hierarchy, predictable spacing, and consistent cards;
- boring in the best sense: polished, readable, and free from decorative noise.

Avoid:

- neon colors, purple-cyan gradients, and glowing shadows;
- arbitrary decorative blobs, excessive blur, and effects without a function;
- excessively large rounding and inconsistent radii between sections;
- generic SaaS landing-page sections;
- arbitrary `bg-[#...]`, `text-[#...]`, and `border-[#...]` colors in components;
- local style exceptions that make `/`, `/warnings`, `/hydro`, and modals look unrelated.

For UI changes:

- do not add dependencies without a clear reason;
- do not change UX or interaction flow unless the problem is obvious and you describe it before making the change;
- prefer Tailwind/theme tokens, utilities from `app/globals.css`, `Card`, `Button`, and shared components;
- limit scope to the smallest set of files needed for consistency;
- after the change, check for hardcoded colors, new gradients, neon accents, inconsistent cards, and unintended business-logic changes;
- assess responsiveness at least mentally on mobile, tablet, and desktop, and run the app locally for larger changes.

## Agent Instructions

- Before making a change, read the files in the relevant feature area and check `git status`.
- Keep changes narrowly scoped. Do not refactor unrelated modules or revert other people's work.
- Do not add mocks as a weather data source. When changing API sources, update the route handler, types, normalization, UI, and README.
- For PWA changes, verify consistency among `public/manifest.json`, `public/sw.js`, and service-worker registration.
- Updating an existing PWA installation waits for user confirmation; `ServiceWorkerRegister` sends `SKIP_WAITING` to the waiting worker and reloads the app after `controllerchange`.
- Choose local verification in proportion to change risk. CI in Gitea Actions is the final quality gate after a push.
- For README, documentation, copy, and comment changes, do not run `npm run lint`, `npm run typecheck`, or `npm run build`; `git diff` and optionally `git diff --check` are sufficient.
- For small visual changes such as Tailwind classes, borders, radii, spacing, colors, or JSX copy, do not routinely run `npm run build`. Run `npm run lint` only if the change could break syntax or lint rules, and `npm run typecheck` only when types, props, or logic change.
- For changes to components with logic, hooks, types, parsers, or weather data, run `npm run typecheck`; add `npm run lint` for TS/TSX changes, and `npm run test` when covered logic changes.
- For high-risk changes such as Next.js routing, configuration, dependencies, `package-lock`, PWA/service worker, API/server code, build configuration, or environment handling, run the complete `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test`, and `npm run build` set.
- Before a large push or substantial refactor, you may run the full verification set.
- Check `git status` before finishing. Use `git diff --check` when a change may introduce whitespace problems. Do not commit generated churn in `next-env.d.ts`.
- Automatically commit every completed change using Conventional Commits, for example `fix: correct warning filtering`, unless the user explicitly asks you not to commit. Do not request escalation for `git commit` unless genuinely necessary.
- Do not push automatically unless the user explicitly requests it. If pushing requires authorization, stop and ask the user to run `git push origin main`.
- Briefly document important decisions about data sources, API limitations, operation, and deployment in `README.md`.

## Maintaining This File

Update `AGENTS.md` in the same change whenever the project structure, commands, conventions, dependencies, operation, testing process, or important architectural decisions change.

If this file is outdated, incomplete, or conflicts with the code, correct it instead of following it blindly. Keep it concise and practical: do not add chat history, a changelog, or general advice unrelated to the repository.
