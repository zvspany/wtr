import { readLimitedBytes } from "@/lib/request-validation";
import { ByteLruCache } from "@/lib/byte-lru-cache";
import { assertWindGrid, MAX_WIND_SOURCE_POINTS, validateWindFieldRequest } from "@/lib/wind-request-validation";
import { IcechunkStore } from "icechunk-js";
import { get, open, root, slice, withByteCaching } from "zarrita";
import { getCachedWindField } from "@/lib/server-wind-cache";
import {
  GLOBAL_WIND_BOUNDS,
  ICON_EU_WIND_BOUNDS,
  selectWindGridStride,
  WIND_MODEL_NAMES,
} from "@/lib/weather-map-wind";
import type {
  EncodedWindField,
  ResolvedWindModelId,
  WeatherMapBounds,
  WeatherMapWindFrame,
  WindDataset,
  WindModelId,
} from "@/types/weather-map";

const ICON_EU_REPOSITORY_URL =
  "https://dynamical-dwd-icon-eu.s3.us-west-2.amazonaws.com/dwd-icon-eu-forecast-5-day/v0.2.0.icechunk";
const ICON_EU_SOURCE_URL = "https://dynamical.org/catalog/dwd-icon-eu-forecast-5-day/";
const NOAA_GFS_ROOT = "https://nomads.ncep.noaa.gov/pub/data/nccf/com/gfs/prod";
const NOAA_GFS_FILTER = "https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_0p25.pl";
const NOAA_GFS_SOURCE_URL = "https://www.ncei.noaa.gov/products/weather-climate-models/global-forecast";
const CATALOG_TTL_MS = 5 * 60 * 1000;
const WIND_FIELD_SCALE = 0.01;
const WIND_FIELD_NO_DATA = -32_768;
const ICON_STEP = 0.0625;
const GFS_STEP = 0.25;

const configuredByteCacheMb = Number(process.env.WTR_WIND_BYTE_CACHE_MB ?? 96);
const iconByteCache = new ByteLruCache<Uint8Array | undefined>(
  (Number.isFinite(configuredByteCacheMb) && configuredByteCacheMb > 0 ? Math.min(configuredByteCacheMb, 256) : 96) *
    1024 *
    1024,
  (value) => value?.byteLength ?? 0,
);

