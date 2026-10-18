# Data Sources and Caching

English | [Polski](pl/data-sources.md)

`wtr.` uses public weather and location data sources. External data is fetched through Next.js route handlers, and the UI explicitly displays missing data instead of filling gaps with estimates.

## Station cloud observations

The cloud card in today's day details uses actual Polish land-station SYNOP collectives redistributed by [NOAA/NWS](https://www.weather.gov/tg/obsfiles). `/api/cloud-observations` reads only four fixed HTTPS files under `https://tgftp.nws.noaa.gov/data/raw/`: `sm/smpl20.sowr..txt`, `sm/smpl30.sowr..txt`, `si/sipl20.sowr..txt`, and `si/sipl30.sowr..txt`. Coverage depends on the reports present in those collectives; this is not the full IMGW station network or a cloud forecast. The existing IMGW `synop`/`meteo` catalogs locate stations through the existing station-name matching; no new manual station-coordinate table is maintained.

`lib/synop-clouds.ts` decodes section 1 only: lowest cloud base `h` ([WMO 1600](https://www.nodc.noaa.gov/archive/arc0021/0002199/1.1/data/0-data/HTML/WMO-CODE/WMO1600.HTM)) and `8NhCLCMCH` cloud types (WMO 0513/0515/0509). Section-3 `8NsChshs` groups are not mistaken for type codes. Automatic reports are excluded: their base-height codes can denote sensor limits or no detected clouds. A type code can describe multiple species, so the glossary preserves the full category rather than selecting one species. A slash/omitted group is unavailable or obscured; code zero means reported absence. Base code 9 means 2500+ m only when cloud amount confirms clouds. Clear and obscured skies are separate states. Base height is above the station, not sea level; the UI does not infer actual visibility, precipitation or warnings from it.

Day-only AAXX dates are anchored to each file's `Last-Modified` header across month/year boundaries. Reports older than six hours or more than ten minutes in the future are excluded. For each station, only its newest manual report is retained; missing fields are not filled from older reports. The endpoint picks the nearest located reporting station within 150 km. The card shows its distance and Polish local observation time, warns at 30 km, and expires data on a one-minute browser timer. It appears only for today's date and the `stationCloudObservations` capability; global locations do not query this source.

Collectives bypass the persistent Next.js Data Cache. Each upstream request has an eight-second deadline, refuses redirects and streams at most 32 KiB per collective or 2 MiB per station catalog. Catalog metadata has one-hour caching. A single in-process snapshot lasts five minutes, contains at most 100 reports and 100 located stations, rejects entries above 128 KiB, and coalesces concurrent requests across locations. Collective failures are isolated; complete source failure returns a controlled `502`, while no fresh nearby report returns `observation: null`. The route response has `s-maxage=60, stale-while-revalidate=60`; the client refetches every five minutes with one retry. Existing API rate limits apply. No raw bulletin, coordinates or upstream errors are logged.

Failed snapshot loads back off for 30 seconds before trying the upstream services again. The client also offers a manual retry action.

## IMGW

| Data                           | Source                                                 |
| ------------------------------ | ------------------------------------------------------ |
| Current IMGW Hybrid analysis   | `https://meteo.imgw.pl/api/v1/forecast/fcapi`          |
| Hourly IMGW ALARO forecast     | `https://meteo.imgw.pl/api/v1/forecast/fcapi?m=alaro`  |
| Synoptic data                  | `https://danepubliczne.imgw.pl/api/data/synop`         |
| Individual synoptic station    | `https://danepubliczne.imgw.pl/api/data/synop/id/{id}` |
| Hydrological data              | `https://danepubliczne.imgw.pl/api/data/hydro/`        |
| Weather warnings               | `https://danepubliczne.imgw.pl/api/data/warningsmeteo` |
| Hydrological warnings          | `https://danepubliczne.imgw.pl/api/data/warningshydro` |
| Meteorological data            | `https://danepubliczne.imgw.pl/api/data/meteo/`        |
| Product list                   | `https://danepubliczne.imgw.pl/api/data/product`       |
| Radar image list               | `https://meteo.imgw.pl/api/radars/v1/list/{sri\|cmax}` |
| Satellite imagery catalog      | `https://tilesources-a.imgw.pl/vector/tms.xml`         |
| PERUN lightning catalog        | `https://tilesources-a.imgw.pl/vector/tms.xml`         |
| Temperature forecast catalog   | `https://tilesources-a.imgw.pl/vector/tms.xml`         |
| ICON and ALARO point forecasts | `https://forecastapi.imgw.pl/get`                      |
| GFS point forecasts            | `https://fcapi-gfs.imgw.pl/get`                        |
| Warning county boundaries      | `https://meteo.imgw.pl/dyn/data/out1proc.json?v=1.2`   |
| Warning catchments             | `https://meteo.imgw.pl/dyn/data/zlew.json?v=1.38`      |

IMGW is treated as the source of current observations, hydrology, and warnings. Model forecasts are kept separate from observations in the interface.

IMGW is used only for locations in Poland. Official IMGW warnings, IMGW hydrological data, TERYT, and county warning filters are unavailable for global locations.

### Current observations on the map

The `Current` layer fetches IMGW weather-station observations through `/api/imgw/meteo` and exposes air temperature plus average wind speed and direction. These values are point observations, not an interpolated conditions map between stations. Selecting a marker opens record details, including available humidity, maximum wind speed, gust, 10-minute precipitation, and ground-temperature readings. Each parameter keeps its own measurement time; unavailable values are not estimated, and a reading more than two hours older than the station's latest parameter is explicitly marked as older.

The UI rejects records without valid coordinates, values, or measurement times. For the selected product, it retains observations no more than two hours older than the newest record in the response. Labels are recalculated after panning or zooming, with minimum spacing and a lower mobile limit. Temperature and wind units follow user preferences.

### IMGW radar

The `/map` view uses radar images published by the public `meteo.imgw.pl` frontend. One `Radar` layer supports two products:

- `SRI` - estimated surface precipitation intensity in `mm/h`, the default user-facing product,
- `CMAX` - maximum radar reflectivity across the atmospheric column in `dBZ`.

CMAX is not a direct measurement of surface rain intensity and is not presented as synonymous with SRI. `/api/map/radar` validates the product, normalizes the frame list, and enforces HTTPS for allowlisted IMGW image hosts. The browser downloads images directly from IMGW so the application server does not proxy large files.

### Model temperature on the map

The `Temperature` layer presents a 2-metre air-temperature forecast. It is not a station observation and remains separate from the observational `Current` layer. It supports models published by the IMGW frontend:

- `ICON 2.5 km` for Poland and part of Central Europe,
- `ALARO 4 km` for a broader Central European area,
- `GFS 0.25°` for wider coverage and a longer horizon.

`Automatic` prefers ICON in its domain, then ALARO, and selects GFS outside the regional domains. The choice applies to the whole layer, avoiding a mosaic of inconsistent model values at domain boundaries. A map click fetches a point value from the same model and nearest time of the selected frame. Source values are Kelvin, normalization returns Celsius, and the UI follows the `°C` or `°F` setting.

Tiles have a maximum native zoom of 7 and are enlarged by Leaflet at higher zoom levels. This is not a complete global Windy-style product: GFS coverage in the IMGW catalog includes Europe and its surroundings. Full ICON-EU or ECMWF coverage would require a separate GRIB-processing and tile-generation pipeline.

### Model wind on the map

The `Wind` layer presents the 10-metre wind forecast as a colored speed field and animated particles moving with the `u` and `v` components. Clicking the map interpolates a vector from nearby cells in the same grid and displays speed in the user's unit and the meteorological direction from which the wind blows.

`Automatic` uses regional DWD ICON-EU 7 km for zoomed views inside its European domain, global NOAA GFS 0.25° for broad continental views, and GFS outside the ICON-EU domain. This avoids downloading many heavy regional chunks when their additional resolution would not be visible. A manual model selection is never overridden. ICON-EU is read from the public Icechunk/Zarr archive prepared by dynamical.org; for GFS, the server fetches only `UGRD`, `VGRD`, and the visible slice through NOAA NOMADS Grib Filter. ECMWF is not used because public access to its full operational field does not offer an equally simple, keyless contract for this application.

The route handler does not send raw GRIB to the client. It normalizes both grids to one contract, limits point count according to area, and Base64-encodes components as `Int16`. The ICON-EU view is divided into stable tiles aligned with the source's native chunks. Tiles share one sampling grid, are fetched concurrently, and are assembled progressively in the browser, allowing overlapping fragments to be reused while panning. The UI draws the combined field on Canvas and uses `leaflet-wind` for particle advection. Animation can be disabled and is skipped automatically when reduced motion is preferred.

### Satellite imagery

The `Satellite` layer uses Meteosat products published by the official IMGW frontend as TMS tiles:

- `Clouds` - `mtg-hrv-eurol`,
- `Color` - `mtg-natural-color`,
- `Microphysics` - `mtg-day-night-microphysics`,
- `Water vapor` - `mtg-wv-63`.

`/api/map/satellite` fetches the TMS catalog, accepts only allowlisted products, and returns up to 24 latest frames. The source timestamp remains part of the tile address, while the time shown to users includes the 10-minute offset used by the IMGW frontend for MTG products. Tiles and legends are fetched directly from IMGW rather than proxied as large files through `wtr.`

The imagery covers the Meteosat area made available by IMGW, not the entire world. The UI retains IMGW-PIB, OpenStreetMap, and EUMETSAT attribution. Satellite-data reuse terms depend on the product category and purpose; verify the current EUMETSAT data policy before commercial deployment.

The base map uses OpenStreetMap tiles and displays the required attribution. Before a high-traffic deployment, review the current public tile-server policy or configure a dedicated provider.

### PERUN lightning

The `Lightning` layer uses transparent `lightnings-5-minute-base-*` tiles published by the IMGW frontend. `/api/map/lightning` reads the TMS catalog, validates the strict identifier format, and returns up to 96 latest frames, or roughly 8 hours at the usual five-minute interval. The browser fetches tiles directly from IMGW servers.

PERUN detects and locates lightning over Poland and its surroundings. The layer is an observation, not a forecast or official warning. Public tiles do not expose separate records containing polarity, type, and exact parameters for each discharge, so the UI does not show those details or counters.

### Warning map

The `Warnings` layer joins messages from `warningsmeteo` and `warningshydro` with official geometries used by the IMGW frontend. Weather warnings are assigned to counties by TERYT code, and hydrological warnings to catchments by `kod_zlewni`. The app does not infer areas from message descriptions or replace them with simplified province boundaries.

`My province` filters use the saved location's province. Other filters apply to phenomenon type or warning severity. Selecting an area shows all current and upcoming messages assigned to that geometry, while the highest active severity determines its color.

### Administrative map boundaries

The boundary overlay uses global OpenStreetMap Shortbread vector tiles directly. The renderer reads linear `boundaries` objects: `admin_level=2` for countries and `admin_level=4` for provinces, states, and other first-level regions. Regions are added from continental/country zoom levels, while country boundaries remain legible farther out.

The overlay uses single lines without casing or glow. It is rendered only above opaque temperature, wind, radar, and satellite imagery and remains independent of the coverage slider. Transparent layers such as PERUN use boundaries already visible on the base map, avoiding doubled or glowing outlines. OpenStreetMap attribution remains visible.

## Open-Meteo

The Open-Meteo Forecast API (`https://api.open-meteo.com/v1/forecast`) supplies the complete 7-day forecast horizon, precipitation probability, and a fallback when IMGW ALARO is unavailable. Outside Poland, it also supplies modelled current conditions for the dashboard.

### Sun card

Each day's Sun card retains Open-Meteo sunrise/sunset and uses hourly `uv_index` from the same forecast request, including in Poland. The server exposes `uvIndexMax` and `uvIndexMaxTime` for the first hourly maximum on the selected local date; a zero-only day has no meaningful peak time. These fields survive ALARO merging. Missing or invalid UV and older cached responses remain unavailable. No new provider, endpoint or dependency is required. The [Open-Meteo API](https://open-meteo.com/en/docs) supplies ISO times with a fixed response-wide `utc_offset_seconds`; solar event and UV peak times are converted through that offset to the location's IANA zone so they follow DST. Existing hourly weather normalization is unchanged.

`lib/solar.ts` calculates approximate light windows and annual comparisons using the solar declination and equation-of-time equations from [NOAA's Meeus-based calculator](https://gml.noaa.gov/grad/solcalc/calcdetails.html). For this card, golden hour means sunrise to solar altitude +6° and +6° to sunset; blue hour means civil dawn (−6°) to sunrise and sunset to civil dusk (−6°). These are explicit product conventions rather than universal photographic definitions. Last light is civil dusk. The arc is schematic, not a solar-elevation chart. All displayed times use the selected location's time zone.

Day length uses the provider's sunrise/sunset interval. Annual extrema scan the selected calendar year using the same astronomical formula; the annual percentage measures the calculated day's length between that year's shortest and longest day. The comparison with the previous day is also astronomical and does not depend on 23/25-hour DST dates. Live progress and countdown refresh every 30 seconds and appear only when the selected date is today in the location's zone. Future days retain their schedule without a live status. Polar day/night and events that do not occur are explicit; absent source sunrise/sunset are not replaced with calculated values. A polar daylight duration is 24 or 0 hours.

These calculations assume a level horizon and standard sunrise refraction (solar centre −0.833°), exclude terrain and cloud cover, and are less reliable near polar transitions. They describe potential light windows, not observed conditions, sunshine duration, visibility or a prediction of photographic light quality. The card exposes its sources and conventions under “Sources and calculations”.

The Open-Meteo Geocoding API (`https://geocoding-api.open-meteo.com/v1/search`) provides global place search. Results include `countryCode`, `admin1`, `admin2`, `timezone`, and coordinates stored in the app's location model.

Before a larger public or commercial deployment, review current Open-Meteo terms, limits, and licensing, or replace the service with a dedicated provider.

## Moon card

`/api/astronomy/moon?date=YYYY-MM-DD&timezone=IANA` calculates ephemerides locally with [Astronomy Engine](https://github.com/cosinekitty/astronomy/tree/master/source/js), pinned to 2.1.19 (MIT, no transitive dependencies). The dependency is server-only; the browser receives a compact, validated result through TanStack Query. This is an astronomical calculation rather than a new IMGW/Open-Meteo observation source, and it requires no upstream request, token or scheduled worker. The route is not part of `/openapi.json`.

For today in the selected location's zone, illumination, phase angle, age, geocentric distance and zodiac sector use the stated reference time, refreshed every five minutes. Other dates use local noon. Calendar boundaries are found in the IANA zone, including 23/25-hour days and midnight DST gaps; nonexistent dates and dates outside 1900–2099 are rejected. Age is elapsed time since the previous new moon, cycle length is the actual interval to the next new moon, and cycle progress is their ratio rather than a fixed 29.5-day approximation. A highlighted primary phase must actually occur on the selected local date; the upcoming list includes the next four exact 45-degree phase-angle crossings after the reference time, retaining waxing/waning distinctions. All event dates and countdowns use the location's calendar.

The two next eclipses are the next global solar and lunar events, ordered by their maxima. The visible “worldwide” label matters: neither local visibility nor local eclipse type is calculated. A globally total eclipse may be partial or invisible at the selected location. Zodiac names describe twelve 30-degree tropical ecliptic sectors, not IAU constellations or an astrological forecast. The phase disc is a schematic with north up, not a photograph or a prediction of apparent orientation, cloud cover, or visibility.

Successful calculations share a five-minute in-process LRU cache, bounded to 64 entries and 256 KiB including key overhead; oversized entries are rejected. A future-date entry is recalculated when that date becomes today. Standard public API request budgets apply; controlled failures return `500` without raw exception details, and clients offer retry. Route response caching uses `s-maxage=60, stale-while-revalidate=60`; no persistent service-worker cache was added for this route.

Tests compare fixed snapshots against [NASA SVS Moon Phase and Libration 2026](https://svs.gsfc.nasa.gov/5587), primary phases against [USNO](https://aa.usno.navy.mil/data/MoonPhases), and eclipse dates/types against [NASA's 2027 catalog](https://eclipse.gsfc.nasa.gov/OH/OH2027.html). These providers are verification references, not runtime API dependencies.

## Capabilities by Region

| Capability           | Poland                         | Global                       |
| -------------------- | ------------------------------ | ---------------------------- |
| Current conditions   | IMGW Hybrid + `synop` fallback | Open-Meteo model             |
| Hourly forecast      | IMGW ALARO + Open-Meteo        | Open-Meteo                   |
| Daily forecast       | IMGW ALARO/Open-Meteo          | Open-Meteo                   |
| Official warnings    | IMGW                           | unavailable                  |
| County filtering     | TERYT                          | unavailable                  |
| Briefs               | yes                            | yes, without official alerts |
| Official push alerts | IMGW                           | unavailable                  |

## Nominatim / OpenStreetMap

Optional GPS reverse geocoding uses the public endpoint:

```text
https://nominatim.openstreetmap.org/reverse
```

It is called only after the user consents. The interface displays OpenStreetMap attribution. GPS coordinates are rounded to three decimal places, or approximately 100 metres.

Before a high-traffic deployment, review the current public Nominatim usage policy or use a dedicated service.

## Caching

| Data                                   | Cache                                      |
| -------------------------------------- | ------------------------------------------ |
| IMGW Hybrid                            | 120 seconds, `stale-while-revalidate=300`  |
| Open-Meteo modelled current conditions | 120 seconds, `stale-while-revalidate=300`  |
| Model forecast                         | 900 seconds, `stale-while-revalidate=1800` |
| IMGW `danepubliczne.imgw.pl` proxy     | 300 seconds, `stale-while-revalidate=600`  |
| `Current` layer observations           | through the IMGW proxy cache               |
| IMGW radar frame list                  | 60 seconds, `stale-while-revalidate=300`   |
| IMGW satellite frame catalog           | 60 seconds, `stale-while-revalidate=300`   |
| PERUN lightning frame catalog          | 60 seconds, `stale-while-revalidate=300`   |
| Model temperature catalog              | 300 seconds, `stale-while-revalidate=900`  |
| Model temperature at a point           | 900 seconds, `stale-while-revalidate=1800` |
| Model wind forecast catalog            | 300 seconds, `stale-while-revalidate=900`  |
| Model wind forecast field              | 6 hours; stale fallback up to 48 hours     |
| Warning-area geometries                | 24 hours, `stale-while-revalidate=7 days`  |
| Place search                           | 24 hours, `stale-while-revalidate=7 days`  |
| Reverse geocoding                      | 24 hours, `stale-while-revalidate=7 days`  |

Current IMGW Hybrid analysis and Open-Meteo modelled current-condition fetches bypass the persistent Next.js Data Cache. A two-minute cache remains on the route-handler response, and the service worker retains the latest successful response for offline use. This prevents an entry from a previous build from replacing current conditions after a location change.

The service worker may additionally cache `GET` responses for `/api/imgw/*`, `/api/imgw-current`, `/api/current-weather`, `/api/forecast`, `/api/map/temperature`, `/api/map/wind`, `/api/map/radar`, `/api/map/satellite`, `/api/map/lightning`, and `/api/map/warning-areas`, keeping recently fetched metadata and geometries available during network problems. External radar images and temperature, satellite, PERUN, and Shortbread boundary tiles are not added to an unbounded service-worker cache; offline availability depends on the browser HTTP cache.

Wind fields have an additional server cache: process memory and optional compressed files in `WTR_WIND_CACHE_PATH` (default `./data/wind-cache`). The cache deduplicates concurrent requests and can return the latest valid grid for up to 48 hours when the provider is temporarily unavailable. The directory is capped at 1,536 files to hold stable tiles for several forecast times.

ICON-EU reads also share a bounded in-memory cache of raw Icechunk/Zarr ranges. Its default limit is 96 MiB and can be changed with `WTR_WIND_BYTE_CACHE_MB`. This is especially useful when switching forecast times because a native ICON-EU chunk contains all 93 forecast steps. After the current field is fully fetched, the client prepares adjacent times for the same tiles without blocking the UI.

## Source Limitations

- The IMGW Hybrid endpoint is part of the public `meteo.imgw.pl` frontend but is not documented in the stable `danepubliczne.imgw.pl` documentation.
- The radar image-list endpoint is also part of the public `meteo.imgw.pl` frontend rather than a stable, versioned API.
- The TMS catalog and satellite tile URLs belong to the public IMGW frontend rather than a stable, versioned API; the parser and allowlist isolate possible format changes from the UI.
- PERUN lightning tiles come from the same unversioned IMGW frontend catalog and may require parser changes if IMGW changes product naming or publication.
- Temperature tiles and ICON, ALARO, and GFS point endpoints come from the public IMGW frontend, not a stable, versioned API. Changes to product names, frontend tokens, or response formats may require integration updates.
- County and catchment geometry files come from the public IMGW frontend and are not a stable, versioned API. The route handler validates their structure and returns a controlled error when the format is no longer supported.
- The public IMGW synoptic endpoint returns the latest observation, not a measurement history.
- IMGW ALARO usually provides a shorter hourly horizon than 7 days; Open-Meteo fills the remaining range.
- `wtr.` does not generate fictional weather data.
