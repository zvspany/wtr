export type WeatherMapLayerId = "radar";

export type WeatherMapRenderMode = "image-overlay" | "tile" | "geojson";

export type RadarProductId = "sri" | "cmax";

export type WeatherMapBounds = [[number, number], [number, number]];

export interface WeatherMapFrame {
  id: number;
  timestamp: string;
  validFrom: string;
  validTo: string;
  imageUrl: string;
}

export interface RadarDataset {
  layer: "radar";
  product: RadarProductId;
  renderMode: "image-overlay";
  intervalMinutes: number;
  unit: "mm/h" | "dBZ";
  bounds: WeatherMapBounds;
  frames: WeatherMapFrame[];
  legendUrl: string;
  source: {
    name: "IMGW-PIB";
    url: string;
  };
}
