export type WeatherMapLayerId = "radar" | "satellite" | "lightning";

export type WeatherMapRenderMode = "image-overlay" | "tile" | "geojson";

export type RadarProductId = "sri" | "cmax";
export type SatelliteProductId = "clouds" | "color" | "microphysics" | "water-vapor";
export type LightningProductId = "perun";
export type WeatherMapProductId = RadarProductId | SatelliteProductId | LightningProductId;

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

export type WeatherMapFrame = WeatherMapImageFrame | WeatherMapTileFrame;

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

export type WeatherMapDataset = RadarDataset | SatelliteDataset | LightningDataset;
