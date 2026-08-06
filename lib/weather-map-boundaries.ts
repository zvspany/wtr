import type { WeatherMapLayerId } from "@/types/weather-map";

export const ADMINISTRATIVE_BOUNDARY_TILE_URL = "https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt";

export type AdministrativeBoundaryOverlayLayer = Extract<
  WeatherMapLayerId,
  "temperature" | "wind" | "radar" | "satellite"
>;

export interface AdministrativeBoundaryStyle {
  color: string;
  width: number;
}

export function needsAdministrativeBoundaryOverlay(
  layer: WeatherMapLayerId,
): layer is AdministrativeBoundaryOverlayLayer {
  return layer === "temperature" || layer === "wind" || layer === "radar" || layer === "satellite";
}

export function getAdministrativeBoundaryStyle(
  adminLevel: unknown,
  layer: AdministrativeBoundaryOverlayLayer,
): AdministrativeBoundaryStyle | null {
  const level = typeof adminLevel === "number" ? adminLevel : Number(adminLevel);
  const usesLightLines = layer === "satellite";

  if (level === 2) {
    return {
      color: usesLightLines ? "rgba(248, 250, 252, 0.88)" : "rgba(17, 24, 39, 0.78)",
      width: 1.45,
    };
  }

  if (level === 4) {
    return {
      color: usesLightLines ? "rgba(248, 250, 252, 0.58)" : "rgba(17, 24, 39, 0.48)",
      width: 0.85,
    };
  }

  return null;
}
