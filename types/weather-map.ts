import type { MeteoObservation, WeatherWarning } from "@/types/imgw";

export type WeatherMapLayerId = "current" | "temperature" | "wind" | "radar" | "satellite" | "lightning" | "warnings";

export type WeatherMapRenderMode = "image-overlay" | "tile" | "wind-field" | "markers" | "geojson";

export type CurrentObservationProductId = "temperature" | "wind";
export type TemperatureModelId = "auto" | "icon2k5" | "alaro4k0" | "gfs0d25";
export type ResolvedTemperatureModelId = Exclude<TemperatureModelId, "auto">;
export type WindModelId = "auto" | "icon-eu" | "gfs";
export type ResolvedWindModelId = Exclude<WindModelId, "auto">;
export type RadarProductId = "sri" | "cmax";
export type SatelliteProductId = "clouds" | "color" | "microphysics" | "water-vapor";
export type LightningProductId = "perun";
export type WarningMapProductId = "meteo" | "hydro";
export type WarningMapFilterId = "all" | "province" | "heat" | "storms" | "level-2" | "drought" | "level-1";
export type WeatherMapProductId =
  | CurrentObservationProductId
  | TemperatureModelId
  | WindModelId
  | RadarProductId
  | SatelliteProductId
  | LightningProductId
  | WarningMapProductId;

export type WeatherMapBounds = [[number, number], [number, number]];

interface WeatherMapFrameBase {
  id: string | number;
  timestamp: string;
  validFrom: string;
  validTo: string;
}

export interface WeatherMapImageFrame extends WeatherMapFrameBase {
  renderMode: "image-overlay";
  imageUrl: string;
}

export interface WeatherMapTileFrame extends WeatherMapFrameBase {
  renderMode: "tile";
  sourceTimestamp: string;
  tileUrlTemplate: string;
}

export interface WeatherMapWindFrame extends WeatherMapFrameBase {
  renderMode: "wind-field";
  runTimestamp: string;
  forecastHour: number;
}

export type WeatherMapFrame = WeatherMapImageFrame | WeatherMapTileFrame | WeatherMapWindFrame;

export interface WeatherMapSource {
  name: string;
  url: string;
  attribution?: string;
}

export interface WeatherMapTileOptions {
  minNativeZoom?: number;
  maxNativeZoom: number;
  maxZoom: number;
  subdomains: string;
}

export interface RadarDataset {
  layer: "radar";
  product: RadarProductId;
  renderMode: "image-overlay";
  intervalMinutes: number;
  unit: "mm/h" | "dBZ";
  bounds: WeatherMapBounds;
  frames: WeatherMapImageFrame[];
  legendUrl: string;
  source: WeatherMapSource;
}

export interface SatelliteDataset {
  layer: "satellite";
  product: SatelliteProductId;
  renderMode: "tile";
  intervalMinutes: number;
  unit: null;
  bounds: WeatherMapBounds;
  tileOptions: WeatherMapTileOptions;
  frames: WeatherMapTileFrame[];
  legendUrl: string;
  source: WeatherMapSource;
}

export interface TemperatureDataset {
  layer: "temperature";
  product: TemperatureModelId;
  model: ResolvedTemperatureModelId;
  modelName: string;
  renderMode: "tile";
  intervalMinutes: number;
  unit: "°C";
  bounds: WeatherMapBounds;
  tileOptions: WeatherMapTileOptions;
  frames: WeatherMapTileFrame[];
  legendUrl: string;
  source: WeatherMapSource;
}

export interface TemperaturePointResponse {
  latitude: number;
  longitude: number;
  timestamp: string;
  temperatureC: number;
  model: ResolvedTemperatureModelId;
  modelName: string;
}

export interface WindDataset {
  layer: "wind";
  product: WindModelId;
  model: ResolvedWindModelId;
  modelName: string;
  renderMode: "wind-field";
  intervalMinutes: number;
  unit: "m/s";
  bounds: WeatherMapBounds;
  frames: WeatherMapWindFrame[];
  legendUrl: null;
  source: WeatherMapSource;
}

export interface EncodedWindField {
  layer: "wind";
  model: ResolvedWindModelId;
  modelName: string;
  timestamp: string;
  runTimestamp: string;
  bounds: WeatherMapBounds;
  cols: number;
  rows: number;
  deltaX: number;
  deltaY: number;
  encoding: "int16-base64";
  scale: number;
  noDataValue: number;
  u: string;
  v: string;
  minimumSpeed: number;
  maximumSpeed: number;
  source: WeatherMapSource;
}

export interface WindField extends Omit<EncodedWindField, "encoding" | "scale" | "noDataValue" | "u" | "v"> {
  u: number[];
  v: number[];
}

export interface LightningDataset {
  layer: "lightning";
  product: LightningProductId;
  renderMode: "tile";
  intervalMinutes: number;
  unit: null;
  bounds: WeatherMapBounds;
  tileOptions: WeatherMapTileOptions;
  frames: WeatherMapTileFrame[];
  legendUrl: null;
  source: WeatherMapSource;
}

export interface CurrentObservationDataset {
  layer: "current";
  product: CurrentObservationProductId;
  renderMode: "markers";
  intervalMinutes: number;
  unit: null;
  bounds: WeatherMapBounds;
  frames: [];
  observations: MeteoObservation[];
  latestMeasuredAt: string | null;
  legendUrl: null;
  source: WeatherMapSource;
}

export type WarningAreaGeometryType = "Polygon" | "MultiPolygon";

export interface WarningAreaGeometry {
  type: WarningAreaGeometryType;
  coordinates: number[][][] | number[][][][];
}

export interface WarningAreaGeometryProperties {
  id: string;
  name: string;
  province: string | null;
  areaType: string | null;
}

export interface WarningAreaGeometryFeature {
  type: "Feature";
  geometry: WarningAreaGeometry;
  properties: WarningAreaGeometryProperties;
}

export interface WarningAreaGeometryDataset {
  kind: WarningMapProductId;
  bounds: WeatherMapBounds;
  features: WarningAreaGeometryFeature[];
  source: WeatherMapSource;
}

export interface PointWarningsResponse {
  kind: WarningMapProductId;
  area: WarningAreaGeometryProperties | null;
  warnings: WeatherWarning[];
}

export type WarningMapStatus = "active" | "upcoming" | "inactive";

export interface WarningMapFeatureProperties extends WarningAreaGeometryProperties {
  warningIds: string[];
  level: number | null;
  status: WarningMapStatus;
}

export interface WarningMapFeature extends Omit<WarningAreaGeometryFeature, "properties"> {
  properties: WarningMapFeatureProperties;
}

export interface WarningMapDataset {
  layer: "warnings";
  product: WarningMapProductId;
  filter: WarningMapFilterId;
  renderMode: "geojson";
  intervalMinutes: number;
  unit: null;
  bounds: WeatherMapBounds;
  frames: [];
  features: WarningMapFeature[];
  warnings: WeatherWarning[];
  legendUrl: null;
  source: WeatherMapSource;
}

export type WeatherMapDataset =
  | RadarDataset
  | TemperatureDataset
  | WindDataset
  | SatelliteDataset
  | LightningDataset
  | CurrentObservationDataset
  | WarningMapDataset;
