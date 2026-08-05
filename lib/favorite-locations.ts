import type { SelectedLocation } from "@/types/location";

const FAVORITE_COORDINATE_PRECISION = 5;

function normalizeCoordinate(value: number) {
  const rounded = Number(value.toFixed(FAVORITE_COORDINATE_PRECISION));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function getFavoriteLocationKey(location: Pick<SelectedLocation, "latitude" | "longitude">) {
  return `${normalizeCoordinate(location.latitude).toFixed(FAVORITE_COORDINATE_PRECISION)}:${normalizeCoordinate(
    location.longitude,
  ).toFixed(FAVORITE_COORDINATE_PRECISION)}`;
}

export function isFavoriteLocation(
  favorites: ReadonlyArray<Pick<SelectedLocation, "latitude" | "longitude">>,
  location: Pick<SelectedLocation, "latitude" | "longitude">,
) {
  const locationKey = getFavoriteLocationKey(location);
  return favorites.some((favorite) => getFavoriteLocationKey(favorite) === locationKey);
}
