# Weather Logic and Fallbacks

English | [Polski](pl/weather-logic.md)

`wtr.` keeps current observations, local IMGW Hybrid analysis, model forecasts, and warnings separate. A forecast is not presented as an IMGW observation.

## Region and Data Contract

The app recognizes two weather regions:

- `PL` - locations in Poland,
- `GLOBAL` - all other locations.

The region is part of both the location model and weather responses. The UI should use capabilities and source metadata instead of scattering country-specific conditions throughout the interface.

Each normalized current-conditions response includes:

- `source`, such as `IMGW` or `OPEN_METEO`,
- `sourceLabel` for the UI,
- `sourceType`, such as `hybrid` or `model`,
- `isOfficial`,
- `region`,
- `fetchedAt` and `measuredAt`/update time.

## Current Conditions

The dashboard hero uses `/api/current-weather`.

For `PL`, the endpoint uses the IMGW Hybrid endpoint exposed by the official `meteo.imgw.pl` portal. For `GLOBAL`, it uses Open-Meteo modelled current conditions and does not describe them as observations.

Normalization in `lib/imgw-current-api.ts`:

- considers only `Type_Ten_Minutes` and `Type_Hour` records,
- requires actual numeric values for a complete weather record,
- does not treat `null` as a complete value,
- prefers a complete 10-minute record,
- selects the newer hourly record when a complete 10-minute record is more than 2 hours older than a complete hourly record,
- preserves local MERGE precipitation as a partial analysis when complete parameters are unavailable.

When Hybrid does not provide complete data, the UI explicitly uses the `synop` fallback. If the nearest station is at least 30 km away, the app warns that local conditions may differ.

## Model Forecast

For `PL`, `/api/forecast` fetches concurrently:

- the full 7 days from Open-Meteo,
- hourly IMGW ALARO data.

IMGW parameters take precedence during hours covered by ALARO. Open-Meteo supplies precipitation probability and extends the horizon to 7 days. If ALARO fails, Open-Meteo remains a working fallback.

For `GLOBAL`, the route handler does not query IMGW ALARO and uses Open-Meteo with `timezone=auto`.

The dashboard shows:

- a rule-based daily brief,
- the next 24 future hours,
- charts for the full current day.

The detailed day view uses the complete set of hours for the selected date.

Hourly and daily dates are evaluated in the time zone returned with the forecast. The dashboard discards past days from cached responses, assigns “Today” only to the record whose date is actually current, and refreshes the forecast every 15 minutes during an active session.

## Warnings

IMGW weather warnings contain county TERYT codes, while hydrological warnings contain catchment codes. `lib/warning-area-resolution.ts` finds the official area containing the location coordinates and matches messages to the county or catchment. The dashboard, map, briefs, and point endpoint use the same resolver.

Warnings are a capability only for `PL`. For `GLOBAL`, `/warnings` displays that official warnings are unavailable and does not treat model output as an official alert.

UI rules:

- prioritize the local area,
- display weather warnings before hydrological warnings,
- filter weather warnings for a point location by the county resolved from geometry,
- filter hydrological warnings by the catchment containing the point,
- preserve province-wide filtering for manually selected notification areas,
- show only active and upcoming weather warnings for the selected area in the compact dashboard view,
- filter expired warnings by comparing `validTo` with the browser time.

## Briefs

The daily brief and tomorrow brief are generated deterministically in `lib/weather-brief.ts`. They are not AI model responses and require no OpenAI API key.

The daily brief analyzes the next 24 hours of model forecasts and active or upcoming weather warnings for the user's area.

The tomorrow brief analyzes the full next day. It may mention thunderstorms based on model weather codes even when IMGW has not issued an official warning.

For `GLOBAL`, briefs use Open-Meteo and omit official IMGW warnings.

## Precipitation and Synoptic Observations

`synop.suma_opadu` is accumulated precipitation. It does not indicate that precipitation is currently falling and does not control the rain animation.

IMGW Hybrid includes, among other fields, 10-minute precipitation. This parameter is presented separately from a station's accumulated precipitation.

## Weather Conditions

Hourly and daily forecasts recognize:

| Condition      | Interface description |
| -------------- | --------------------- |
| `clear`        | Clear                 |
| `partlyCloudy` | Partly cloudy         |
| `cloudy`       | Cloudy                |
| `fog`          | Fog                   |
| `drizzle`      | Drizzle               |
| `rain`         | Rain                  |
| `snow`         | Snow                  |
| `thunderstorm` | Thunderstorm          |
| `unknown`      | No description        |

Current IMGW Hybrid analysis directly identifies rain, snow, and thunderstorms. The dashboard hero selects its conditions description in this order:

1. current IMGW Hybrid phenomenon: `Thunderstorm`, `Snow`, `Rain`,
2. strong wind from `8 m/s`: `Strong wind`,
3. current IMGW Hybrid weather code and cloud cover,
4. the nearest model-forecast hour when Hybrid supplies no sky description,
5. high humidity from `90%`: `Humid`,
6. fallback: `Fair`.

The IMGW Hybrid `Cloud` field is used for the sky description:

| Cloud   | Hero description            |
| ------- | --------------------------- |
| `>= 75` | Cloudy                      |
| `>= 25` | Partly cloudy               |
| `< 25`  | no separate cloud description |

Temperature, wind, precipitation, pressure, and distance units selected in `/settings` affect presentation in the UI, briefs, and notifications. Source data and weather-logic thresholds remain in `°C`, `m/s`, `mm`, `hPa`, and `km`.

## Mood and Visual Effects

The current-weather hero uses a simplified mood to choose its icon, text, and small state accent.

| Mood     | Rule                                  |
| -------- | ------------------------------------- |
| `night`  | before `06:00` or from `21:00`        |
| `wind`   | wind from `8 m/s`                     |
| `cold`   | temperature up to `3°C`               |
| `cloudy` | humidity from `80%`                   |
| `warm`   | temperature from `20°C`               |
| `mild`   | all remaining cases                   |

Visual effects are limited to subtle informational cues: drops for local precipitation and a flash for thunderstorms. The hero mood is a heuristic, not a complete classification driven by the IMGW Hybrid condition code.

## Development Effect Preview

In development, a URL parameter can force only the visual-effect overlay on the weather card. It does not alter weather data, temperature, descriptions, or icons.

```text
/?effect=rain
/?effect=thunderstorm
/?effect=storm
/?effect=none
```

This mechanism works only with `NODE_ENV=development`, for example during `npm run dev`. Production builds ignore these parameters and use only actual weather data.
