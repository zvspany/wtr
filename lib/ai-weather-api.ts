import { getCurrentForecastDate } from "@/lib/forecast-utils";
import type {
  AiCurrentWeather,
  AiDailyForecast,
  AiForecastDetail,
  AiForecastOptions,
  AiForecastResponse,
  AiLocationSearchResult,
  AiPointWarningsResponse,
  AiReverseLocationResult,
  AiWarningSection,
} from "@/types/ai-weather";
import type { WeatherForecast } from "@/types/forecast";
import type { ImgwCurrentWeather } from "@/types/imgw-current";
import type { LocationSearchResult, ReverseLocationResult } from "@/types/location";
import type { PointWarningsResponse, WarningMapProductId } from "@/types/weather-map";
import type { WeatherRegion } from "@/types/weather-region";

export const AI_LOCATION_RESULT_LIMIT = 3;
export const AI_FORECAST_MAX_HOURS = 48;

export function parseAiCoordinate(value: string | null, minimum: number, maximum: number) {
  if (!value?.trim()) return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= minimum && coordinate <= maximum ? coordinate : null;
}

export function parseAiRegion(value: string | null): WeatherRegion | null {
  return value === "PL" || value === "GLOBAL" ? value : null;
}

export function parseAiForecastDays(value: string | null) {
  if (value === null) return 1;
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= 7 ? days : null;
}

export function parseAiForecastDetail(value: string | null): AiForecastDetail | null {
  if (value === null) return "daily";
  return value === "daily" || value === "hourly" ? value : null;
}

export function parseAiForecastStartDate(value: string | null) {
  if (value === null) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export function compactAiLocationResults(results: LocationSearchResult[]): AiLocationSearchResult[] {
  return results
    .slice(0, AI_LOCATION_RESULT_LIMIT)
    .map(({ name, latitude, longitude, admin1, countryCode, timezone, region }) => ({
      name,
      latitude,
      longitude,
      admin1,
      countryCode,
      timezone,
      region,
    }));
}

export function compactAiReverseLocation(location: ReverseLocationResult): AiReverseLocationResult {
  const { name, admin1, country, countryCode, region } = location;
  return { name, admin1, country, countryCode, region };
}

export function compactAiCurrentWeather(weather: ImgwCurrentWeather | null): AiCurrentWeather | null {
  if (!weather) return null;
  return {
    time: weather.measuredAt,
    region: weather.region,
    temperature: weather.temperature,
    feelsLike: weather.feelsLike,
    condition: weather.condition,
    weatherCode: weather.weatherCode,
    precipitation: weather.precipitation10m,
    humidity: weather.humidity,
    pressure: weather.pressure,
    cloudCover: weather.cloudCover,
    windSpeed: weather.windSpeed,
    windDirection: weather.windDirection,
  };
}

function addDays(date: string, offset: number) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
}

function getRequestedDates(startDate: string, days: number) {
  return Array.from({ length: days }, (_, index) => addDays(startDate, index));
}

function getMaximum(values: Array<number | null>) {
  const available = values.filter((value): value is number => value !== null);
  return available.length ? Math.max(...available) : null;
}

function compactAiForecastDay(forecast: WeatherForecast, date: string): AiDailyForecast | null {
  const day = forecast.daily.find((candidate) => candidate.date === date);
  if (!day) return null;
  const dayHours = forecast.hourly.filter((hour) => hour.time.startsWith(`${date}T`));
  return {
    date: day.date,
    temperatureMin: day.temperatureMin,
    temperatureMax: day.temperatureMax,
    precipitationProbabilityMax: day.precipitationProbability,
    precipitationTotal: day.precipitation,
    windSpeedMax: getMaximum(dayHours.map((hour) => hour.windSpeed)),
    weatherCode: day.weatherCode,
    sunrise: day.sunrise,
    sunset: day.sunset,
  };
}

export function compactAiForecast(
  forecast: WeatherForecast,
  options: AiForecastOptions,
  now = new Date(),
): AiForecastResponse {
  const startDate = options.startDate ?? getCurrentForecastDate({ now, timeZone: forecast.timezone });
  const requestedDates = getRequestedDates(startDate, options.days);
  const dateSet = new Set(requestedDates);

  if (options.detail === "hourly") {
    return {
      detail: "hourly",
      timezone: forecast.timezone,
      startDate,
      hours: forecast.hourly
        .filter((hour) => dateSet.has(hour.time.slice(0, 10)))
        .slice(0, AI_FORECAST_MAX_HOURS)
        .map(({ time, temperature, feelsLike, precipitationProbability, precipitation, weatherCode, windSpeed }) => ({
          time,
          temperature,
          feelsLike,
          precipitationProbability,
          precipitation,
          weatherCode,
          windSpeed,
        })),
    };
  }

  return {
    detail: "daily",
    timezone: forecast.timezone,
    startDate,
    days: requestedDates.flatMap((date) => {
      const day = compactAiForecastDay(forecast, date);
      return day ? [day] : [];
    }),
  };
}

export function compactAiWarningSection(response: PointWarningsResponse): AiWarningSection {
  return {
    area: response.area ? { name: response.area.name, province: response.area.province } : null,
    warnings: response.warnings.map(
      ({ title, level, probability, validFrom, validTo, description, comment, office }) => ({
        title,
        level,
        probability,
        validFrom,
        validTo,
        description,
        comment,
        office,
      }),
    ),
  };
}

export function compactAiPointWarnings(
  responses: Partial<Record<WarningMapProductId, PointWarningsResponse>>,
): AiPointWarningsResponse {
  return {
    ...(responses.meteo ? { meteo: compactAiWarningSection(responses.meteo) } : {}),
    ...(responses.hydro ? { hydro: compactAiWarningSection(responses.hydro) } : {}),
  };
}
