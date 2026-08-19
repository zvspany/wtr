const latitudeParameter = {
  name: "latitude",
  in: "query",
  required: true,
  description: "WGS84 latitude in decimal degrees.",
  schema: { type: "number", minimum: -90, maximum: 90 },
} as const;

const longitudeParameter = {
  name: "longitude",
  in: "query",
  required: true,
  description: "WGS84 longitude in decimal degrees.",
  schema: { type: "number", minimum: -180, maximum: 180 },
} as const;

const languageParameter = {
  name: "language",
  in: "query",
  required: false,
  description: "Language used for place names. Defaults to Polish.",
  schema: { type: "string", enum: ["pl", "en"], default: "pl" },
} as const;

const regionParameter = {
  name: "region",
  in: "query",
  required: true,
  description:
    "Weather pipeline to use. Set PL only for coordinates in Poland; set GLOBAL for every location outside Poland.",
  schema: { type: "string", enum: ["PL", "GLOBAL"] },
} as const;

const jsonResponse = (schema: object, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

const errorResponse = (description: string) => jsonResponse({ $ref: "#/components/schemas/Error" }, description);

export const AI_WEATHER_OPENAPI = {
  openapi: "3.0.3",
  info: {
    title: "wtr. AI Weather Tools",
    version: "1.0.0",
    description:
      "A small public weather API intended for Open WebUI and other LLM tool clients. Resolve place names to coordinates before requesting weather data.",
  },
  servers: [{ url: "https://wtr.zvcloud.net", description: "Production" }],
  security: [],
  paths: {
    "/api/locations/search": {
      get: {
        operationId: "search_location",
        summary: "Find coordinates for a place name",
        description:
          "Converts a city, town, village, or other place name into candidate locations. Use this operation before weather operations whenever the user provides a place name instead of coordinates. Select the best candidate and pass its latitude, longitude, and region to the weather operation. Results include countryCode and timezone for disambiguation.",
        parameters: [
          {
            name: "query",
            in: "query",
            required: true,
            description: "Place name to search for, such as Warsaw, Rome, or New York.",
            schema: { type: "string", minLength: 2, maxLength: 80 },
          },
          languageParameter,
        ],
        responses: {
          "200": jsonResponse(
            { type: "array", items: { $ref: "#/components/schemas/LocationSearchResult" } },
            "Matching locations. An empty array means that no place matched the query.",
          ),
          "502": errorResponse("The geocoding provider is unavailable."),
        },
      },
    },
    "/api/locations/reverse": {
      get: {
        operationId: "reverse_location",
        summary: "Get a readable place name for coordinates",
        description:
          "Converts WGS84 coordinates into a readable location name and administrative context. Use it when coordinates are known but a human-readable place label is needed.",
        parameters: [latitudeParameter, longitudeParameter, languageParameter],
        responses: {
          "200": jsonResponse({ $ref: "#/components/schemas/ReverseLocationResult" }, "Resolved location."),
          "400": errorResponse("Coordinates are missing or outside their valid ranges."),
          "404": errorResponse("No readable place name is available for the coordinates."),
          "502": errorResponse("The reverse geocoding provider is unavailable."),
        },
      },
    },
    "/api/current-weather": {
      get: {
        operationId: "get_current_weather",
        summary: "Get current weather conditions",
        description:
          "Returns normalized current weather conditions for coordinates. For region=PL, the response uses the Polish IMGW Hybrid pipeline. For region=GLOBAL, it uses global model data. Use the region returned by search_location; PL means Poland and GLOBAL means every location outside Poland. Source metadata distinguishes observations, hybrid analysis, and model data.",
        parameters: [latitudeParameter, longitudeParameter, regionParameter],
        responses: {
          "200": jsonResponse(
            { nullable: true, allOf: [{ $ref: "#/components/schemas/CurrentWeather" }] },
            "Current conditions. A null response means that the source returned no usable current record.",
          ),
          "400": errorResponse("Coordinates are missing or outside their valid ranges."),
          "502": errorResponse("The selected current-weather provider is unavailable."),
        },
      },
    },
    "/api/forecast": {
      get: {
        operationId: "get_forecast",
        summary: "Get a seven-day weather forecast",
        description:
          "Returns hourly and daily forecast data for seven days. For region=PL, the current Polish pipeline combines IMGW ALARO data with Open-Meteo according to project fallback rules. For region=GLOBAL, the global Open-Meteo pipeline is used. Use the region returned by search_location.",
        parameters: [latitudeParameter, longitudeParameter, regionParameter],
        responses: {
          "200": jsonResponse({ $ref: "#/components/schemas/WeatherForecast" }, "Seven-day forecast."),
          "400": errorResponse("Coordinates are missing or outside their valid ranges."),
          "502": errorResponse("The forecast providers are unavailable."),
        },
      },
    },
    "/api/warnings/point": {
      get: {
        operationId: "get_point_warnings",
        summary: "Get official IMGW warnings for a point in Poland",
        description:
          "Returns official IMGW warnings that apply to the exact point in Poland. Use kind=meteo for meteorological warnings matched by county TERYT and kind=hydro for hydrological warnings matched by catchment area. This operation is intended only for locations in Poland. No active warnings is a successful result with an empty warnings array; it is not an error.",
        parameters: [
          latitudeParameter,
          longitudeParameter,
          {
            name: "kind",
            in: "query",
            required: true,
            description: "Warning category: meteo for meteorological warnings or hydro for hydrological warnings.",
            schema: { type: "string", enum: ["meteo", "hydro"] },
          },
        ],
        responses: {
          "200": jsonResponse(
            { $ref: "#/components/schemas/PointWarningsResponse" },
            "Resolved warning area and its active warnings. The area may be null and warnings may be empty.",
          ),
          "400": errorResponse("Coordinates or warning kind are invalid."),
          "502": errorResponse("IMGW warning data or warning-area geometry is unavailable."),
        },
      },
    },
  },
  components: {
    schemas: {
      Error: {
        type: "object",
        required: ["error"],
        properties: {
          error: { type: "string" },
          details: { type: "string" },
        },
      },
      LocationSearchResult: {
        type: "object",
        required: [
          "id",
          "name",
          "latitude",
          "longitude",
          "province",
          "district",
          "country",
          "countryCode",
          "admin1",
          "admin2",
          "timezone",
          "region",
        ],
        properties: {
          id: { type: "integer", description: "Geocoding provider location identifier." },
          name: { type: "string", description: "Readable place name." },
          latitude: { type: "number", minimum: -90, maximum: 90 },
          longitude: { type: "number", minimum: -180, maximum: 180 },
          province: { type: "string", nullable: true },
          district: { type: "string", nullable: true },
          country: { type: "string", nullable: true },
          countryCode: { type: "string", nullable: true, description: "Uppercase ISO country code when available." },
          admin1: { type: "string", nullable: true, description: "First-level administrative area." },
          admin2: { type: "string", nullable: true, description: "Second-level administrative area." },
          timezone: { type: "string", nullable: true, description: "IANA timezone name when available." },
          region: { $ref: "#/components/schemas/WeatherRegion" },
        },
      },
      ReverseLocationResult: {
        type: "object",
        required: ["name", "province", "district", "country", "countryCode", "admin1", "admin2", "timezone", "region"],
        properties: {
          name: { type: "string" },
          province: { type: "string", nullable: true },
          district: { type: "string", nullable: true },
          country: { type: "string", nullable: true },
          countryCode: { type: "string", nullable: true },
          admin1: { type: "string", nullable: true },
          admin2: { type: "string", nullable: true },
          timezone: { type: "string", nullable: true },
          region: { $ref: "#/components/schemas/WeatherRegion" },
        },
      },
      WeatherRegion: {
        type: "string",
        enum: ["PL", "GLOBAL"],
        description: "PL selects the Polish pipeline; GLOBAL selects the worldwide pipeline.",
      },
      CurrentWeather: {
        type: "object",
        required: [
          "coverage",
          "region",
          "source",
          "sourceLabel",
          "sourceType",
          "isOfficial",
          "measuredAt",
          "temperature",
          "feelsLike",
          "windSpeed",
          "windDirection",
          "humidity",
          "pressure",
          "precipitation10m",
          "rainfall10m",
          "snowfall10m",
          "cloudCover",
          "weatherCode",
          "condition",
        ],
        properties: {
          coverage: { type: "string", enum: ["full", "hourly", "precipitation-only", "global-model"] },
          region: { $ref: "#/components/schemas/WeatherRegion" },
          source: { type: "string", enum: ["IMGW", "OPEN_METEO"] },
          sourceLabel: { type: "string" },
          sourceType: { type: "string", enum: ["model", "hybrid"] },
          isOfficial: { type: "boolean" },
          fetchedAt: { type: "string", format: "date-time" },
          generatedAt: { type: "string", format: "date-time" },
          measuredAt: { type: "string", format: "date-time" },
          temperature: { type: "number", nullable: true, description: "Air temperature in degrees Celsius." },
          feelsLike: { type: "number", nullable: true, description: "Apparent temperature in degrees Celsius." },
          windSpeed: { type: "number", nullable: true, description: "Wind speed in metres per second." },
          windDirection: {
            type: "number",
            nullable: true,
            minimum: 0,
            maximum: 360,
            description: "Wind direction in degrees.",
          },
          humidity: { type: "number", nullable: true, description: "Relative humidity in percent." },
          pressure: { type: "number", nullable: true, description: "Mean sea-level pressure in hPa." },
          precipitation10m: {
            type: "number",
            nullable: true,
            description: "Local precipitation value in millimetres.",
          },
          rainfall10m: { type: "number", nullable: true, description: "Rainfall value in millimetres." },
          snowfall10m: { type: "number", nullable: true, description: "Snowfall value in millimetres." },
          cloudCover: { type: "number", nullable: true, description: "Cloud cover in percent." },
          weatherCode: { type: "number", nullable: true },
          condition: { type: "string", nullable: true, enum: ["rain", "snow", "thunderstorm"] },
        },
      },
      HourlyForecast: {
        type: "object",
        required: [
          "time",
          "temperature",
          "feelsLike",
          "precipitationProbability",
          "precipitation",
          "weatherCode",
          "windSpeed",
          "source",
        ],
        properties: {
          time: { type: "string", description: "Local forecast timestamp." },
          temperature: { type: "number", nullable: true, description: "Degrees Celsius." },
          feelsLike: { type: "number", nullable: true, description: "Degrees Celsius." },
          precipitationProbability: { type: "number", nullable: true, description: "Percent." },
          precipitation: { type: "number", nullable: true, description: "Millimetres." },
          weatherCode: { type: "number", nullable: true },
          windSpeed: { type: "number", nullable: true, description: "Metres per second." },
          source: { $ref: "#/components/schemas/ForecastSource" },
        },
      },
      DailyForecast: {
        type: "object",
        required: [
          "date",
          "temperatureMax",
          "temperatureMin",
          "precipitationProbability",
          "precipitation",
          "weatherCode",
          "sunrise",
          "sunset",
          "sources",
        ],
        properties: {
          date: { type: "string", format: "date" },
          temperatureMax: { type: "number", nullable: true, description: "Degrees Celsius." },
          temperatureMin: { type: "number", nullable: true, description: "Degrees Celsius." },
          precipitationProbability: { type: "number", nullable: true, description: "Percent." },
          precipitation: { type: "number", nullable: true, description: "Daily sum in millimetres." },
          weatherCode: { type: "number", nullable: true },
          sunrise: { type: "string", nullable: true },
          sunset: { type: "string", nullable: true },
          sources: { type: "array", items: { $ref: "#/components/schemas/ForecastSource" } },
        },
      },
      ForecastSource: { type: "string", enum: ["imgw-alaro", "open-meteo"] },
      WeatherCapabilities: {
        type: "object",
        required: [
          "current",
          "forecastHourly",
          "forecastDaily",
          "officialWarnings",
          "countyFiltering",
          "brief",
          "pushOfficialAlerts",
        ],
        properties: {
          current: { type: "boolean" },
          forecastHourly: { type: "boolean" },
          forecastDaily: { type: "boolean" },
          officialWarnings: { type: "boolean" },
          countyFiltering: { type: "boolean" },
          brief: { type: "boolean" },
          pushOfficialAlerts: { type: "boolean" },
        },
      },
      WeatherForecast: {
        type: "object",
        required: [
          "latitude",
          "longitude",
          "region",
          "timezone",
          "hourly",
          "daily",
          "sources",
          "capabilities",
          "unavailableReasons",
        ],
        properties: {
          latitude: { type: "number", minimum: -90, maximum: 90 },
          longitude: { type: "number", minimum: -180, maximum: 180 },
          region: { $ref: "#/components/schemas/WeatherRegion" },
          timezone: { type: "string", description: "IANA timezone used by forecast timestamps." },
          hourly: { type: "array", items: { $ref: "#/components/schemas/HourlyForecast" } },
          daily: { type: "array", items: { $ref: "#/components/schemas/DailyForecast" } },
          sources: { type: "array", items: { $ref: "#/components/schemas/ForecastSource" } },
          capabilities: { $ref: "#/components/schemas/WeatherCapabilities" },
          unavailableReasons: { type: "array", items: { type: "string" } },
        },
      },
      WarningArea: {
        type: "object",
        required: ["id", "name", "province", "areaType"],
        properties: {
          id: { type: "string", description: "County TERYT or catchment identifier." },
          name: { type: "string" },
          province: { type: "string", nullable: true },
          areaType: { type: "string", nullable: true },
        },
      },
      WeatherWarning: {
        type: "object",
        required: [
          "id",
          "kind",
          "level",
          "title",
          "description",
          "comment",
          "validFrom",
          "validTo",
          "publishedAt",
          "probability",
          "areas",
          "terytCodes",
          "catchmentCodes",
          "provinces",
          "office",
        ],
        properties: {
          id: { type: "string" },
          kind: { type: "string", enum: ["meteo", "hydro"] },
          level: { type: "integer", nullable: true },
          title: { type: "string" },
          description: { type: "string", nullable: true },
          comment: { type: "string", nullable: true },
          validFrom: { type: "string", format: "date-time", nullable: true },
          validTo: { type: "string", format: "date-time", nullable: true },
          publishedAt: { type: "string", format: "date-time", nullable: true },
          probability: { type: "number", nullable: true, description: "Probability in percent when supplied by IMGW." },
          areas: { type: "array", items: { type: "string" } },
          terytCodes: { type: "array", items: { type: "string" } },
          catchmentCodes: { type: "array", items: { type: "string" } },
          provinces: { type: "array", items: { type: "string" } },
          office: { type: "string", nullable: true },
        },
      },
      PointWarningsResponse: {
        type: "object",
        required: ["kind", "area", "warnings"],
        properties: {
          kind: { type: "string", enum: ["meteo", "hydro"] },
          area: { nullable: true, allOf: [{ $ref: "#/components/schemas/WarningArea" }] },
          warnings: { type: "array", items: { $ref: "#/components/schemas/WeatherWarning" } },
        },
      },
    },
  },
} as const;
