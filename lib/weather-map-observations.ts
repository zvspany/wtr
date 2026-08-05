import type { CurrentObservationProductId } from "@/types/weather-map";

export interface ProjectedObservationPoint {
  id: string;
  x: number;
  y: number;
  distanceFromCenter: number;
  isPrimary: boolean;
  isPinned: boolean;
}

interface TemperatureObservationPoint {
  id: string;
  temperature: number | null;
}

export function getTemperatureExtremeIds(points: TemperatureObservationPoint[]) {
  const measuredPoints = points.filter(
    (point): point is TemperatureObservationPoint & { temperature: number } => point.temperature !== null,
  );
  if (measuredPoints.length < 2) return { coldestId: null, hottestId: null };

  const coldest = measuredPoints.reduce((current, point) =>
    point.temperature < current.temperature ? point : current,
  );
  const hottest = measuredPoints.reduce((current, point) =>
    point.temperature > current.temperature ? point : current,
  );

  return coldest.temperature === hottest.temperature
    ? { coldestId: null, hottestId: null }
    : { coldestId: coldest.id, hottestId: hottest.id };
}

function getMarkerLimit(viewportWidth: number, zoom: number) {
  const mobile = viewportWidth < 640;
  if (zoom <= 6) return mobile ? 10 : 20;
  if (zoom === 7) return mobile ? 16 : 30;
  if (zoom === 8) return mobile ? 22 : 44;
  return mobile ? 30 : 60;
}

export function selectCurrentObservationPoints<T extends ProjectedObservationPoint>(
  points: T[],
  viewportWidth: number,
  zoom: number,
  product: CurrentObservationProductId,
) {
  const zoomFactor = zoom <= 6 ? 1.12 : zoom === 7 ? 1 : zoom === 8 ? 0.88 : 0.78;
  const horizontalSpacing = (product === "wind" ? 124 : 88) * zoomFactor;
  const verticalSpacing = 44 * zoomFactor;
  const markerLimit = getMarkerLimit(viewportWidth, zoom);
  const selected: T[] = [];

  const sorted = [...points].sort((left, right) => {
    if (left.isPinned !== right.isPinned) return left.isPinned ? -1 : 1;
    if (left.isPrimary !== right.isPrimary) return left.isPrimary ? -1 : 1;
    const distanceDifference = left.distanceFromCenter - right.distanceFromCenter;
    return distanceDifference || left.id.localeCompare(right.id);
  });

  for (const point of sorted) {
    const overlaps = selected.some(
      (selectedPoint) =>
        Math.abs(point.x - selectedPoint.x) < horizontalSpacing &&
        Math.abs(point.y - selectedPoint.y) < verticalSpacing,
    );
    if (overlaps && !point.isPinned) continue;
    selected.push(point);
    if (selected.length >= markerLimit) break;
  }

  return selected;
}
