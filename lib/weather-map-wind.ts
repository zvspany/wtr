import type { TranslationKey } from "@/lib/i18n";
import type {
  EncodedWindField,
  ResolvedWindModelId,
  WeatherMapBounds,
  WindField,
  WindModelId,
} from "@/types/weather-map";

export const ICON_EU_WIND_BOUNDS: WeatherMapBounds = [
  [29.5, -23.5],
  [70.5, 62.5],
];

export const GLOBAL_WIND_BOUNDS: WeatherMapBounds = [
  [-85, -180],
  [85, 180],
];

const ICON_GRID_STEP = 0.0625;
const ICON_GRID_ROWS = 657;
const ICON_GRID_COLUMNS = 1377;
const ICON_CHUNK_ROWS = 219;
const ICON_CHUNK_COLUMNS = 153;

export const WIND_MODELS = [
  {
    id: "auto",
    titleKey: "map.products.wind.auto.title",
    descriptionKey: "map.products.wind.auto.description",
  },
  {
    id: "icon-eu",
    titleKey: "map.products.wind.iconEu.title",
    descriptionKey: "map.products.wind.iconEu.description",
  },
  {
    id: "gfs",
    titleKey: "map.products.wind.gfs.title",
    descriptionKey: "map.products.wind.gfs.description",
  },
] as const satisfies ReadonlyArray<{
  id: WindModelId;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
}>;

export const WIND_MODEL_NAMES: Record<ResolvedWindModelId, string> = {
  "icon-eu": "ICON-EU 7 km",
  gfs: "GFS 0.25°",
};

export const WIND_SPEED_COLOR_STOPS = [
  { speed: 0, color: [57, 97, 132] },
  { speed: 3, color: [53, 139, 153] },
  { speed: 7, color: [66, 166, 128] },
  { speed: 12, color: [151, 190, 86] },
  { speed: 18, color: [226, 190, 70] },
  { speed: 25, color: [224, 124, 66] },
  { speed: 35, color: [187, 76, 103] },
  { speed: 45, color: [126, 74, 142] },
] as const;

export function isWindModel(value: unknown): value is WindModelId {
  return WIND_MODELS.some((model) => model.id === value);
}

export function getWindModel(model: WindModelId) {
  return WIND_MODELS.find((candidate) => candidate.id === model) ?? WIND_MODELS[0];
}

export function isWithinWindBounds(latitude: number, longitude: number, bounds = ICON_EU_WIND_BOUNDS) {
  const [[south, west], [north, east]] = bounds;
  return latitude >= south && latitude <= north && longitude >= west && longitude <= east;
}

export function resolveWindModel(
  model: WindModelId,
  latitude?: number | null,
  longitude?: number | null,
): ResolvedWindModelId {
  if (model !== "auto") return model;
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) return "icon-eu";
  return isWithinWindBounds(latitude, longitude) ? "icon-eu" : "gfs";
}

export function resolveWindViewportModel(model: WindModelId, bounds: WeatherMapBounds | null): WindModelId {
  if (model !== "auto" || !bounds) return model;
  const latitudeSpan = Math.abs(bounds[1][0] - bounds[0][0]);
  const longitudeSpan = Math.abs(bounds[1][1] - bounds[0][1]);
  return latitudeSpan >= 18 || longitudeSpan >= 25 ? "gfs" : "auto";
}

