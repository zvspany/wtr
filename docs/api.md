# Internal API Endpoints

English | [Polski](pl/api.md)

All external data sources are accessed through Next.js route handlers in `app/api`. This provides one place for parameter validation, caching, error normalization, and browser-related constraints.

The public OpenAPI document for Open WebUI integrations is available at `GET /openapi.json`. It describes only a compact set of five `/api/ai/*` endpoints: location search and reverse lookup, current weather, forecast, and IMGW warnings for a point. The AI API uses the same server functions as the full application endpoints, but removes frontend fields and limits hourly forecasts to at most 48 hours. It excludes administrative, notification, map, and raw IMGW endpoints.

### Compact AI API

| Method | Endpoint                                                                                                                        | Purpose                                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/ai/locations/search?query={query}&language={pl\|en}`                                                                      | Returns up to three matching locations without duplicate administrative fields.                                                                      |
| `GET`  | `/api/ai/locations/reverse?latitude={lat}&longitude={lon}&language={pl\|en}`                                                    | Returns a concise place name and administrative context for a point.                                                                                  |
| `GET`  | `/api/ai/current-weather?latitude={lat}&longitude={lon}&region={PL\|GLOBAL}`                                                    | Returns the most important current parameters without technical source metadata.                                                                     |
| `GET`  | `/api/ai/forecast?latitude={lat}&longitude={lon}&region={PL\|GLOBAL}&startDate={YYYY-MM-DD}&days={1..7}&detail={daily\|hourly}` | Returns daily aggregates or only the hours in the requested range; `days` defaults to `1`, and hourly detail is limited to 48 records.                |
| `GET`  | `/api/ai/warnings/point?latitude={lat}&longitude={lon}&kind={meteo\|hydro\|all}`                                                | Returns warnings for the point without TERYT codes, catchment codes, or other matching fields.                                                        |

`GET /api/health` returns an uncached application availability status. The client uses it to distinguish an offline device from an unavailable server and to refresh data after reconnecting.

## Weather Data and Locations

| Method | Endpoint                                                                                                           | Purpose                                                                                                                                                                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/current-weather?latitude={lat}&longitude={lon}&region={PL\|GLOBAL}`                                          | Returns normalized current conditions. Uses IMGW Hybrid for `PL` and Open-Meteo modelled current conditions for `GLOBAL`.                                                                                                                                |
| `GET`  | `/api/forecast?latitude={lat}&longitude={lon}&region={PL\|GLOBAL}`                                                 | Returns a 7-day model forecast for the coordinates. Combines IMGW ALARO with Open-Meteo for `PL` and uses Open-Meteo for `GLOBAL`. Invalid coordinates return `400`; source failure returns `502`.                                                      |
| `GET`  | `/api/imgw-current?latitude={lat}&longitude={lon}`                                                                 | Fetches raw local IMGW Hybrid analysis for the coordinates. Invalid coordinates return `400`; source failure returns `502`.                                                                                                                             |
| `GET`  | `/api/map/radar?product={sri\|cmax}`                                                                               | Returns a normalized IMGW radar image list, interval, overlay bounds, legend, and source metadata. Unsupported products return `400`; IMGW failure returns `502`.                                                                                        |
| `GET`  | `/api/map/temperature?model={auto\|icon2k5\|alaro4k0\|gfs0d25}&latitude={lat}&longitude={lon}`                     | Returns 2 m temperature forecast tile frames. `auto` selects ICON 2.5 km, ALARO 4 km, or GFS 0.25° from optional coordinates.                                                                                                                            |
| `GET`  | `/api/map/temperature/point?model={icon2k5\|alaro4k0\|gfs0d25}&latitude={lat}&longitude={lon}&timestamp={ISO}`     | Returns model temperature in Celsius for the point and map frame, together with the actual time and model. The UI converts it to the user's unit.                                                                                                    |
| `GET`  | `/api/map/wind?model={auto\|icon-eu\|gfs}&latitude={lat}&longitude={lon}`                                          | Returns a catalog of 10 m wind forecast times. `auto` selects ICON-EU in its domain and global GFS elsewhere.                                                                                                                                           |
| `GET`  | `/api/map/wind/field?model={icon-eu\|gfs}&run={ISO}&timestamp={ISO}&bounds={south,west,north,east}&stride={1..16}` | Returns a compressed `u`/`v` field for a visible area or stable map tile. Optional `stride` controls grid sampling; request extent and stride are validated.                                                                                          |
| `GET`  | `/api/map/satellite?product={clouds\|color\|microphysics\|water-vapor}`                                            | Returns a normalized Meteosat tile-frame list, interval, bounds, legend, and source attribution. Unsupported products return `400`; IMGW catalog failure returns `502`.                                                                                |
| `GET`  | `/api/map/lightning`                                                                                               | Returns up to 96 latest five-minute PERUN lightning tile frames, bounds, and IMGW metadata. Catalog failure or no usable frames returns `502`.                                                                                                         |
| `GET`  | `/api/map/warning-areas?kind={meteo\|hydro}`                                                                       | Returns normalized official IMGW warning-area geometries: TERYT counties for `meteo` or warning catchments for `hydro`. Unsupported kinds return `400`; invalid or failed IMGW responses return `502`.                                                 |
| `GET`  | `/api/warnings/point?latitude={lat}&longitude={lon}&kind={meteo\|hydro}`                                           | Resolves the official warning area containing a point and returns its metadata and relevant unexpired warnings. Weather uses county TERYT; hydrology uses catchment code. Geometry is not returned.                                                  |
| `GET`  | `/api/imgw/{path}`                                                                                                 | Proxies allowlisted `danepubliczne.imgw.pl` endpoints: `synop`, `hydro`, `meteo`, `warningsmeteo`, `warningshydro`, `product`, and `synop/id/{id}`. Unsupported paths return `404`.                                                                   |
| `GET`  | `/api/locations/search?query={query}&language={pl\|en}`                                                            | Searches globally through Open-Meteo Geocoding. Results include `countryCode`, `admin1`, `admin2`, `timezone`, and a `PL` or `GLOBAL` region. Queries shorter than 2 or longer than 80 characters return an empty list.                               |
| `GET`  | `/api/locations/reverse?latitude={lat}&longitude={lon}&language={pl\|en}`                                          | Resolves a GPS position through Nominatim/OpenStreetMap. Coordinates are rounded to three decimal places.                                                                                                                                              |