function wrapIconStore(store: IcechunkStore) {
  const signal = (existing?: AbortSignal) =>
    existing ? AbortSignal.any([existing, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000);
  return withByteCaching(
    {
      get: (...[key, options]: Parameters<IcechunkStore["get"]>) => store.get(key, { signal: signal(options?.signal) }),
      getRange: (...[key, range, options]: Parameters<IcechunkStore["getRange"]>) =>
        store.getRange(key, range, { signal: signal(options?.signal) }),
    },
    { cache: iconByteCache },
  );
}

type CachedIconStore = ReturnType<typeof wrapIconStore>;

interface IconCatalogCache {
  expiresAt: number;
  store: CachedIconStore;
  initTimes: number[];
  leadSeconds: number[];
}

interface DatasetCacheEntry {
  expiresAt: number;
  dataset: WindDataset;
}

interface DecodedGfsWind {
  cols: number;
  rows: number;
  firstLatitude: number;
  lastLatitude: number;
  firstLongitude: number;
  lastLongitude: number;
  scansNorthward: boolean;
  u: Float32Array;
  v: Float32Array;
}

let iconCatalogCache: IconCatalogCache | null = null;
let iconCatalogRequest: Promise<IconCatalogCache> | null = null;
const datasetCache = new Map<string, DatasetCacheEntry>();
const datasetRequests = new Map<string, Promise<WindDataset>>();

function asNumbers(values: ArrayLike<number | bigint>) {
  return Array.from(values, (value) => Number(value));
}

function createDataView(bytes: Uint8Array) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function readSignedMagnitude16(bytes: Uint8Array, offset: number) {
  const value = createDataView(bytes).getUint16(offset, false);
  return value & 0x8000 ? -(value & 0x7fff) : value;
}

function readSignedMagnitude32(bytes: Uint8Array, offset: number) {
  const value = createDataView(bytes).getUint32(offset, false);
  const magnitude = value & 0x7fffffff;
  return value & 0x80000000 ? -magnitude : magnitude;
}

function getGribSections(message: Uint8Array) {
  const sections = new Map<number, Uint8Array>();
  let offset = 16;
  while (offset < message.length - 4) {
    if (offset + 5 > message.length) throw new Error("Truncated GRIB2 section header.");
    const length = createDataView(message.subarray(offset)).getUint32(0, false);
    if (length < 5 || offset + length > message.length) throw new Error("Invalid GRIB2 section length.");
    const section = message.subarray(offset, offset + length);
    sections.set(section[4], section);
    offset += length;
  }
  return sections;
}

function splitGribMessages(bytes: Uint8Array) {
  const messages: Uint8Array[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    if (
      offset + 16 > bytes.length ||
      String.fromCharCode(...bytes.subarray(offset, offset + 4)) !== "GRIB" ||
      bytes[offset + 7] !== 2
    ) {
      throw new Error("NOAA response contains an invalid GRIB2 message.");
    }
    const length = Number(createDataView(bytes.subarray(offset)).getBigUint64(8, false));
    if (!Number.isSafeInteger(length) || length < 20 || offset + length > bytes.length) {
      throw new Error("NOAA response contains an invalid GRIB2 message length.");
    }
    const message = bytes.subarray(offset, offset + length);
    if (String.fromCharCode(...message.subarray(message.length - 4)) !== "7777") {
      throw new Error("NOAA response contains an incomplete GRIB2 message.");
    }
    messages.push(message);
    offset += length;
  }
  return messages;
}

function decodeSimplePackedValues(sections: Map<number, Uint8Array>) {
  const representation = sections.get(5);
  const bitmap = sections.get(6);
  const data = sections.get(7);
  if (!representation || !bitmap || !data) throw new Error("GRIB2 data sections are incomplete.");
  const representationView = createDataView(representation);
  const pointCount = representationView.getUint32(5, false);
  const template = representationView.getUint16(9, false);
  if (template !== 0) throw new Error(`Unsupported GFS GRIB2 packing template ${template}.`);
  if (bitmap[5] !== 255) throw new Error("GFS wind field unexpectedly contains a bitmap.");

  const referenceValue = representationView.getFloat32(11, false);
  const binaryScale = readSignedMagnitude16(representation, 15);
  const decimalScale = readSignedMagnitude16(representation, 17);
  const bitsPerValue = representation[19];
  assertWindGrid(pointCount, 1, MAX_WIND_SOURCE_POINTS);
  if (bitsPerValue > 32) throw new Error("Invalid GFS bit depth.");
  const values = new Float32Array(pointCount);
  const binaryMultiplier = 2 ** binaryScale;
  const decimalDivisor = 10 ** decimalScale;
  let bitOffset = 0;
  for (let index = 0; index < pointCount; index += 1) {
    let packedValue = 0;
    for (let bit = 0; bit < bitsPerValue; bit += 1) {
      const byte = data[5 + Math.floor(bitOffset / 8)];
      if (byte === undefined) throw new Error("GFS wind field is truncated.");
      packedValue = packedValue * 2 + ((byte >> (7 - (bitOffset % 8))) & 1);
      bitOffset += 1;
    }
    values[index] = (referenceValue + packedValue * binaryMultiplier) / decimalDivisor;
  }
  return values;
}

function decodeGfsWind(bytes: Uint8Array): DecodedGfsWind {
  let grid: Omit<DecodedGfsWind, "u" | "v"> | null = null;
  let u: Float32Array | null = null;
  let v: Float32Array | null = null;

  for (const message of splitGribMessages(bytes)) {
    const sections = getGribSections(message);
    const gridDefinition = sections.get(3);
    const productDefinition = sections.get(4);
    if (!gridDefinition || !productDefinition) continue;
    const gridView = createDataView(gridDefinition);
    if (gridView.getUint16(12, false) !== 0) throw new Error("Unsupported GFS grid projection.");
    const cols = gridView.getUint32(30, false);
    const rows = gridView.getUint32(34, false);
    assertWindGrid(cols, rows, MAX_WIND_SOURCE_POINTS);
    const scanningMode = gridDefinition[71];
    if ((scanningMode & 0x20) !== 0 || (scanningMode & 0x10) !== 0) {
      throw new Error("Unsupported GFS grid scanning mode.");
    }
    const nextGrid = {
      cols,
      rows,
      firstLatitude: readSignedMagnitude32(gridDefinition, 46) / 1_000_000,
      firstLongitude: gridView.getUint32(50, false) / 1_000_000,
      lastLatitude: readSignedMagnitude32(gridDefinition, 55) / 1_000_000,
      lastLongitude: gridView.getUint32(59, false) / 1_000_000,
      scansNorthward: (scanningMode & 0x40) !== 0,
    };
    if (grid && (grid.cols !== nextGrid.cols || grid.rows !== nextGrid.rows)) {
      throw new Error("GFS wind components use incompatible grids.");
    }
    grid = nextGrid;

    const category = productDefinition[9];
    const parameter = productDefinition[10];
    if (category !== 2 || (parameter !== 2 && parameter !== 3)) continue;
    const values = decodeSimplePackedValues(sections);
    if (values.length !== cols * rows) throw new Error("GFS wind component has an invalid point count.");
    if ((scanningMode & 0x80) !== 0) {
      for (let row = 0; row < rows; row += 1) {
        values.subarray(row * cols, (row + 1) * cols).reverse();
      }
    }
    if (parameter === 2) u = values;
    else v = values;
  }

  if (!grid || !u || !v) throw new Error("NOAA response does not contain both GFS wind components.");
  return { ...grid, u, v };
}

async function readCoordinate(store: CachedIconStore, name: string) {
  const array = await open(root(store).resolve(`/${name}`), { kind: "array" });
  const result = await get(array);
  return asNumbers(result.data as ArrayLike<number | bigint>);
}

async function getIconCatalog() {
  if (iconCatalogCache && iconCatalogCache.expiresAt > Date.now()) return iconCatalogCache;
  if (iconCatalogRequest) return iconCatalogRequest;
  iconCatalogRequest = (async () => {
    const baseStore = await IcechunkStore.open(ICON_EU_REPOSITORY_URL, {
      branch: "main",
      signal: AbortSignal.timeout(15_000),
      maxManifestCacheSize: 2,
    });
    const store = wrapIconStore(baseStore);
    const [initTimes, leadSeconds] = await Promise.all([
      readCoordinate(store, "init_time"),
      readCoordinate(store, "lead_time"),
    ]);
    if (!initTimes.length || !leadSeconds.length) {
      throw new Error("ICON-EU catalog does not contain forecast times.");
    }
    const catalog = { store, initTimes, leadSeconds, expiresAt: Date.now() + CATALOG_TTL_MS };
    iconCatalogCache = catalog;
    return catalog;
  })();
  try {
    return await iconCatalogRequest;
  } finally {
    iconCatalogRequest = null;
  }
}

function createWindFrame(model: ResolvedWindModelId, runTime: number, forecastHour: number): WeatherMapWindFrame {
  const timestamp = new Date(runTime + forecastHour * 60 * 60 * 1000).toISOString();
  return {
    id: `${model}-${runTime}-${forecastHour}`,
    renderMode: "wind-field",
    timestamp,
    runTimestamp: new Date(runTime).toISOString(),
    forecastHour,
    validFrom: timestamp,
    validTo: timestamp,
  };
}

function calculateFrameInterval(frames: WeatherMapWindFrame[]) {
  const intervals = frames
    .slice(1)
    .map((frame, index) => (Date.parse(frame.timestamp) - Date.parse(frames[index].timestamp)) / 60_000)
    .filter((value) => Number.isFinite(value) && value > 0)
    .sort((left, right) => left - right);
  return intervals.length ? intervals[Math.floor(intervals.length / 2)] : 180;
}

async function getIconDataset(product: WindModelId): Promise<WindDataset> {
  const catalog = await getIconCatalog();
  const runTime = catalog.initTimes.at(-1)! * 1000;
  const frames = catalog.leadSeconds
    .filter((seconds) => Number.isFinite(seconds) && seconds >= 0)
    .map((seconds) => createWindFrame("icon-eu", runTime, seconds / 3600));
  return {
    layer: "wind",
    product,
    model: "icon-eu",
    modelName: WIND_MODEL_NAMES["icon-eu"],
    renderMode: "wind-field",
    intervalMinutes: calculateFrameInterval(frames),
    unit: "m/s",
    bounds: ICON_EU_WIND_BOUNDS,
    frames,
    legendUrl: null,
    source: {
      name: "DWD ICON-EU / dynamical.org",
      url: ICON_EU_SOURCE_URL,
      attribution:
        'Wiatr &copy; <a href="https://www.dwd.de/" target="_blank" rel="noreferrer">DWD</a>, przetwarzanie <a href="https://dynamical.org/" target="_blank" rel="noreferrer">dynamical.org</a>',
    },
  };
}

function getUtcRunCandidates(now = new Date()) {
  const rounded = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    Math.floor(now.getUTCHours() / 6) * 6,
  );
  return Array.from({ length: 10 }, (_, index) => new Date(rounded - index * 6 * 60 * 60 * 1000));
}