function normalizeLongitude(longitude: number) {
  if (longitude === 180) return 180;
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

export function normalizeWindRequestBounds(bounds: WeatherMapBounds, paddingRatio = 0.16): WeatherMapBounds {
  const [[rawSouth, rawWest], [rawNorth, rawEast]] = bounds;
  const south = Math.max(-85, Math.min(rawSouth, rawNorth));
  const north = Math.min(85, Math.max(rawSouth, rawNorth));
  const west = normalizeLongitude(rawWest);
  let east = normalizeLongitude(rawEast);
  if (east <= west) east += 360;

  const latitudePadding = Math.max(0.75, Math.min(6, (north - south) * paddingRatio));
  const longitudePadding = Math.max(0.75, Math.min(9, (east - west) * paddingRatio));
  const centerLatitude = (south + north) / 2;
  const centerLongitude = (west + east) / 2;
  const latitudeSpan = Math.min(52, north - south + latitudePadding * 2);
  const longitudeSpan = Math.min(82, east - west + longitudePadding * 2);

  return [
    [Math.max(-85, centerLatitude - latitudeSpan / 2), centerLongitude - longitudeSpan / 2],
    [Math.min(85, centerLatitude + latitudeSpan / 2), centerLongitude + longitudeSpan / 2],
  ];
}

export function selectWindGridStride(cols: number, rows: number, maximumPoints = 24_000) {
  if (cols <= 0 || rows <= 0 || maximumPoints <= 0) return 1;
  return Math.max(1, Math.ceil(Math.sqrt((cols * rows) / maximumPoints)));
}

export interface WindFieldRequest {
  id: string;
  bounds: WeatherMapBounds;
  stride?: number;
}

function iconGridIndex(value: number, origin: number, step: number, maximum: number) {
  return Math.max(0, Math.min(maximum, Math.floor((value - origin) / step)));
}

export function getWindFieldRequests(model: ResolvedWindModelId, bounds: WeatherMapBounds): WindFieldRequest[] {
  if (model !== "icon-eu") {
    const boundsKey = bounds
      .flat()
      .map((value) => value.toFixed(2))
      .join("-");
    return [{ id: `viewport-${boundsKey}`, bounds }];
  }

  const [[south, west], [north, east]] = bounds;
  const domainNorth = ICON_EU_WIND_BOUNDS[1][0];
  const domainWest = ICON_EU_WIND_BOUNDS[0][1];
  if (
    north < ICON_EU_WIND_BOUNDS[0][0] ||
    south > domainNorth ||
    east < domainWest ||
    west > ICON_EU_WIND_BOUNDS[1][1]
  ) {
    return [];
  }
  const northIndex = iconGridIndex(domainNorth - Math.min(domainNorth, north), 0, ICON_GRID_STEP, ICON_GRID_ROWS - 1);
  const southIndex = Math.max(
    northIndex,
    Math.min(
      ICON_GRID_ROWS - 1,
      Math.ceil((domainNorth - Math.max(ICON_EU_WIND_BOUNDS[0][0], south)) / ICON_GRID_STEP),
    ),
  );
  const westIndex = iconGridIndex(Math.max(domainWest, west), domainWest, ICON_GRID_STEP, ICON_GRID_COLUMNS - 1);
  const eastIndex = Math.max(
    westIndex,
    Math.min(
      ICON_GRID_COLUMNS - 1,
      Math.ceil((Math.min(ICON_EU_WIND_BOUNDS[1][1], east) - domainWest) / ICON_GRID_STEP),
    ),
  );
  if (northIndex > southIndex || westIndex > eastIndex) return [];

  const requestedRows = southIndex - northIndex + 1;
  const requestedColumns = eastIndex - westIndex + 1;
  const stride = selectWindGridStride(requestedColumns, requestedRows);
  const firstChunkRow = Math.floor(northIndex / ICON_CHUNK_ROWS);
  const lastChunkRow = Math.floor(southIndex / ICON_CHUNK_ROWS);
  const firstChunkColumn = Math.floor(westIndex / ICON_CHUNK_COLUMNS);
  const lastChunkColumn = Math.floor(eastIndex / ICON_CHUNK_COLUMNS);
  const requests: WindFieldRequest[] = [];

  for (let chunkRow = firstChunkRow; chunkRow <= lastChunkRow; chunkRow += 1) {
    const rowStart = chunkRow * ICON_CHUNK_ROWS;
    const rowEnd = Math.min(ICON_GRID_ROWS - 1, rowStart + ICON_CHUNK_ROWS - 1);
    for (let chunkColumn = firstChunkColumn; chunkColumn <= lastChunkColumn; chunkColumn += 1) {
      const columnStart = chunkColumn * ICON_CHUNK_COLUMNS;
      const columnEnd = Math.min(ICON_GRID_COLUMNS - 1, columnStart + ICON_CHUNK_COLUMNS - 1);
      requests.push({
        id: `${chunkRow}-${chunkColumn}-${stride}`,
        bounds: [
          [domainNorth - rowEnd * ICON_GRID_STEP, domainWest + columnStart * ICON_GRID_STEP],
          [domainNorth - rowStart * ICON_GRID_STEP, domainWest + columnEnd * ICON_GRID_STEP],
        ],
        stride,
      });
    }
  }
  return requests;
}

export function mergeWindFields(fields: WindField[]): WindField | null {
  if (!fields.length) return null;
  const reference = fields[0];
  const compatible = fields.filter(
    (field) =>
      field.model === reference.model &&
      field.timestamp === reference.timestamp &&
      Math.abs(field.deltaX - reference.deltaX) < 1e-9 &&
      Math.abs(field.deltaY - reference.deltaY) < 1e-9,
  );
  if (!compatible.length) return null;

  const west = Math.min(...compatible.map((field) => field.bounds[0][1]));
  const east = Math.max(...compatible.map((field) => field.bounds[1][1]));
  const north = Math.max(...compatible.map((field) => field.bounds[1][0]));
  const south = Math.min(...compatible.map((field) => field.bounds[0][0]));
  const deltaX = reference.deltaX;
  const deltaY = reference.deltaY;
  const cols = Math.round((east - west) / deltaX) + 1;
  const rows = Math.round((north - south) / Math.abs(deltaY)) + 1;
  const u = new Array<number>(cols * rows).fill(Number.NaN);
  const v = new Array<number>(cols * rows).fill(Number.NaN);

  for (const field of compatible) {
    const columnOffset = Math.round((field.bounds[0][1] - west) / deltaX);
    const rowOffset = Math.round((north - field.bounds[1][0]) / Math.abs(deltaY));
    for (let row = 0; row < field.rows; row += 1) {
      for (let column = 0; column < field.cols; column += 1) {
        const sourceIndex = row * field.cols + column;
        const targetIndex = (rowOffset + row) * cols + columnOffset + column;
        u[targetIndex] = field.u[sourceIndex];
        v[targetIndex] = field.v[sourceIndex];
      }
    }
  }

  return {
    ...reference,
    bounds: [
      [south, west],
      [north, east],
    ],
    cols,
    rows,
    deltaX,
    deltaY,
    u,
    v,
    minimumSpeed: Math.min(...compatible.map((field) => field.minimumSpeed)),
    maximumSpeed: Math.max(...compatible.map((field) => field.maximumSpeed)),
  };
}

export function getWindParticleVelocityScale(zoom: number, pixelsPerMetrePerSecond = 0.45) {
  const normalizedZoom = Math.max(0, Math.min(22, zoom));
  const degreesPerPixel = 360 / (256 * 2 ** normalizedZoom);
  return degreesPerPixel * pixelsPerMetrePerSecond;
}

export function getWindLatitudeCorrection(latitude: number) {
  return Math.max(0.1, Math.cos((Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180));
}

export function decodeWindField(payload: EncodedWindField): WindField {
  const decode = (encoded: string) => {
    const binary = globalThis.atob(encoded);
    const values = new Array<number>(binary.length / 2);
    const view = new DataView(new ArrayBuffer(binary.length));
    for (let index = 0; index < binary.length; index += 1) view.setUint8(index, binary.charCodeAt(index));
    for (let index = 0; index < values.length; index += 1) {
      const encodedValue = view.getInt16(index * 2, true);
      values[index] = encodedValue === payload.noDataValue ? Number.NaN : encodedValue * payload.scale;
    }
    return values;
  };

  return {
    layer: payload.layer,
    model: payload.model,
    modelName: payload.modelName,
    timestamp: payload.timestamp,
    runTimestamp: payload.runTimestamp,
    bounds: payload.bounds,
    cols: payload.cols,
    rows: payload.rows,
    deltaX: payload.deltaX,
    deltaY: payload.deltaY,
    u: decode(payload.u),
    v: decode(payload.v),
    minimumSpeed: payload.minimumSpeed,
    maximumSpeed: payload.maximumSpeed,
    source: payload.source,
  };
}

export function interpolateWindVector(field: WindField, longitude: number, latitude: number) {
  const [[south, west], [north, east]] = field.bounds;
  if (longitude < west || longitude > east || latitude < south || latitude > north) return null;
  const column = (longitude - west) / field.deltaX;
  const row = (north - latitude) / Math.abs(field.deltaY);
  const column0 = Math.max(0, Math.min(field.cols - 1, Math.floor(column)));
  const row0 = Math.max(0, Math.min(field.rows - 1, Math.floor(row)));
  const column1 = Math.min(field.cols - 1, column0 + 1);
  const row1 = Math.min(field.rows - 1, row0 + 1);
  const x = Math.max(0, Math.min(1, column - column0));
  const y = Math.max(0, Math.min(1, row - row0));
  const indexes = [
    row0 * field.cols + column0,
    row0 * field.cols + column1,
    row1 * field.cols + column0,
    row1 * field.cols + column1,
  ];
  if (indexes.some((index) => !Number.isFinite(field.u[index]) || !Number.isFinite(field.v[index]))) return null;
  const blend = (values: number[]) =>
    values[0] * (1 - x) * (1 - y) + values[1] * x * (1 - y) + values[2] * (1 - x) * y + values[3] * x * y;
  const u = blend(indexes.map((index) => field.u[index]));
  const v = blend(indexes.map((index) => field.v[index]));
  return { u, v, speed: Math.hypot(u, v) };
}

export function getMeteorologicalWindDirection(u: number, v: number) {
  return ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360;
}

export function getWindFieldColor(speed: number, alpha = 1) {
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  const upperIndex = WIND_SPEED_COLOR_STOPS.findIndex((stop) => speed <= stop.speed);
  if (upperIndex <= 0) {
    const [red, green, blue] = WIND_SPEED_COLOR_STOPS[0].color;
    return `rgba(${red}, ${green}, ${blue}, ${clampedAlpha})`;
  }
  if (upperIndex === -1) {
    const [red, green, blue] = WIND_SPEED_COLOR_STOPS.at(-1)!.color;
    return `rgba(${red}, ${green}, ${blue}, ${clampedAlpha})`;
  }
  const lower = WIND_SPEED_COLOR_STOPS[upperIndex - 1];
  const upper = WIND_SPEED_COLOR_STOPS[upperIndex];
  const ratio = (speed - lower.speed) / (upper.speed - lower.speed);
  const color = lower.color.map((value, index) => Math.round(value + (upper.color[index] - value) * ratio));
  return `rgba(${color[0]}, ${color[1]}, ${color[2]}, ${clampedAlpha})`;
}
