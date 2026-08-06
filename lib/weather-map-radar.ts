import type { Language } from "@/lib/i18n";
import { convertPrecipitation, getPrecipitationUnitLabel } from "@/lib/weather-utils";
import type { PrecipitationUnit } from "@/types/units";
import type { RadarProductId } from "@/types/weather-map";

type RadarColor = readonly [number, number, number];

interface RadarColorStop {
  color: RadarColor;
  lowerBound: number;
  upperBound: number | null;
}

export type RadarPixelReading =
  | { status: "value"; lowerBound: number; upperBound: number | null }
  | { status: "no-echo" }
  | { status: "unavailable" };

const SRI_COLOR_STOPS: readonly RadarColorStop[] = [
  { color: [190, 0, 120], lowerBound: 50, upperBound: null },
  { color: [150, 0, 40], lowerBound: 30, upperBound: 50 },
  { color: [175, 0, 20], lowerBound: 20, upperBound: 30 },
  { color: [200, 0, 0], lowerBound: 12, upperBound: 20 },
  { color: [255, 30, 0], lowerBound: 8, upperBound: 12 },
  { color: [255, 115, 0], lowerBound: 5, upperBound: 8 },
  { color: [255, 203, 26], lowerBound: 4, upperBound: 5 },
  { color: [255, 238, 51], lowerBound: 3, upperBound: 4 },
  { color: [255, 247, 153], lowerBound: 2, upperBound: 3 },
  { color: [255, 255, 255], lowerBound: 1, upperBound: 2 },
  { color: [187, 242, 255], lowerBound: 0.65, upperBound: 1 },
  { color: [120, 230, 255], lowerBound: 0.43, upperBound: 0.65 },
  { color: [60, 205, 255], lowerBound: 0.28, upperBound: 0.43 },
  { color: [0, 180, 255], lowerBound: 0.18, upperBound: 0.28 },
  { color: [18, 97, 255], lowerBound: 0.12, upperBound: 0.18 },
  { color: [7, 7, 200], lowerBound: 0.07, upperBound: 0.12 },
];

const CMAX_COLOR_STOPS: readonly RadarColorStop[] = [
  { color: [255, 105, 230], lowerBound: 62, upperBound: null },
  { color: [246, 70, 210], lowerBound: 59.1, upperBound: 62 },
  { color: [238, 35, 190], lowerBound: 56.3, upperBound: 59.1 },
  { color: [214, 17, 155], lowerBound: 53, upperBound: 56.3 },
  { color: [190, 0, 120], lowerBound: 50.2, upperBound: 53 },
  { color: [150, 0, 40], lowerBound: 46.6, upperBound: 50.2 },
  { color: [175, 0, 20], lowerBound: 43.8, upperBound: 46.6 },
  { color: [200, 0, 0], lowerBound: 40.3, upperBound: 43.8 },
  { color: [255, 30, 0], lowerBound: 37.6, upperBound: 40.3 },
  { color: [255, 115, 0], lowerBound: 34.2, upperBound: 37.6 },
  { color: [255, 203, 26], lowerBound: 32.6, upperBound: 34.2 },
  { color: [255, 238, 51], lowerBound: 30.6, upperBound: 32.6 },
  { color: [255, 247, 153], lowerBound: 27.8, upperBound: 30.6 },
  { color: [255, 255, 255], lowerBound: 23, upperBound: 27.8 },
  { color: [187, 242, 255], lowerBound: 20, upperBound: 23 },
  { color: [120, 230, 255], lowerBound: 17.1, upperBound: 20 },
  { color: [60, 205, 255], lowerBound: 14, upperBound: 17.1 },
  { color: [0, 180, 255], lowerBound: 10.9, upperBound: 14 },
  { color: [18, 97, 255], lowerBound: 8, upperBound: 10.9 },
  { color: [7, 7, 200], lowerBound: 5, upperBound: 8 },
];

const NO_ECHO_ALPHA = 16;
const MIN_VALUE_ALPHA = 128;
const MAX_COLOR_DISTANCE_SQUARED = 32 * 32;

function colorDistanceSquared(left: RadarColor, right: RadarColor) {
  return (left[0] - right[0]) ** 2 + (left[1] - right[1]) ** 2 + (left[2] - right[2]) ** 2;
}

export function decodeRadarPixel(
  product: RadarProductId,
  pixel: readonly [number, number, number, number],
): RadarPixelReading {
  const [red, green, blue, alpha] = pixel;
  if (alpha <= NO_ECHO_ALPHA) return { status: "no-echo" };
  if (alpha < MIN_VALUE_ALPHA) return { status: "unavailable" };

  const color = [red, green, blue] as const;
  const stops = product === "sri" ? SRI_COLOR_STOPS : CMAX_COLOR_STOPS;
  let nearest: RadarColorStop | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const stop of stops) {
    const distance = colorDistanceSquared(color, stop.color);
    if (distance < nearestDistance) {
      nearest = stop;
      nearestDistance = distance;
    }
  }

  if (!nearest || nearestDistance > MAX_COLOR_DISTANCE_SQUARED) return { status: "unavailable" };
  return {
    status: "value",
    lowerBound: nearest.lowerBound,
    upperBound: nearest.upperBound,
  };
}

function formatNumber(value: number, language: Language, maximumFractionDigits: number) {
  return new Intl.NumberFormat(language === "pl" ? "pl-PL" : "en-GB", {
    maximumFractionDigits,
  }).format(value);
}

export function formatRadarReading(
  product: RadarProductId,
  reading: RadarPixelReading,
  language: Language,
  precipitationUnit: PrecipitationUnit,
) {
  if (reading.status === "unavailable") return null;

  const convert = (value: number) => (product === "sri" ? convertPrecipitation(value, precipitationUnit) : value);
  const maximumFractionDigits = product === "cmax" ? 1 : precipitationUnit === "mm" ? 2 : 3;
  const unit = product === "sri" ? `${getPrecipitationUnitLabel(precipitationUnit)}/h` : "dBZ";
  if (reading.status === "no-echo") return `0 ${unit}`;

  const lower = formatNumber(convert(reading.lowerBound), language, maximumFractionDigits);

  if (reading.upperBound === null) return `> ${lower} ${unit}`;
  const upper = formatNumber(convert(reading.upperBound), language, maximumFractionDigits);
  return `${lower}\u2013${upper} ${unit}`;
}
