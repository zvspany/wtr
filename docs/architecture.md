# Architecture and Data Flow

English | [Polski](pl/architecture.md)

`wtr.` is a Next.js App Router application with React components, TanStack Query caching, and Zustand preference state.

## Structure

```text
app/          routing, layout, route handlers, and pages
components/   view, UI, state, forecast, hydrology, and warning components
hooks/        TanStack Query hooks
lib/          fetchers, data normalization, Web Push, i18n, store, and helpers
types/        IMGW, forecast, location, and notification data types
public/       manifest, service worker, and PWA icons
scripts/      self-hosted notification worker
docs/         technical documentation
```

## Routing

Main views:

- `/` - weather dashboard, location search, hero, forecast, briefs, and regional warnings,
- `/warnings` - complete weather and hydrological warning view,
- `/map` - interactive weather map with current IMGW observations, ICON/ALARO/GFS model temperature, radar, Meteosat imagery, PERUN lightning, weather and hydrological warnings, and a timeline,
- `/hydro` - hydrological stations,
- `/settings` - language, theme, app and dashboard section visibility, notification location, and Web Push,
- `/station/[id]` - station details,
- `/station/meteo/[id]` - latest available sensor readings for a weather station selected on the map,
- `/offline` - offline fallback.

## Data Flow

1. UI components call hooks from `hooks/`.
2. Hooks use TanStack Query and fetchers from `lib/`.
3. Fetchers request data through route handlers in `app/api/`.
4. Route handlers validate parameters, query external services, set caching, and normalize errors.
5. Modules in `lib/` normalize responses into types from `types/`.
6. Components present loading, error, retry, and empty states.

## Application State

Zustand in `lib/store.ts` persists user preferences in `localStorage`, including:

- favorite SYNOP stations and complete locations with name, coordinates, and region,
- the selected station or location,
- notification settings,
- province selection mode for alerts,
- optional dashboard section visibility,
- optional navigation section visibility.

The interface language is stored separately in `localStorage` under `wtr:language`.

## PWA and Offline

The manifest is in `public/manifest.json`, and the service worker is in `public/sw.js`.

The service worker:

- caches the application shell,
- handles the `/offline` fallback for navigation and caches successful navigations,
- leaves a new version waiting and activates it only after update confirmation in the UI,
- caches static Next.js assets, styles, scripts, fonts, images, the manifest, and icons,
- caches selected API responses: `/api/imgw/*`, `/api/imgw-current`, `/api/current-weather`, `/api/forecast`, `/api/map/temperature`, `/api/map/wind`, `/api/map/radar`, `/api/map/satellite`, and `/api/map/lightning`,
- handles `push` events and notification clicks.

Service worker registration is enabled in production builds.

Web Push subscription state, delivery deduplication, the worker heartbeat, and the latest notification-task results are stored in the same SQLite file selected by `WTR_DATABASE_PATH`.

## i18n

The interface is available in Polish and English. Copy lives in `lib/i18n.tsx`. Station names and original IMGW content are not translated automatically.

## Map Layers

Map layer and product definitions are centralized in `lib/weather-map.ts`, temperature model configuration in `lib/weather-map-temperature.ts`, and wind model configuration in `lib/weather-map-wind.ts`. A layer defines its identifier, rendering mode, default product, and available products. `current`, with `temperature` and `wind`, renders point observations from IMGW stations. The separate `temperature` layer renders ICON 2.5 km, ALARO 4 km, or GFS 0.25° forecast tiles and provides a point reading consistent with the selected frame. `wind` renders the ICON-EU or GFS 10 m field as a Canvas raster and particle animation. `radar`, with `sri` and `cmax`, is rendered as a raster overlay. `satellite`, with `clouds`, `color`, `microphysics`, and `water-vapor`, and the single `lightning/perun` product are rendered as Leaflet tiles. `warnings` uses GeoJSON with `meteo` and `hydro` products.

Warning geometries come from `/api/map/warning-areas`. `lib/warning-area-resolution.ts` contains the shared point-in-polygon logic and message matching by TERYT or `kod_zlewni`; it is used by the map, `/api/warnings/point`, dashboard, briefs, and notification worker. `lib/weather-warning-map.ts` removes expired messages and calculates each area's state and highest severity. Category and severity filters run before geometry joins, while `My province` additionally restricts visible areas to the location's province. The UI receives a normalized dataset and does not interpret raw IMGW fields.

The shared renderer distinguishes `markers`, `image-overlay`, `tile`, `wind-field`, and `geojson` modes. The observation layer selects labels by current bounds, scale, and screen collisions instead of rendering every station at once. Markers are keyboard-accessible and link to `/station/meteo/[id]`; returning preserves the selected map product. Satellite and PERUN tiles are double-buffered so the previous frame remains visible until the next loads. ICON-EU fields are fetched as stable tiles aligned to native source chunks, assembled progressively in the hook, and shared by the color layer, point lookup, and animation. GFS retains one fast viewport slice. In automatic mode, a wide continental view uses GFS and a zoomed European view switches to ICON-EU; manual selection remains unchanged. TanStack Query reuses shared tiles while panning and prefetches adjacent forecast times after the active request completes. Every dataset passes its own resolution or geometry to the renderer. Layer and product state is stored in `/map?layer=...&product=...`; the warning layer also stores `filter=...`. TanStack Query hooks fetch data through the appropriate route handler.

On mobile, `/map` uses an immersive `AppShell` variant: the map fills the space between system safe areas and bottom navigation, while layer, product, time, and legend controls appear as overlays. Desktop retains the standard page header and controls panel above the map.

Global country and first-level region boundaries are fetched as OpenStreetMap Shortbread vector tiles and drawn locally by a non-interactive Leaflet layer. The overlay sits above opaque temperature, wind, radar, and satellite imagery, and its single lines remain independent of the coverage slider. It is not created for transparent PERUN or point layers.

## Integration Rules

- External data passes through Next.js route handlers.
- IMGW remains the source of current observations, hydrology, and warnings for Poland.
- Outside Poland, Open-Meteo provides modelled current conditions and forecasts.
- Model forecasts are labelled separately and are not presented as IMGW observations or official alerts.
- Missing data is shown explicitly without generating fictional values.
