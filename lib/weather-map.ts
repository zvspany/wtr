import type { TranslationKey } from "@/lib/i18n";
import type { MeteoObservation } from "@/types/imgw";
import type {
  CurrentObservationDataset,
  CurrentObservationProductId,
  LightningDataset,
  LightningProductId,
  RadarDataset,
  RadarProductId,
  SatelliteDataset,
  SatelliteProductId,
  WeatherMapBounds,
  WeatherMapFrame,
  WeatherMapImageFrame,
  WeatherMapLayerId,
  WeatherMapProductId,
  WeatherMapRenderMode,
  WeatherMapTileFrame,
  WarningMapProductId,
} from "@/types/weather-map";
import { TEMPERATURE_MODELS } from "@/lib/weather-map-temperature";
import { WIND_MODELS } from "@/lib/weather-map-wind";

const RADAR_IMAGE_HOST = /^res\d+\.imgw\.pl$/i;
const RADAR_SOURCE_URL = "https://meteo.imgw.pl/dyn/?group=radar";
const SATELLITE_SOURCE_URL = "https://meteo.imgw.pl/dyn/?group=sat";
const LIGHTNING_SOURCE_URL = "https://meteo.imgw.pl/dyn/?group=radar&param=cmax&perun=true";
const CURRENT_OBSERVATIONS_SOURCE_URL = "https://danepubliczne.imgw.pl/api/data/meteo";
const SATELLITE_TILE_HOST = "https://tilesources-{s}.imgw.pl";
const SATELLITE_FRAME_LIMIT = 24;
const LIGHTNING_FRAME_LIMIT = 96;
const CURRENT_OBSERVATION_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export const RADAR_BOUNDS: WeatherMapBounds = [
  [48.1334, 11.8129],
  [56.1865, 25.1576],
];

export const SATELLITE_BOUNDS: WeatherMapBounds = [
  [0, -90],
  [85.06, 140],
];

export const LIGHTNING_BOUNDS = SATELLITE_BOUNDS;

export const CURRENT_OBSERVATION_BOUNDS: WeatherMapBounds = [
  [48.8, 13.8],
  [55.1, 24.3],
];

export const CURRENT_OBSERVATION_PRODUCTS = [
  {
    id: "temperature",
    titleKey: "map.products.current.temperature.title",
    descriptionKey: "map.products.current.temperature.description",
  },
  {
    id: "wind",
    titleKey: "map.products.current.wind.title",
    descriptionKey: "map.products.current.wind.description",
  },
] as const satisfies ReadonlyArray<{
  id: CurrentObservationProductId;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
}>;

export const RADAR_PRODUCTS = [
  {
    id: "sri",
    titleKey: "map.products.sri.title",
    descriptionKey: "map.products.sri.description",
    unit: "mm/h",
    legendUrl: "https://tilesources-b.imgw.pl/legends/sri.png",
  },
  {
    id: "cmax",
    titleKey: "map.products.cmax.title",
    descriptionKey: "map.products.cmax.description",
    unit: "dBZ",
    legendUrl: "https://tilesources-b.imgw.pl/legends/cmax.png",
  },
] as const satisfies ReadonlyArray<{
  id: RadarProductId;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  unit: RadarDataset["unit"];
  legendUrl: string;
}>;

export const SATELLITE_PRODUCTS = [
  {
    id: "clouds",
    sourceProduct: "mtg-hrv-eurol",
    titleKey: "map.products.satellite.clouds.title",
    descriptionKey: "map.products.satellite.clouds.description",
    legendUrl: "https://tilesources-b.imgw.pl/legends/mtg-hrv-eurol.png",
    displayShiftMinutes: 10,
  },
  {
    id: "color",
    sourceProduct: "mtg-natural-color",
    titleKey: "map.products.satellite.color.title",
    descriptionKey: "map.products.satellite.color.description",
    legendUrl: "https://tilesources-b.imgw.pl/legends/mtg-natural-color.png",
    displayShiftMinutes: 10,
  },
  {
    id: "microphysics",
    sourceProduct: "mtg-day-night-microphysics",
    titleKey: "map.products.satellite.microphysics.title",
    descriptionKey: "map.products.satellite.microphysics.description",
    legendUrl: "https://tilesources-b.imgw.pl/legends/mtg-day-night-microphysics.png",
    displayShiftMinutes: 10,
  },
  {
    id: "water-vapor",
    sourceProduct: "mtg-wv-63",
    titleKey: "map.products.satellite.waterVapor.title",
    descriptionKey: "map.products.satellite.waterVapor.description",
    legendUrl: "https://tilesources-b.imgw.pl/legends/mtg-wv-63.png",
    displayShiftMinutes: 10,
  },
] as const satisfies ReadonlyArray<{
  id: SatelliteProductId;
  sourceProduct: string;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  legendUrl: string;
  displayShiftMinutes: number;
}>;