function formatGfsRun(run: Date) {
  const date = `${run.getUTCFullYear()}${String(run.getUTCMonth() + 1).padStart(2, "0")}${String(run.getUTCDate()).padStart(2, "0")}`;
  const hour = String(run.getUTCHours()).padStart(2, "0");
  return { date, hour };
}

export function parseGfsForecastHours(value: string, runHour: string) {
  const escapedHour = runHour.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`gfs\\.t${escapedHour}z\\.pgrb2\\.0p25\\.f(\\d{3})`, "g");
  return [...new Set([...value.matchAll(pattern)].map((match) => Number(match[1])))]
    .filter((hour) => Number.isFinite(hour) && hour >= 0 && hour <= 120 && hour % 3 === 0)
    .sort((left, right) => left - right);
}

async function findLatestGfsRun() {
  const signal = AbortSignal.timeout(15_000);
  for (const run of getUtcRunCandidates()) {
    const { date, hour } = formatGfsRun(run);
    const directory = `${NOAA_GFS_ROOT}/gfs.${date}/${hour}/atmos/`;
    const response = await fetch(directory, { cache: "no-store", signal, headers: { Accept: "text/html" } });
    if (!response.ok) continue;
    const forecastHours = parseGfsForecastHours(
      (await readLimitedBytes(response, 2 * 1024 * 1024)).toString("utf8"),
      hour,
    );
    if (forecastHours.length) return { run, date, hour, forecastHours };
  }
  throw new Error("NOAA does not expose a usable GFS run.");
}

