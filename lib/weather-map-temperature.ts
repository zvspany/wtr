import type { TranslationKey } from "@/lib/i18n";
import type {
  ResolvedTemperatureModelId,
  TemperatureDataset,
  TemperatureModelId,
  TemperaturePointResponse,
  WeatherMapBounds,
  WeatherMapTileFrame,
} from "@/types/weather-map";

const TEMPERATURE_TILE_HOST = "https://tilesources-{s}.imgw.pl";
const TEMPERATURE_SOURCE_URL = "https://meteo.imgw.pl/dyn/?group=mod";
const TEMPERATURE_LEGEND_URL = "https://tilesources-b.imgw.pl/legends/t-2-agl.png?1.1";

interface TemperatureModelDefinition {
  id: TemperatureModelId;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
}

interface ResolvedTemperatureModelDefinition {
  id: ResolvedTemperatureModelId;
  name: string;
  catalogPrefix: string;
  pointModel: string;
  pointApiUrl: string;
  bounds: WeatherMapBounds;
}

export const TEMPERATURE_MODELS = [
  {
    id: "auto",
    titleKey: "map.products.temperature.auto.title",
    descriptionKey: "map.products.temperature.auto.description",
  },
  {
    id: "icon2k5",
    titleKey: "map.products.temperature.icon.title",
    descriptionKey: "map.products.temperature.icon.description",
  },
  {
    id: "alaro4k0",
    titleKey: "map.products.temperature.alaro.title",
    descriptionKey: "map.products.temperature.alaro.description",
  },
  {
    id: "gfs0d25",
    titleKey: "map.products.temperature.gfs.title",
    descriptionKey: "map.products.temperature.gfs.description",
  },
] as const satisfies ReadonlyArray<TemperatureModelDefinition>;

export const TEMPERATURE_MODEL_CONFIG: Record<ResolvedTemperatureModelId, ResolvedTemperatureModelDefinition> = {
  icon2k5: {
    id: "icon2k5",
    name: "ICON 2.5 km",
    catalogPrefix: "icon2k5-t-2-agl",
    pointModel: "icon2k5",
    pointApiUrl: "https://forecastapi.imgw.pl/get",
    bounds: [
      [45.45, 11],
      [58.222, 28.03],
    ],
  },
  alaro4k0: {
    id: "alaro4k0",
    name: "ALARO 4 km",
    catalogPrefix: "alaro4k0-t-2-agl",
    pointModel: "alaro",
    pointApiUrl: "https://forecastapi.imgw.pl/get",
    bounds: [
      [39.018, 0.029],
      [61.982, 32.971],
    ],
  },
  gfs0d25: {
    id: "gfs0d25",
    name: "GFS 0.25°",
    catalogPrefix: "gfs0d25-t-2-agl",
    pointModel: "gfs",
    pointApiUrl: "https://fcapi-gfs.imgw.pl/get",
    bounds: [
      [34, -11],
      [72, 55.5],
    ],
  },
};

export function isTemperatureModel(value: unknown): value is TemperatureModelId {
  return TEMPERATURE_MODELS.some((model) => model.id === value);
}

export function getTemperatureModel(model: TemperatureModelId) {
  return TEMPERATURE_MODELS.find((candidate) => candidate.id === model) ?? TEMPERATURE_MODELS[0];
}

function isWithinBounds(latitude: number, longitude: number, bounds: WeatherMapBounds) {
  const [[south, west], [north, east]] = bounds;
  return latitude >= south && latitude <= north && longitude >= west && longitude <= east;
}

export function resolveTemperatureModel(
  model: TemperatureModelId,
  latitude?: number | null,
  longitude?: number | null,
): ResolvedTemperatureModelId {
  if (model !== "auto") return model;
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) return "icon2k5";
  if (isWithinBounds(latitude, longitude, TEMPERATURE_MODEL_CONFIG.icon2k5.bounds)) return "icon2k5";
  if (isWithinBounds(latitude, longitude, TEMPERATURE_MODEL_CONFIG.alaro4k0.bounds)) return "alaro4k0";
  return "gfs0d25";
}