export const LIGHTNING_PRODUCTS = [
  {
    id: "perun",
    titleKey: "map.products.lightning.perun.title",
    descriptionKey: "map.products.lightning.perun.description",
    legendUrl: null,
  },
] as const satisfies ReadonlyArray<{
  id: LightningProductId;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  legendUrl: null;
}>;

export const WARNING_MAP_PRODUCTS = [
  {
    id: "meteo",
    titleKey: "map.products.warnings.meteo.title",
    descriptionKey: "map.products.warnings.meteo.description",
  },
  {
    id: "hydro",
    titleKey: "map.products.warnings.hydro.title",
    descriptionKey: "map.products.warnings.hydro.description",
  },
] as const satisfies ReadonlyArray<{
  id: WarningMapProductId;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
}>;

export const WEATHER_MAP_LAYERS = [
  {
    id: "current",
    titleKey: "map.layers.current",
    renderMode: "markers",
    defaultProduct: "temperature",
    products: CURRENT_OBSERVATION_PRODUCTS,
  },
  {
    id: "temperature",
    titleKey: "map.layers.temperature",
    renderMode: "tile",
    defaultProduct: "auto",
    products: TEMPERATURE_MODELS,
  },
  {
    id: "wind",
    titleKey: "map.layers.wind",
    renderMode: "wind-field",
    defaultProduct: "auto",
    products: WIND_MODELS,
  },
  {
    id: "radar",
    titleKey: "map.layers.radar",
    renderMode: "image-overlay",
    defaultProduct: "sri",
    products: RADAR_PRODUCTS,
  },
  {
    id: "satellite",
    titleKey: "map.layers.satellite",
    renderMode: "tile",
    defaultProduct: "clouds",
    products: SATELLITE_PRODUCTS,
  },
  {
    id: "lightning",
    titleKey: "map.layers.lightning",
    renderMode: "tile",
    defaultProduct: "perun",
    products: LIGHTNING_PRODUCTS,
  },
  {
    id: "warnings",
    titleKey: "map.layers.warnings",
    renderMode: "geojson",
    defaultProduct: "meteo",
    products: WARNING_MAP_PRODUCTS,
  },
] as const satisfies ReadonlyArray<{
  id: WeatherMapLayerId;
  titleKey: TranslationKey;
  renderMode: WeatherMapRenderMode;
  defaultProduct: WeatherMapProductId;
  products: ReadonlyArray<{ id: WeatherMapProductId }>;
}>;

export function isWeatherMapLayer(value: unknown): value is WeatherMapLayerId {
  return WEATHER_MAP_LAYERS.some((layer) => layer.id === value);
}

export function getTimelineNowPosition(frames: WeatherMapFrame[], now: number) {
  if (frames.length < 2 || !Number.isFinite(now)) return null;
  const timestamps = frames.map((frame) => Date.parse(frame.timestamp));
  const start = timestamps[0];
  const end = timestamps[timestamps.length - 1];
  if (!timestamps.every(Number.isFinite) || end <= start || now < start || now > end) {
    return null;
  }

  const upperIndex = timestamps.findIndex((timestamp) => timestamp >= now);
  if (upperIndex <= 0) return 0;

  const lowerIndex = upperIndex - 1;
  const interval = timestamps[upperIndex] - timestamps[lowerIndex];
  const intervalProgress = interval > 0 ? (now - timestamps[lowerIndex]) / interval : 0;
  const sliderIndex = lowerIndex + intervalProgress;
  return (sliderIndex / (frames.length - 1)) * 100;
}

export function isRadarProduct(value: unknown): value is RadarProductId {
  return RADAR_PRODUCTS.some((product) => product.id === value);
}

export function isCurrentObservationProduct(value: unknown): value is CurrentObservationProductId {
  return CURRENT_OBSERVATION_PRODUCTS.some((product) => product.id === value);
}

export function getCurrentObservationProduct(productId: CurrentObservationProductId) {
  return CURRENT_OBSERVATION_PRODUCTS.find((product) => product.id === productId) ?? CURRENT_OBSERVATION_PRODUCTS[0];
}

export function getRadarProduct(productId: RadarProductId) {
  return RADAR_PRODUCTS.find((product) => product.id === productId) ?? RADAR_PRODUCTS[0];
}

export function isSatelliteProduct(value: unknown): value is SatelliteProductId {
  return SATELLITE_PRODUCTS.some((product) => product.id === value);
}

export function getSatelliteProduct(productId: SatelliteProductId) {
  return SATELLITE_PRODUCTS.find((product) => product.id === productId) ?? SATELLITE_PRODUCTS[0];
}