async function getGfsDataset(product: WindModelId): Promise<WindDataset> {
  const { run, forecastHours } = await findLatestGfsRun();
  const runTime = run.getTime();
  const frames = forecastHours.map((forecastHour) => createWindFrame("gfs", runTime, forecastHour));
  return {
    layer: "wind",
    product,
    model: "gfs",
    modelName: WIND_MODEL_NAMES.gfs,
    renderMode: "wind-field",
    intervalMinutes: calculateFrameInterval(frames),
    unit: "m/s",
    bounds: GLOBAL_WIND_BOUNDS,
    frames,
    legendUrl: null,
    source: {
      name: "NOAA GFS",
      url: NOAA_GFS_SOURCE_URL,
      attribution: 'Wiatr &copy; <a href="https://www.noaa.gov/" target="_blank" rel="noreferrer">NOAA / NCEP</a>',
    },
  };
}

export async function getWindDataset(product: WindModelId, model: ResolvedWindModelId) {
  const key = `${product}:${model}`;
  const cached = datasetCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.dataset;
  const existing = datasetRequests.get(key);
  if (existing) return existing;
  const request = (async () => {
    const dataset = model === "icon-eu" ? await getIconDataset(product) : await getGfsDataset(product);
    datasetCache.set(key, { dataset, expiresAt: Date.now() + CATALOG_TTL_MS });
    return dataset;
  })();
  datasetRequests.set(key, request);
  try {
    return await request;
  } finally {
    datasetRequests.delete(key);
  }
}