function parseCompactUtcTimestamp(value: string) {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function calculateFrameInterval(frames: WeatherMapTileFrame[]) {
  const intervals = frames
    .slice(1)
    .map((frame, index) => (Date.parse(frame.timestamp) - Date.parse(frames[index].timestamp)) / 60_000)
    .filter((interval) => Number.isFinite(interval) && interval > 0 && interval <= 360)
    .sort((left, right) => left - right);
  return intervals.length ? intervals[Math.floor(intervals.length / 2)] : 60;
}

export function parseTemperatureCatalog(
  value: unknown,
  requestedModel: TemperatureModelId,
  resolvedModel: ResolvedTemperatureModelId,
): TemperatureDataset {
  if (typeof value !== "string") throw new Error("Invalid IMGW temperature catalog.");
  const definition = TEMPERATURE_MODEL_CONFIG[resolvedModel];
  const escapedPrefix = definition.catalogPrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const framePattern = new RegExp(`title=["'](${escapedPrefix})-(\\d{8}T\\d{6}Z)["']`, "g");
  const uniqueFrames = new Map<string, WeatherMapTileFrame>();

  for (const match of value.matchAll(framePattern)) {
    const [, productName, sourceTimestamp] = match;
    const sourceDate = parseCompactUtcTimestamp(sourceTimestamp);
    if (!sourceDate) continue;
    const timestamp = sourceDate.toISOString();
    uniqueFrames.set(timestamp, {
      id: `${resolvedModel}-${sourceTimestamp}`,
      renderMode: "tile",
      timestamp,
      sourceTimestamp: timestamp,
      validFrom: timestamp,
      validTo: timestamp,
      tileUrlTemplate: `${TEMPERATURE_TILE_HOST}/tileserver.php?/index.json?/${productName}-${sourceTimestamp}/{z}/{y}/{x}.png`,
    });
  }

  const frames = [...uniqueFrames.values()].sort((left, right) => left.timestamp.localeCompare(right.timestamp));
  if (!frames.length) throw new Error(`IMGW catalog does not contain usable ${definition.name} temperature frames.`);

  return {
    layer: "temperature",
    product: requestedModel,
    model: resolvedModel,
    modelName: definition.name,
    renderMode: "tile",
    intervalMinutes: calculateFrameInterval(frames),
    unit: "°C",
    bounds: definition.bounds,
    tileOptions: {
      minNativeZoom: 4,
      maxNativeZoom: 7,
      maxZoom: 16,
      subdomains: "abcd",
    },
    frames,
    legendUrl: TEMPERATURE_LEGEND_URL,
    source: {
      name: `IMGW-PIB / ${definition.name}`,
      url: TEMPERATURE_SOURCE_URL,
      attribution: 'Prognoza &copy; <a href="https://imgw.pl/" target="_blank" rel="noreferrer">IMGW-PIB</a>',
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function parseTemperaturePointResponse(
  value: unknown,
  model: ResolvedTemperatureModelId,
  latitude: number,
  longitude: number,
  requestedTimestamp: string,
): TemperaturePointResponse {
  if (!isRecord(value) || !Array.isArray(value.Data)) throw new Error("Invalid IMGW point forecast response.");
  const requestedTime = Date.parse(requestedTimestamp);
  if (!Number.isFinite(requestedTime)) throw new Error("Invalid requested temperature timestamp.");

  const candidates = value.Data.flatMap((row) => {
    if (!isRecord(row) || typeof row.Date !== "string") return [];
    const timestamp = Date.parse(row.Date);
    const temperatureKelvin = Number(row.Temperature);
    if (!Number.isFinite(timestamp) || !Number.isFinite(temperatureKelvin)) return [];
    return [{ timestamp, temperatureKelvin }];
  });
  const nearest = candidates.reduce<(typeof candidates)[number] | null>((selected, candidate) => {
    if (!selected) return candidate;
    return Math.abs(candidate.timestamp - requestedTime) < Math.abs(selected.timestamp - requestedTime)
      ? candidate
      : selected;
  }, null);
  if (!nearest || Math.abs(nearest.timestamp - requestedTime) > 3 * 60 * 60 * 1000) {
    throw new Error("IMGW point forecast does not contain the selected temperature frame.");
  }

  return {
    latitude,
    longitude,
    timestamp: new Date(nearest.timestamp).toISOString(),
    temperatureC: Math.round((nearest.temperatureKelvin - 273.15) * 10) / 10,
    model,
    modelName: TEMPERATURE_MODEL_CONFIG[model].name,
  };
}