export function isLightningProduct(value: unknown): value is LightningProductId {
  return LIGHTNING_PRODUCTS.some((product) => product.id === value);
}

export function getLightningProduct(productId: LightningProductId) {
  return LIGHTNING_PRODUCTS.find((product) => product.id === productId) ?? LIGHTNING_PRODUCTS[0];
}

export function getWarningMapProduct(productId: WarningMapProductId) {
  return WARNING_MAP_PRODUCTS.find((product) => product.id === productId) ?? WARNING_MAP_PRODUCTS[0];
}

function getObservationMeasurement(observation: MeteoObservation, product: CurrentObservationProductId) {
  return product === "temperature"
    ? { value: observation.temperature, measuredAt: observation.temperatureMeasuredAt }
    : { value: observation.windSpeed, measuredAt: observation.windMeasuredAt };
}

export function createCurrentObservationDataset(
  observations: MeteoObservation[],
  product: CurrentObservationProductId,
): CurrentObservationDataset {
  const usableObservations = observations.flatMap((observation) => {
    const measurement = getObservationMeasurement(observation, product);
    if (measurement.value === null || !measurement.measuredAt) return [];
    const measuredAt = Date.parse(measurement.measuredAt);
    return Number.isFinite(measuredAt) ? [{ observation, measuredAt }] : [];
  });
  const latestMeasurement = usableObservations.reduce(
    (latest, candidate) => Math.max(latest, candidate.measuredAt),
    Number.NEGATIVE_INFINITY,
  );
  const latestMeasuredAt = Number.isFinite(latestMeasurement) ? new Date(latestMeasurement).toISOString() : null;
  const cutoff = latestMeasurement - CURRENT_OBSERVATION_MAX_AGE_MS;

  return {
    layer: "current",
    product,
    renderMode: "markers",
    intervalMinutes: 10,
    unit: null,
    bounds: CURRENT_OBSERVATION_BOUNDS,
    frames: [],
    observations: usableObservations
      .filter(({ measuredAt }) => measuredAt >= cutoff)
      .map(({ observation }) => observation),
    latestMeasuredAt,
    legendUrl: null,
    source: {
      name: "IMGW-PIB / stacje meteorologiczne",
      url: CURRENT_OBSERVATIONS_SOURCE_URL,
      attribution: 'Pomiary &copy; <a href="https://imgw.pl/" target="_blank" rel="noreferrer">IMGW-PIB</a>',
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseUnixTimestamp(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeRadarImageUrl(value: unknown, product: RadarProductId) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const expectedPath = `/products/radars/img/pl/${product}/`;
    if (!RADAR_IMAGE_HOST.test(url.hostname) || !url.pathname.startsWith(expectedPath)) return null;
    url.protocol = "https:";
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function parseRadarFrame(value: unknown, product: RadarProductId): WeatherMapImageFrame | null {
  if (!isRecord(value)) return null;
  const timestamp = parseUnixTimestamp(value.date);
  const imageUrl = normalizeRadarImageUrl(value.url, product);
  if (!timestamp || !imageUrl) return null;

  const valid = isRecord(value.valid) ? value.valid : {};
  return {
    id: typeof value.id === "number" && Number.isFinite(value.id) ? value.id : 0,
    renderMode: "image-overlay",
    timestamp,
    validFrom: parseUnixTimestamp(valid.from) ?? timestamp,
    validTo: parseUnixTimestamp(valid.to) ?? timestamp,
    imageUrl,
  };
}

export function parseRadarResponse(value: unknown, product: RadarProductId): RadarDataset {
  if (!isRecord(value) || !isRecord(value[product])) throw new Error("Invalid IMGW radar response.");
  const payload = value[product];
  const productDefinition = getRadarProduct(product);
  const interval = Number(payload.interval);
  const intervalMinutes = Number.isFinite(interval) && interval > 0 && interval <= 60 ? interval : 5;
  const uniqueFrames = new Map<string, WeatherMapImageFrame>();

  if (Array.isArray(payload.list)) {
    for (const candidate of payload.list) {
      const frame = parseRadarFrame(candidate, product);
      if (frame) uniqueFrames.set(frame.timestamp, frame);
    }
  }

  const frames = [...uniqueFrames.values()].sort((left, right) => left.timestamp.localeCompare(right.timestamp));
  if (!frames.length) throw new Error("IMGW radar response does not contain usable frames.");

  return {
    layer: "radar",
    product,
    renderMode: "image-overlay",
    intervalMinutes,
    unit: productDefinition.unit,
    bounds: RADAR_BOUNDS,
    frames,
    legendUrl: productDefinition.legendUrl,
    source: { name: "IMGW-PIB", url: RADAR_SOURCE_URL },
  };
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
    .filter((interval) => Number.isFinite(interval) && interval > 0 && interval <= 60)
    .sort((left, right) => left - right);
  return intervals.length ? intervals[Math.floor(intervals.length / 2)] : 10;
}

export function parseSatelliteCatalog(value: unknown, product: SatelliteProductId): SatelliteDataset {
  if (typeof value !== "string") throw new Error("Invalid IMGW satellite catalog.");
  const productDefinition = getSatelliteProduct(product);
  const escapedSourceProduct = productDefinition.sourceProduct.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const framePattern = new RegExp(`title=["']sat-${escapedSourceProduct}-(\\d{8}T\\d{6}Z)["']`, "g");
  const uniqueFrames = new Map<string, WeatherMapTileFrame>();

  for (const match of value.matchAll(framePattern)) {
    const sourceTimestamp = match[1];
    const sourceDate = parseCompactUtcTimestamp(sourceTimestamp);
    if (!sourceDate) continue;
    const displayDate = new Date(sourceDate.getTime() + productDefinition.displayShiftMinutes * 60_000);
    const timestamp = displayDate.toISOString();
    const tileUrlTemplate = `${SATELLITE_TILE_HOST}/tileserver.php?/index.json?/sat-${productDefinition.sourceProduct}-${sourceTimestamp}/{z}/{y}/{x}.png`;

    uniqueFrames.set(timestamp, {
      id: `${productDefinition.sourceProduct}-${sourceTimestamp}`,
      renderMode: "tile",
      timestamp,
      sourceTimestamp: sourceDate.toISOString(),
      validFrom: timestamp,
      validTo: timestamp,
      tileUrlTemplate,
    });
  }

  const frames = [...uniqueFrames.values()]
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp))
    .slice(-SATELLITE_FRAME_LIMIT);
  if (!frames.length) throw new Error("IMGW satellite catalog does not contain usable frames.");
  const attributionYear = frames.at(-1)?.timestamp.slice(0, 4) ?? new Date().getUTCFullYear().toString();

  return {
    layer: "satellite",
    product,
    renderMode: "tile",
    intervalMinutes: calculateFrameInterval(frames),
    unit: null,
    bounds: SATELLITE_BOUNDS,
    tileOptions: {
      minNativeZoom: 4,
      maxNativeZoom: 6,
      maxZoom: 16,
      subdomains: "abcd",
    },
    frames,
    legendUrl: productDefinition.legendUrl,
    source: {
      name: "IMGW-PIB / EUMETSAT",
      url: SATELLITE_SOURCE_URL,
      attribution: `Meteosat &copy; <a href="https://www.eumetsat.int/" target="_blank" rel="noreferrer">EUMETSAT ${attributionYear}</a> · <a href="https://meteo.imgw.pl/" target="_blank" rel="noreferrer">IMGW-PIB</a>`,
    },
  };
}

export function parseLightningCatalog(value: unknown): LightningDataset {
  if (typeof value !== "string") throw new Error("Invalid IMGW lightning catalog.");
  const framePattern = /title=["']lightnings-5-minute-base-(\d{8}T\d{6}Z)["']/g;
  const uniqueFrames = new Map<string, WeatherMapTileFrame>();

  for (const match of value.matchAll(framePattern)) {
    const sourceTimestamp = match[1];
    const sourceDate = parseCompactUtcTimestamp(sourceTimestamp);
    if (!sourceDate) continue;
    const timestamp = sourceDate.toISOString();
    const tileUrlTemplate = `${SATELLITE_TILE_HOST}/tileserver.php?/index.json?/lightnings-5-minute-base-${sourceTimestamp}/{z}/{y}/{x}.png`;

    uniqueFrames.set(timestamp, {
      id: `perun-${sourceTimestamp}`,
      renderMode: "tile",
      timestamp,
      sourceTimestamp: timestamp,
      validFrom: timestamp,
      validTo: timestamp,
      tileUrlTemplate,
    });
  }

  const frames = [...uniqueFrames.values()]
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp))
    .slice(-LIGHTNING_FRAME_LIMIT);
  if (!frames.length) throw new Error("IMGW lightning catalog does not contain usable frames.");
  const productDefinition = getLightningProduct("perun");

  return {
    layer: "lightning",
    product: "perun",
    renderMode: "tile",
    intervalMinutes: calculateFrameInterval(frames),
    unit: null,
    bounds: LIGHTNING_BOUNDS,
    tileOptions: {
      maxNativeZoom: 9,
      maxZoom: 16,
      subdomains: "abcd",
    },
    frames,
    legendUrl: productDefinition.legendUrl,
    source: {
      name: "IMGW-PIB / PERUN",
      url: LIGHTNING_SOURCE_URL,
      attribution: 'Wyładowania &copy; <a href="https://meteo.imgw.pl/" target="_blank" rel="noreferrer">IMGW-PIB</a>',
    },
  };
}