function clampBounds(bounds: WeatherMapBounds, coverage: WeatherMapBounds): WeatherMapBounds {
  const [[coverageSouth, coverageWest], [coverageNorth, coverageEast]] = coverage;
  const [[south, west], [north, east]] = bounds;
  const result: WeatherMapBounds = [
    [Math.max(coverageSouth, south), Math.max(coverageWest, west)],
    [Math.min(coverageNorth, north), Math.min(coverageEast, east)],
  ];
  if (result[0][0] >= result[1][0] || result[0][1] >= result[1][1]) {
    throw new Error("Requested wind area is outside model coverage.");
  }
  return result;
}

function encodeWindField(
  model: ResolvedWindModelId,
  timestamp: string,
  runTimestamp: string,
  bounds: WeatherMapBounds,
  cols: number,
  rows: number,
  deltaX: number,
  deltaY: number,
  uValues: ArrayLike<number>,
  vValues: ArrayLike<number>,
  source: EncodedWindField["source"],
): EncodedWindField {
  assertWindGrid(cols, rows);
  const count = cols * rows;
  if (uValues.length !== count || vValues.length !== count) throw new Error("Wind components have incompatible grids.");
  const u = Buffer.allocUnsafe(count * 2);
  const v = Buffer.allocUnsafe(count * 2);
  let minimumSpeed = Number.POSITIVE_INFINITY;
  let maximumSpeed = 0;
  for (let index = 0; index < count; index += 1) {
    const uValue = Number(uValues[index]);
    const vValue = Number(vValues[index]);
    if (!Number.isFinite(uValue) || !Number.isFinite(vValue)) {
      u.writeInt16LE(WIND_FIELD_NO_DATA, index * 2);
      v.writeInt16LE(WIND_FIELD_NO_DATA, index * 2);
      continue;
    }
    u.writeInt16LE(Math.max(-32_767, Math.min(32_767, Math.round(uValue / WIND_FIELD_SCALE))), index * 2);
    v.writeInt16LE(Math.max(-32_767, Math.min(32_767, Math.round(vValue / WIND_FIELD_SCALE))), index * 2);
    const speed = Math.hypot(uValue, vValue);
    minimumSpeed = Math.min(minimumSpeed, speed);
    maximumSpeed = Math.max(maximumSpeed, speed);
  }
  return {
    layer: "wind",
    model,
    modelName: WIND_MODEL_NAMES[model],
    timestamp,
    runTimestamp,
    bounds,
    cols,
    rows,
    deltaX,
    deltaY,
    encoding: "int16-base64",
    scale: WIND_FIELD_SCALE,
    noDataValue: WIND_FIELD_NO_DATA,
    u: u.toString("base64"),
    v: v.toString("base64"),
    minimumSpeed: Number.isFinite(minimumSpeed) ? minimumSpeed : 0,
    maximumSpeed,
    source,
  };
}

