import type { TranslationKey } from "@/lib/i18n";
import type {
  RadarDataset,
  RadarProductId,
  WeatherMapBounds,
  WeatherMapFrame,
  WeatherMapLayerId,
  WeatherMapRenderMode,
} from "@/types/weather-map";

const RADAR_IMAGE_HOST = /^res\d+\.imgw\.pl$/i;
const RADAR_SOURCE_URL = "https://meteo.imgw.pl/dyn/?group=radar";

export const RADAR_BOUNDS: WeatherMapBounds = [
  [48.1334, 11.8129],
  [56.1865, 25.1576],
];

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

export const WEATHER_MAP_LAYERS = [
  {
    id: "radar",
    titleKey: "map.layers.radar",
    renderMode: "image-overlay",
    defaultProduct: "sri",
    products: RADAR_PRODUCTS,
  },
] as const satisfies ReadonlyArray<{
  id: WeatherMapLayerId;
  titleKey: TranslationKey;
  renderMode: WeatherMapRenderMode;
  defaultProduct: RadarProductId;
  products: typeof RADAR_PRODUCTS;
}>;

export function isRadarProduct(value: unknown): value is RadarProductId {
  return RADAR_PRODUCTS.some((product) => product.id === value);
}

export function getRadarProduct(productId: RadarProductId) {
  return RADAR_PRODUCTS.find((product) => product.id === productId) ?? RADAR_PRODUCTS[0];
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

function parseRadarFrame(value: unknown, product: RadarProductId): WeatherMapFrame | null {
  if (!isRecord(value)) return null;
  const timestamp = parseUnixTimestamp(value.date);
  const imageUrl = normalizeRadarImageUrl(value.url, product);
  if (!timestamp || !imageUrl) return null;

  const valid = isRecord(value.valid) ? value.valid : {};
  return {
    id: typeof value.id === "number" && Number.isFinite(value.id) ? value.id : 0,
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
  const uniqueFrames = new Map<string, WeatherMapFrame>();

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
