import { decodeRadarPixel } from "@/lib/weather-map-radar";
import type { WeatherMapBounds } from "@/types/weather-map";

export const RADAR_NEARBY_RADII_KM = [5, 10, 20, 30, 50] as const;
export const DEFAULT_RADAR_NEARBY_RADIUS_KM = 20;
export const RADAR_NEARBY_MAX_AGE_MS = 15 * 60 * 1000;
const MIN_INTENSITY = 0.18;
const MIN_CLUSTER_PIXELS = 3;
const EARTH_RADIUS_KM = 6371;

export type NearbyPrecipitation =
  | { status: "nearby"; distanceKm: number }
  | { status: "local"; distanceKm: number }
  | { status: "no-echo" }
  | { status: "unavailable" };

export function normalizeRadarNearbyRadius(value: unknown): number {
  return RADAR_NEARBY_RADII_KM.some((radius) => radius === value) ? (value as number) : DEFAULT_RADAR_NEARBY_RADIUS_KM;
}

export function isRadarFrameFresh(timestamp: string, now: number) {
  const age = now - Date.parse(timestamp);
  return Number.isFinite(age) && age >= 0 && age < RADAR_NEARBY_MAX_AGE_MS;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const mercatorY = (latitude: number) => Math.log(Math.tan(Math.PI / 4 + radians(latitude) / 2));

export function radarPixelCoordinates(x: number, y: number, width: number, height: number, bounds: WeatherMapBounds) {
  const [[south, west], [north, east]] = bounds;
  const projectedY = mercatorY(north) + ((y + 0.5) / height) * (mercatorY(south) - mercatorY(north));
  return {
    latitude: ((2 * Math.atan(Math.exp(projectedY)) - Math.PI / 2) * 180) / Math.PI,
    longitude: west + ((x + 0.5) / width) * (east - west),
  };
}

function distanceKm(latitude: number, longitude: number, otherLatitude: number, otherLongitude: number) {
  const a =
    Math.sin(radians(otherLatitude - latitude) / 2) ** 2 +
    Math.cos(radians(latitude)) *
      Math.cos(radians(otherLatitude)) *
      Math.sin(radians(otherLongitude - longitude) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, a)));
}

/** Analyse native EPSG:3857 pixels, without interpolation or resizing the radar image. */
export function analyzeNearbyPrecipitation(
  image: { width: number; height: number; data: Uint8ClampedArray },
  bounds: WeatherMapBounds,
  latitude: number,
  longitude: number,
  radiusKm: number,
): NearbyPrecipitation {
  const { width, height, data } = image;
  const [[south, west], [north, east]] = bounds;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    !Number.isFinite(radiusKm) ||
    radiusKm <= 0 ||
    latitude <= south ||
    latitude >= north ||
    longitude <= west ||
    longitude >= east ||
    width < 1 ||
    height < 1 ||
    data.length !== width * height * 4
  )
    return { status: "unavailable" };

  const latitudeMargin = (radiusKm / EARTH_RADIUS_KM) * (180 / Math.PI);
  const longitudeMargin = latitudeMargin / Math.cos(radians(Math.abs(latitude) + latitudeMargin));
  let incomplete =
    latitude - latitudeMargin < south ||
    latitude + latitudeMargin > north ||
    longitude - longitudeMargin < west ||
    longitude + longitudeMargin > east;
  const left = Math.max(0, Math.floor(((longitude - longitudeMargin - west) / (east - west)) * width));
  const right = Math.min(width - 1, Math.ceil(((longitude + longitudeMargin - west) / (east - west)) * width));
  const rain = new Set<number>();
  const distances = new Map<number, number>();
  let sampled = 0;

  for (let y = 0; y < height; y++) {
    const rowLatitude = radarPixelCoordinates(0, y, width, height, bounds).latitude;
    if (Math.abs(rowLatitude - latitude) > latitudeMargin) continue;
    for (let x = left; x <= right; x++) {
      const point = radarPixelCoordinates(x, y, width, height, bounds);
      const distance = distanceKm(latitude, longitude, point.latitude, point.longitude);
      if (distance > radiusKm) continue;
      sampled++;
      const index = y * width + x;
      const offset = index * 4;
      const reading = decodeRadarPixel("sri", [data[offset], data[offset + 1], data[offset + 2], data[offset + 3]]);
      if (reading.status === "unavailable") incomplete = true;
      if (reading.status === "value" && reading.lowerBound >= MIN_INTENSITY) {
        rain.add(index);
        distances.set(index, distance);
      }
    }
  }

  let nearest = Infinity;
  // Four-connected components reject isolated pixels and diagonal speckle.
  for (const start of rain) {
    const queue = [start];
    rain.delete(start);
    let componentNearest = Infinity;
    for (let i = 0; i < queue.length; i++) {
      const index = queue[i];
      componentNearest = Math.min(componentNearest, distances.get(index)!);
      const x = index % width;
      const neighbors = [index - width, index + width];
      if (x > 0) neighbors.push(index - 1);
      if (x < width - 1) neighbors.push(index + 1);
      for (const neighbor of neighbors) {
        if (rain.delete(neighbor)) queue.push(neighbor);
      }
    }
    if (queue.length >= MIN_CLUSTER_PIXELS) nearest = Math.min(nearest, componentNearest);
  }
  if (Number.isFinite(nearest)) return { status: nearest <= 2 ? "local" : "nearby", distanceKm: nearest };
  return { status: incomplete || !sampled ? "unavailable" : "no-echo" };
}