async function readIconWindField(
  runTimestamp: string,
  timestamp: string,
  requestedBounds: WeatherMapBounds,
  requestedStride?: number,
) {
  const catalog = await getIconCatalog();
  const runSeconds = Date.parse(runTimestamp) / 1000;
  const leadSeconds = (Date.parse(timestamp) - Date.parse(runTimestamp)) / 1000;
  const runIndex = catalog.initTimes.findIndex((value) => value === runSeconds);
  const leadIndex = catalog.leadSeconds.findIndex((value) => value === leadSeconds);
  if (runIndex < 0 || leadIndex < 0) throw new Error("Selected ICON-EU forecast frame is no longer available.");

  const [[south, west], [north, east]] = clampBounds(requestedBounds, ICON_EU_WIND_BOUNDS);
  const rawLatitudeStart = Math.max(0, Math.round((ICON_EU_WIND_BOUNDS[1][0] - north) / ICON_STEP));
  const latitudeEnd = Math.min(656, Math.round((ICON_EU_WIND_BOUNDS[1][0] - south) / ICON_STEP));
  const rawLongitudeStart = Math.max(0, Math.round((west - ICON_EU_WIND_BOUNDS[0][1]) / ICON_STEP));
  const longitudeEnd = Math.min(1376, Math.round((east - ICON_EU_WIND_BOUNDS[0][1]) / ICON_STEP));
  const stride =
    requestedStride ?? selectWindGridStride(longitudeEnd - rawLongitudeStart + 1, latitudeEnd - rawLatitudeStart + 1);
  const latitudeStart = Math.ceil(rawLatitudeStart / stride) * stride;
  const longitudeStart = Math.ceil(rawLongitudeStart / stride) * stride;
  if (latitudeStart > latitudeEnd || longitudeStart > longitudeEnd) throw new Error("ICON-EU wind tile is empty.");

  assertWindGrid(
    Math.floor((longitudeEnd - longitudeStart) / stride) + 1,
    Math.floor((latitudeEnd - latitudeStart) / stride) + 1,
  );
  const [uArray, vArray] = await Promise.all([
    open(root(catalog.store).resolve("/wind_u_10m"), { kind: "array" }),
    open(root(catalog.store).resolve("/wind_v_10m"), { kind: "array" }),
  ]);
  const selection = [
    runIndex,
    leadIndex,
    slice(latitudeStart, latitudeEnd + 1, stride),
    slice(longitudeStart, longitudeEnd + 1, stride),
  ];
  const [uResult, vResult] = await Promise.all([get(uArray, selection), get(vArray, selection)]);
  const rows = uResult.shape[0];
  const cols = uResult.shape[1];
  const actualNorth = ICON_EU_WIND_BOUNDS[1][0] - latitudeStart * ICON_STEP;
  const actualSouth = actualNorth - (rows - 1) * stride * ICON_STEP;
  const actualWest = ICON_EU_WIND_BOUNDS[0][1] + longitudeStart * ICON_STEP;
  const actualEast = actualWest + (cols - 1) * stride * ICON_STEP;

  return encodeWindField(
    "icon-eu",
    timestamp,
    runTimestamp,
    [
      [actualSouth, actualWest],
      [actualNorth, actualEast],
    ],
    cols,
    rows,
    stride * ICON_STEP,
    -stride * ICON_STEP,
    uResult.data as ArrayLike<number>,
    vResult.data as ArrayLike<number>,
    {
      name: "DWD ICON-EU / dynamical.org",
      url: ICON_EU_SOURCE_URL,
    },
  );
}

function createGfsFilterUrl(runTimestamp: string, forecastHour: number, bounds: WeatherMapBounds) {
  const run = new Date(runTimestamp);
  const { date, hour } = formatGfsRun(run);
  const [[south, west], [north, east]] = bounds;
  const parameters = new URLSearchParams({
    file: `gfs.t${hour}z.pgrb2.0p25.f${String(forecastHour).padStart(3, "0")}`,
    lev_10_m_above_ground: "on",
    var_UGRD: "on",
    var_VGRD: "on",
    subregion: "",
    leftlon: west.toFixed(2),
    rightlon: east.toFixed(2),
    toplat: north.toFixed(2),
    bottomlat: south.toFixed(2),
    dir: `/gfs.${date}/${hour}/atmos`,
  });
  return `${NOAA_GFS_FILTER}?${parameters}`;
}

