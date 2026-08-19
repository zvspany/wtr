import type { WeatherWarning } from "@/types/imgw";
import type { WarningAreaGeometry, WarningAreaGeometryDataset, WarningAreaGeometryFeature } from "@/types/weather-map";

type Point = [longitude: number, latitude: number];

const EPSILON = 1e-10;

function pointOnSegment(point: Point, start: number[], end: number[]) {
  const [longitude, latitude] = point;
  const crossProduct = (latitude - start[1]) * (end[0] - start[0]) - (longitude - start[0]) * (end[1] - start[1]);
  if (Math.abs(crossProduct) > EPSILON) return false;

  return (
    longitude >= Math.min(start[0], end[0]) - EPSILON &&
    longitude <= Math.max(start[0], end[0]) + EPSILON &&
    latitude >= Math.min(start[1], end[1]) - EPSILON &&
    latitude <= Math.max(start[1], end[1]) + EPSILON
  );
}

function pointInRing(point: Point, ring: number[][]) {
  const [longitude, latitude] = point;
  let inside = false;

  for (let index = 0, previousIndex = ring.length - 1; index < ring.length; previousIndex = index++) {
    const current = ring[index];
    const previous = ring[previousIndex];
    if (pointOnSegment(point, previous, current)) return true;

    const crossesLatitude = current[1] > latitude !== previous[1] > latitude;
    if (!crossesLatitude) continue;
    const intersectionLongitude =
      ((previous[0] - current[0]) * (latitude - current[1])) / (previous[1] - current[1]) + current[0];
    if (longitude < intersectionLongitude) inside = !inside;
  }

  return inside;
}

function pointInPolygon(point: Point, polygon: number[][][]) {
  if (!pointInRing(point, polygon[0])) return false;
  return polygon.slice(1).every((hole) => !pointInRing(point, hole));
}

export function geometryContainsPoint(geometry: WarningAreaGeometry, latitude: number, longitude: number) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  const point: Point = [longitude, latitude];
  if (geometry.type === "Polygon") return pointInPolygon(point, geometry.coordinates as number[][][]);
  return (geometry.coordinates as number[][][][]).some((polygon) => pointInPolygon(point, polygon));
}

export function findWarningAreaForPoint(
  geometry: WarningAreaGeometryDataset,
  latitude: number,
  longitude: number,
): WarningAreaGeometryFeature | null {
  return geometry.features.find((feature) => geometryContainsPoint(feature.geometry, latitude, longitude)) ?? null;
}

function normalizeTerytCountyCode(value: string) {
  const code = value.trim();
  return /^\d{4}/.test(code) ? code.slice(0, 4) : null;
}

export function warningMatchesCounty(warning: WeatherWarning, countyTeryt: string | null | undefined) {
  if (!countyTeryt || !warning.terytCodes.length) return false;
  return warning.terytCodes.some((code) => normalizeTerytCountyCode(code) === countyTeryt);
}

export function warningMatchesArea(warning: WeatherWarning, area: WarningAreaGeometryFeature) {
  return warning.kind === "meteo"
    ? warningMatchesCounty(warning, area.properties.id)
    : warning.catchmentCodes.some((code) => code.trim() === area.properties.id);
}

export function resolveWarningsForPoint(
  geometry: WarningAreaGeometryDataset,
  warnings: WeatherWarning[],
  latitude: number,
  longitude: number,
) {
  const area = findWarningAreaForPoint(geometry, latitude, longitude);
  return {
    area,
    warnings: area ? warnings.filter((warning) => warningMatchesArea(warning, area)) : [],
  };
}