## Notifications

Notification endpoints use the Node.js runtime because they depend on `web-push` and local SQLite subscription storage.

| Method   | Endpoint                            | Purpose                                                                                                                                                                                                                                                                |
| -------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/notifications/vapid-key`      | Returns the public VAPID key and whether Web Push is configured.                                                                                                                                                                                                       |
| `POST`   | `/api/notifications/subscriptions`  | Creates or updates a device subscription. Accepts `PL`/`GLOBAL`, warning and brief preferences, location, language, and `location` or `province` area mode; the worker spatially verifies the county for location mode.                                                |
| `DELETE` | `/api/notifications/subscriptions`  | Deletes a Web Push subscription by endpoint.                                                                                                                                                                                                                           |
| `POST`   | `/api/notifications/test`           | Sends a test notification to a specified subscription endpoint.                                                                                                                                                                                                       |
| `POST`   | `/api/notifications/status`         | Returns worker state, latest task executions, and brief history only for the supplied existing subscription endpoint.                                                                                                                                                 |
| `POST`   | `/api/notifications/heartbeat`      | Protected endpoint that records notification-worker activity.                                                                                                                                                                                                         |
| `GET`    | `/api/notifications/check`          | Scheduled endpoint that checks for new IMGW weather warnings and sends Web Push messages to matching subscriptions.                                                                                                                                                  |
| `GET`    | `/api/notifications/daily-brief`    | Scheduled endpoint that sends one morning brief per day to subscriptions with the option enabled and a saved location.                                                                                                                                                |
| `GET`    | `/api/notifications/tomorrow-brief` | Scheduled endpoint that sends an evening brief with the next day's forecast.                                                                                                                                                                                           |

## Schedule Authorization

In production, these scheduled endpoints:

- `/api/notifications/check`
- `/api/notifications/daily-brief`
- `/api/notifications/tomorrow-brief`
- `/api/notifications/heartbeat`

require `NOTIFICATIONS_CRON_SECRET` in either header:

```http
Authorization: Bearer <NOTIFICATIONS_CRON_SECRET>
x-cron-secret: <NOTIFICATIONS_CRON_SECRET>
```

When `NOTIFICATIONS_CRON_SECRET` is unset, scheduled endpoints are available only outside `NODE_ENV=production`.

## Caching and Responses

| Endpoint                     | Cache                                             |
| ---------------------------- | ------------------------------------------------- |
| `/api/forecast`              | `s-maxage=900`, `stale-while-revalidate=1800`     |
| `/api/current-weather`       | `s-maxage=120`, `stale-while-revalidate=300`      |
| `/api/imgw-current`          | `s-maxage=120`, `stale-while-revalidate=300`      |
| `/api/imgw/{path}`           | `s-maxage=300`, `stale-while-revalidate=600`      |
| `/api/map/radar`             | `s-maxage=60`, `stale-while-revalidate=300`       |
| `/api/map/temperature`       | `s-maxage=300`, `stale-while-revalidate=900`      |
| `/api/map/temperature/point` | `s-maxage=900`, `stale-while-revalidate=1800`     |
| `/api/map/wind`              | `s-maxage=300`, `stale-while-revalidate=900`      |
| `/api/map/wind/field`        | `s-maxage=1800`, `stale-while-revalidate=21600`   |
| `/api/map/satellite`         | `s-maxage=60`, `stale-while-revalidate=300`       |
| `/api/map/lightning`         | `s-maxage=60`, `stale-while-revalidate=300`       |
| `/api/map/warning-areas`     | `s-maxage=86400`, `stale-while-revalidate=604800` |
| `/api/locations/search`      | `s-maxage=86400`, `stale-while-revalidate=604800` |
| `/api/locations/reverse`     | `s-maxage=86400`, `stale-while-revalidate=604800` |

Route handlers return controlled JSON responses. External-service errors are mapped to clear HTTP statuses, usually `400`, `404`, `502`, or `503`.

## Special IMGW Case

The public IMGW warning endpoints may return HTTP `404` with:

```json
{ "status": false, "message": "No products were found" }
```

For `warningsmeteo` and `warningshydro`, the app treats this as a valid empty warning list rather than a data-source failure.