function normalizeGfsLongitude(value: number) {
  return value > 180 ? value - 360 : value;
}

async function readGfsWindField(runTimestamp: string, timestamp: string, requestedBounds: WeatherMapBounds) {
  const forecastHour = Math.round((Date.parse(timestamp) - Date.parse(runTimestamp)) / (60 * 60 * 1000));
  if (!Number.isFinite(forecastHour) || forecastHour < 0 || forecastHour > 120) {
    throw new Error("Invalid GFS forecast frame.");
  }
  const bounds = clampBounds(requestedBounds, GLOBAL_WIND_BOUNDS);
  const response = await fetch(createGfsFilterUrl(runTimestamp, forecastHour, bounds), {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: "application/octet-stream" },
  });
  if (!response.ok) throw new Error(`NOAA GFS filter returned ${response.status}.`);
  const bytes = new Uint8Array(await readLimitedBytes(response, 4 * 1024 * 1024));
  if (bytes.length < 16 || String.fromCharCode(...bytes.slice(0, 4)) !== "GRIB") {
    throw new Error("NOAA GFS filter did not return GRIB2 data.");
  }

  const decoded = decodeGfsWind(bytes);
  if (decoded.cols < 2 || decoded.rows < 2) throw new Error("NOAA GFS wind grid is too small.");
  const stride = selectWindGridStride(decoded.cols, decoded.rows);
  const cols = Math.floor((decoded.cols - 1) / stride) + 1;
  const rows = Math.floor((decoded.rows - 1) / stride) + 1;
  const u = new Float32Array(cols * rows);
  const v = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row += 1) {
    const sourceRow = decoded.scansNorthward ? decoded.rows - 1 - row * stride : row * stride;
    for (let column = 0; column < cols; column += 1) {
      const sourceIndex = sourceRow * decoded.cols + column * stride;
      const targetIndex = row * cols + column;
      u[targetIndex] = decoded.u[sourceIndex];
      v[targetIndex] = decoded.v[sourceIndex];
    }
  }
  const west = normalizeGfsLongitude(decoded.firstLongitude);
  const north = Math.max(decoded.firstLatitude, decoded.lastLatitude);
  const deltaX = GFS_STEP * stride;
  const deltaY = -GFS_STEP * stride;
  const east = west + (cols - 1) * deltaX;
  const south = north + (rows - 1) * deltaY;
  return encodeWindField(
    "gfs",
    timestamp,
    runTimestamp,
    [
      [south, west],
      [north, east],
    ],
    cols,
    rows,
    deltaX,
    deltaY,
    u,
    v,
    { name: "NOAA GFS", url: NOAA_GFS_SOURCE_URL },
  );
}

export async function getWindField(
  model: ResolvedWindModelId,
  runTimestamp: string,
  timestamp: string,
  bounds: WeatherMapBounds,
  stride?: number,
) {
  validateWindFieldRequest(model, runTimestamp, timestamp, bounds, stride);
  const roundingFactor = model === "icon-eu" ? 16 : 4;
  const roundedBounds = bounds.map(([latitude, longitude]) => [
    Math.round(latitude * roundingFactor) / roundingFactor,
    Math.round(longitude * roundingFactor) / roundingFactor,
  ]) as WeatherMapBounds;
  validateWindFieldRequest(model, runTimestamp, timestamp, roundedBounds, stride);
  const cacheKey = JSON.stringify({ version: 4, model, runTimestamp, timestamp, bounds: roundedBounds, stride });
  return getCachedWindField(cacheKey, () =>
    model === "icon-eu"
      ? readIconWindField(runTimestamp, timestamp, roundedBounds, stride)
      : readGfsWindField(runTimestamp, timestamp, roundedBounds),
  );
}
