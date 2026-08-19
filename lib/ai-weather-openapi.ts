const latitude = {
  name: "latitude",
  in: "query",
  required: true,
  description: "WGS84 latitude.",
  schema: { type: "number", minimum: -90, maximum: 90 },
} as const;

const longitude = {
  name: "longitude",
  in: "query",
  required: true,
  description: "WGS84 longitude.",
  schema: { type: "number", minimum: -180, maximum: 180 },
} as const;

const language = {
  name: "language",
  in: "query",
  description: "Language for place names.",
  schema: { type: "string", enum: ["pl", "en"], default: "pl" },
} as const;

const region = {
  name: "region",
  in: "query",
  required: true,
  description: "Use PL for Poland and GLOBAL for all other locations.",
  schema: { type: "string", enum: ["PL", "GLOBAL"] },
} as const;

const json = (schema: object, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

const error = (description: string) => json({ $ref: "#/components/schemas/Error" }, description);

export const AI_WEATHER_OPENAPI = {
  openapi: "3.0.3",
  info: {
    title: "wtr. AI Weather Tools",
    version: "1.1.0",
    description: "Compact public weather tools for Open WebUI and LLM clients.",
  },
  servers: [{ url: "https://wtr.zvcloud.net", description: "Production" }],
  security: [],
  paths: {
    "/api/ai/locations/search": {
      get: {
        operationId: "search_location",
        summary: "Find coordinates for a place",
        description:
          "Use before weather tools when the user gives a place name. Returns at most three candidates with coordinates, timezone, country code, and PL or GLOBAL region.",
        parameters: [
          {
            name: "query",
            in: "query",
            required: true,
            description: "Place name.",
            schema: { type: "string", minLength: 2, maxLength: 80 },
          },
          language,
        ],
        responses: {
          "200": json(
            { type: "array", maxItems: 3, items: { $ref: "#/components/schemas/Location" } },
            "Matching locations; an empty array means no match.",
          ),
          "502": error("Geocoding is unavailable."),
        },
      },
    },
    "/api/ai/locations/reverse": {
      get: {
        operationId: "reverse_location",
        summary: "Name a coordinate",
        description: "Converts coordinates to a concise readable location.",
        parameters: [latitude, longitude, language],
        responses: {
          "200": json({ $ref: "#/components/schemas/ReverseLocation" }, "Resolved location."),
          "400": error("Invalid coordinates."),
          "404": error("No place name was found."),
          "502": error("Reverse geocoding is unavailable."),
        },
      },
    },
    "/api/ai/current-weather": {
      get: {
        operationId: "get_current_weather",
        summary: "Get current weather",
        description:
          "Returns concise current conditions. PL uses the Polish weather pipeline; GLOBAL uses global model data.",
        parameters: [latitude, longitude, region],
        responses: {
          "200": json(
            { nullable: true, allOf: [{ $ref: "#/components/schemas/CurrentWeather" }] },
            "Current conditions or null when no usable record exists.",
          ),
          "400": error("Invalid coordinates or region."),
          "502": error("Current weather is unavailable."),
        },
      },
    },
    "/api/ai/forecast": {
      get: {
        operationId: "get_forecast",
        summary: "Get a compact forecast",
        description:
          "Use detail=daily for general questions about a day or several days. Use detail=hourly only for a specific hour or part of a day. Request only the number of days needed; hourly output is capped at 48 hours.",
        parameters: [
          latitude,
          longitude,
          region,
          {
            name: "startDate",
            in: "query",
            description: "First local forecast date. Defaults to today in the forecast timezone.",
            schema: { type: "string", format: "date" },
          },
          {
            name: "days",
            in: "query",
            description: "Number of requested calendar days.",
            schema: { type: "integer", minimum: 1, maximum: 7, default: 1 },
          },
          {
            name: "detail",
            in: "query",
            description: "Daily aggregates or hourly values.",
            schema: { type: "string", enum: ["daily", "hourly"], default: "daily" },
          },
        ],
        responses: {
          "200": json(
            {
              oneOf: [
                { $ref: "#/components/schemas/DailyForecastResponse" },
                { $ref: "#/components/schemas/HourlyForecastResponse" },
              ],
            },
            "Forecast for the requested range.",
          ),
          "400": error("Invalid coordinates, region, date, day count, or detail."),
          "502": error("Forecast is unavailable."),
        },
      },
    },
    "/api/ai/warnings/point": {
      get: {
        operationId: "get_point_warnings",
        summary: "Get official IMGW warnings for a point",
        description:
          "For Polish locations only. Use meteo for weather warnings, hydro for hydrological warnings, or all when the user asks generally about all IMGW warnings. Empty warning arrays are valid results.",
        parameters: [
          latitude,
          longitude,
          {
            name: "kind",
            in: "query",
            required: true,
            description: "Warning categories to return.",
            schema: { type: "string", enum: ["meteo", "hydro", "all"] },
          },
        ],
        responses: {
          "200": json({ $ref: "#/components/schemas/PointWarnings" }, "Warnings that apply to the point."),
          "400": error("Invalid coordinates or warning kind."),
          "502": error("IMGW warning data is unavailable."),
        },
      },
    },
  },
  components: {
    schemas: {
      Error: {
        type: "object",
        required: ["error"],
        properties: { error: { type: "string" }, details: { type: "string" } },
      },
      WeatherRegion: { type: "string", enum: ["PL", "GLOBAL"] },
      Location: {
        type: "object",
        required: ["name", "latitude", "longitude", "admin1", "countryCode", "timezone", "region"],
        properties: {
          name: { type: "string" },
          latitude: { type: "number" },
          longitude: { type: "number" },
          admin1: { type: "string", nullable: true },
          countryCode: { type: "string", nullable: true },
          timezone: { type: "string", nullable: true },
          region: { $ref: "#/components/schemas/WeatherRegion" },
        },
      },
      ReverseLocation: {
        type: "object",
        required: ["name", "admin1", "country", "countryCode", "region"],
        properties: {
          name: { type: "string" },
          admin1: { type: "string", nullable: true },
          country: { type: "string", nullable: true },
          countryCode: { type: "string", nullable: true },
          region: { $ref: "#/components/schemas/WeatherRegion" },
        },
      },
      CurrentWeather: {
        type: "object",
        required: [
          "time",
          "region",
          "temperature",
          "feelsLike",
          "condition",
          "weatherCode",
          "precipitation",
          "humidity",
          "pressure",
          "cloudCover",
          "windSpeed",
          "windDirection",
        ],
        properties: {
          time: { type: "string", format: "date-time" },
          region: { $ref: "#/components/schemas/WeatherRegion" },
          temperature: { type: "number", nullable: true, description: "Degrees Celsius." },
          feelsLike: { type: "number", nullable: true, description: "Degrees Celsius." },
          condition: { type: "string", nullable: true, enum: ["rain", "snow", "thunderstorm"] },
          weatherCode: { type: "number", nullable: true },
          precipitation: { type: "number", nullable: true, description: "Millimetres." },
          humidity: { type: "number", nullable: true, description: "Percent." },
          pressure: { type: "number", nullable: true, description: "hPa." },
          cloudCover: { type: "number", nullable: true, description: "Percent." },
          windSpeed: { type: "number", nullable: true, description: "Metres per second." },
          windDirection: { type: "number", nullable: true, description: "Degrees." },
        },
      },
      ForecastDay: {
        type: "object",
        required: [
          "date",
          "temperatureMin",
          "temperatureMax",
          "precipitationProbabilityMax",
          "precipitationTotal",
          "windSpeedMax",
          "weatherCode",
          "sunrise",
          "sunset",
        ],
        properties: {
          date: { type: "string", format: "date" },
          temperatureMin: { type: "number", nullable: true },
          temperatureMax: { type: "number", nullable: true },
          precipitationProbabilityMax: { type: "number", nullable: true },
          precipitationTotal: { type: "number", nullable: true },
          windSpeedMax: { type: "number", nullable: true },
          weatherCode: { type: "number", nullable: true },
          sunrise: { type: "string", nullable: true },
          sunset: { type: "string", nullable: true },
        },
      },
      ForecastHour: {
        type: "object",
        required: [
          "time",
          "temperature",
          "feelsLike",
          "precipitationProbability",
          "precipitation",
          "weatherCode",
          "windSpeed",
        ],
        properties: {
          time: { type: "string" },
          temperature: { type: "number", nullable: true },
          feelsLike: { type: "number", nullable: true },
          precipitationProbability: { type: "number", nullable: true },
          precipitation: { type: "number", nullable: true },
          weatherCode: { type: "number", nullable: true },
          windSpeed: { type: "number", nullable: true },
        },
      },
      DailyForecastResponse: {
        type: "object",
        required: ["detail", "timezone", "startDate", "days"],
        properties: {
          detail: { type: "string", enum: ["daily"] },
          timezone: { type: "string" },
          startDate: { type: "string", format: "date" },
          days: { type: "array", maxItems: 7, items: { $ref: "#/components/schemas/ForecastDay" } },
        },
      },
      HourlyForecastResponse: {
        type: "object",
        required: ["detail", "timezone", "startDate", "hours"],
        properties: {
          detail: { type: "string", enum: ["hourly"] },
          timezone: { type: "string" },
          startDate: { type: "string", format: "date" },
          hours: { type: "array", maxItems: 48, items: { $ref: "#/components/schemas/ForecastHour" } },
        },
      },
      Warning: {
        type: "object",
        required: ["title", "level", "probability", "validFrom", "validTo", "description", "comment", "office"],
        properties: {
          title: { type: "string" },
          level: { type: "integer", nullable: true },
          probability: { type: "number", nullable: true },
          validFrom: { type: "string", nullable: true },
          validTo: { type: "string", nullable: true },
          description: { type: "string", nullable: true },
          comment: { type: "string", nullable: true },
          office: { type: "string", nullable: true },
        },
      },
      WarningSection: {
        type: "object",
        required: ["area", "warnings"],
        properties: {
          area: {
            type: "object",
            nullable: true,
            required: ["name", "province"],
            properties: { name: { type: "string" }, province: { type: "string", nullable: true } },
          },
          warnings: { type: "array", items: { $ref: "#/components/schemas/Warning" } },
        },
      },
      PointWarnings: {
        type: "object",
        properties: {
          meteo: { $ref: "#/components/schemas/WarningSection" },
          hydro: { $ref: "#/components/schemas/WarningSection" },
        },
        anyOf: [{ required: ["meteo"] }, { required: ["hydro"] }],
      },
    },
  },
} as const;
