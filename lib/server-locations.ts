import type { Language } from "@/lib/i18n";
import type { LocationSearchResult, ReverseLocationResult } from "@/types/location";
import { getWeatherRegionForCountryCode } from "@/types/weather-region";

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const REVERSE_GEOCODING_URL = "https://nominatim.openstreetmap.org/reverse";
const USER_AGENT = "wtr./1.0 (https://git.zvcloud.net/zv/wtr)";

interface RawLocation {
  id?: number;
  name?: string;
  latitude?: number;
  longitude?: number;
  country?: string;
  country_code?: string;
  admin1?: string;
  admin2?: string;
  timezone?: string;
}

interface RawReverseLocation {
  name?: string;
  display_name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state?: string;
    country?: string;
    country_code?: string;
  };
}

export function parseLocationLanguage(value: string | null): Language {
  return value === "en" ? "en" : "pl";
}

export function parseLocationCoordinate(value: string | null, min: number, max: number) {
  if (!value?.trim()) return null;
  const coordinate = Number(value);
  return Number.isFinite(coordinate) && coordinate >= min && coordinate <= max ? Number(coordinate.toFixed(3)) : null;
}

export async function searchServerLocations(query: string, language: Language): Promise<LocationSearchResult[]> {
  const params = new URLSearchParams({ name: query, count: "10", language, format: "json" });
  const response = await fetch(`${GEOCODING_URL}?${params}`, {
    next: { revalidate: 86_400 },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error("Location search is unavailable.");

  const data = (await response.json()) as { results?: RawLocation[] };
  return (data.results ?? []).flatMap((location) => {
    if (!location.id || !location.name || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude))
      return [];
    const countryCode = location.country_code?.toUpperCase() ?? null;
    return [
      {
        id: location.id,
        name: location.name,
        latitude: location.latitude as number,
        longitude: location.longitude as number,
        province: location.admin1 ?? null,
        district: location.admin2 ?? null,
        country: location.country ?? null,
        countryCode,
        admin1: location.admin1 ?? null,
        admin2: location.admin2 ?? null,
        timezone: location.timezone ?? null,
        region: getWeatherRegionForCountryCode(countryCode),
      },
    ];
  });
}

export async function reverseServerLocation(
  latitude: number,
  longitude: number,
  language: Language,
): Promise<ReverseLocationResult | null> {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    zoom: "10",
    addressdetails: "1",
    "accept-language": language,
  });
  const response = await fetch(`${REVERSE_GEOCODING_URL}?${params}`, {
    next: { revalidate: 86_400 },
    signal: AbortSignal.timeout(12_000),
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
  });
  if (!response.ok) throw new Error("Reverse geocoding is unavailable.");

  const data = (await response.json()) as RawReverseLocation;
  const name =
    data.address?.city ??
    data.address?.town ??
    data.address?.village ??
    data.address?.municipality ??
    data.name ??
    data.display_name?.split(",")[0]?.trim();
  if (!name) return null;
  const countryCode = data.address?.country_code?.toUpperCase() ?? null;
  return {
    name,
    province: data.address?.state ?? null,
    district: data.address?.county ?? null,
    country: data.address?.country ?? null,
    countryCode,
    admin1: data.address?.state ?? null,
    admin2: data.address?.county ?? null,
    timezone: null,
    region: getWeatherRegionForCountryCode(countryCode),
  };
}
