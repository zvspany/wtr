import type { DailyForecast, HourlyForecast, WeatherForecast } from "@/types/forecast";
import type { ImgwCurrentWeather } from "@/types/imgw-current";
import type { WeatherWarning } from "@/types/imgw";
import type { LocationSearchResult, ReverseLocationResult } from "@/types/location";
import type { PointWarningsResponse } from "@/types/weather-map";
import type { WeatherRegion } from "@/types/weather-region";

export type AiLocationSearchResult = Pick<
  LocationSearchResult,
  "name" | "latitude" | "longitude" | "admin1" | "countryCode" | "timezone" | "region"
>;

export type AiReverseLocationResult = Pick<
  ReverseLocationResult,
  "name" | "admin1" | "country" | "countryCode" | "region"
>;

export interface AiCurrentWeather {
  time: ImgwCurrentWeather["measuredAt"];
  region: WeatherRegion;
  temperature: ImgwCurrentWeather["temperature"];
  feelsLike: ImgwCurrentWeather["feelsLike"];
  condition: ImgwCurrentWeather["condition"];
  weatherCode: ImgwCurrentWeather["weatherCode"];
  precipitation: ImgwCurrentWeather["precipitation10m"];
  humidity: ImgwCurrentWeather["humidity"];
  pressure: ImgwCurrentWeather["pressure"];
  cloudCover: ImgwCurrentWeather["cloudCover"];
  windSpeed: ImgwCurrentWeather["windSpeed"];
  windDirection: ImgwCurrentWeather["windDirection"];
}

export type AiForecastDetail = "daily" | "hourly";

export interface AiForecastOptions {
  startDate?: string;
  days: number;
  detail: AiForecastDetail;
}

export interface AiDailyForecast {
  date: DailyForecast["date"];
  temperatureMin: DailyForecast["temperatureMin"];
  temperatureMax: DailyForecast["temperatureMax"];
  precipitationProbabilityMax: DailyForecast["precipitationProbability"];
  precipitationTotal: DailyForecast["precipitation"];
  windSpeedMax: HourlyForecast["windSpeed"];
  weatherCode: DailyForecast["weatherCode"];
  sunrise: DailyForecast["sunrise"];
  sunset: DailyForecast["sunset"];
}

export interface AiHourlyForecast {
  time: HourlyForecast["time"];
  temperature: HourlyForecast["temperature"];
  feelsLike: HourlyForecast["feelsLike"];
  precipitationProbability: HourlyForecast["precipitationProbability"];
  precipitation: HourlyForecast["precipitation"];
  weatherCode: HourlyForecast["weatherCode"];
  windSpeed: HourlyForecast["windSpeed"];
}

export interface AiDailyForecastResponse {
  detail: "daily";
  timezone: WeatherForecast["timezone"];
  startDate: string;
  days: AiDailyForecast[];
}

export interface AiHourlyForecastResponse {
  detail: "hourly";
  timezone: WeatherForecast["timezone"];
  startDate: string;
  hours: AiHourlyForecast[];
}

export type AiForecastResponse = AiDailyForecastResponse | AiHourlyForecastResponse;

export type AiWeatherWarning = Pick<
  WeatherWarning,
  "title" | "level" | "probability" | "validFrom" | "validTo" | "description" | "comment" | "office"
>;

export interface AiWarningSection {
  area: Pick<NonNullable<PointWarningsResponse["area"]>, "name" | "province"> | null;
  warnings: AiWeatherWarning[];
}

export interface AiPointWarningsResponse {
  meteo?: AiWarningSection;
  hydro?: AiWarningSection;
}
