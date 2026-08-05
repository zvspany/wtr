import { getProvinceFromTeryt, normalizeProvinceName } from "@/lib/provinces";
import { isWarningActive, isWarningUnexpired } from "@/lib/warning-status";
import type { WeatherWarning } from "@/types/imgw";
import type { Province } from "@/types/province";
import type {
  WarningAreaGeometry,
  WarningAreaGeometryDataset,
  WarningAreaGeometryFeature,
  WarningMapDataset,
  WarningMapFilterId,
  WarningMapProductId,
  WarningMapStatus,
} from "@/types/weather-map";

export const WARNING_MAP_BOUNDS: WarningAreaGeometryDataset["bounds"] = [
  [48.85, 13.8],
  [55.1, 24.4],
];

export const WARNING_MAP_FILTERS: Record<WarningMapProductId, WarningMapFilterId[]> = {
  meteo: ["all", "province", "heat", "storms"],
  hydro: ["all", "province", "level-2", "drought", "level-1"],
};

const WARNING_GEOMETRY_SOURCES = {
  meteo: {
    name: "IMGW-PIB - granice powiatów",
    url: "https://meteo.imgw.pl/dyn/data/out1proc.json?v=1.2",
  },
  hydro: {
    name: "IMGW-PIB - zlewnie ostrzegawcze",
    url: "https://meteo.imgw.pl/dyn/data/zlew.json?v=1.38",
  },
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isPosition(value: unknown): value is number[] {
  return Array.isArray(value) && value.length >= 2 && value.every((coordinate) => typeof coordinate === "number");
}

function isLinearRing(value: unknown): value is number[][] {
  return Array.isArray(value) && value.length >= 4 && value.every(isPosition);
}

function isPolygon(value: unknown): value is number[][][] {
  return Array.isArray(value) && value.length > 0 && value.every(isLinearRing);
}

function isMultiPolygon(value: unknown): value is number[][][][] {
  return Array.isArray(value) && value.length > 0 && value.every(isPolygon);
}

function parseGeometry(value: unknown): WarningAreaGeometry | null {
  if (!isRecord(value)) return null;
  if (value.type === "Polygon" && isPolygon(value.coordinates)) {
    return { type: "Polygon", coordinates: value.coordinates };
  }
  if (value.type === "MultiPolygon" && isMultiPolygon(value.coordinates)) {
    return { type: "MultiPolygon", coordinates: value.coordinates };
  }
  return null;
}

function parseGeometryFeature(value: unknown, kind: WarningMapProductId): WarningAreaGeometryFeature | null {
  if (!isRecord(value) || !isRecord(value.properties)) return null;
  const geometry = parseGeometry(value.geometry);
  if (!geometry) return null;

  const id = readString(kind === "meteo" ? value.properties.jpt_kod_je : value.properties.KOD);
  const name = readString(kind === "meteo" ? value.properties.jpt_nazwa_ : value.properties.NAZWA);
  if (!id || !name) return null;

  return {
    type: "Feature",
    geometry,
    properties: {
      id,
      name,
      province: kind === "meteo" ? getProvinceFromTeryt(id) : readString(value.properties.WER_WOJ),
      areaType: kind === "hydro" ? readString(value.properties.TYP) : "powiat",
    },
  };
}

export function parseWarningAreaGeometry(value: unknown, kind: WarningMapProductId): WarningAreaGeometryDataset {
  if (!isRecord(value) || value.type !== "FeatureCollection" || !Array.isArray(value.features)) {
    throw new Error("IMGW warning geometry has an invalid format.");
  }

  const features = value.features
    .map((feature) => parseGeometryFeature(feature, kind))
    .filter((feature): feature is WarningAreaGeometryFeature => feature !== null);
  if (features.length === 0) throw new Error("IMGW warning geometry contains no supported areas.");

  return {
    kind,
    bounds: WARNING_MAP_BOUNDS,
    features,
    source: WARNING_GEOMETRY_SOURCES[kind],
  };
}

export function isWarningMapProduct(value: unknown): value is WarningMapProductId {
  return value === "meteo" || value === "hydro";
}

export function isWarningMapFilter(value: unknown, product: WarningMapProductId): value is WarningMapFilterId {
  return typeof value === "string" && WARNING_MAP_FILTERS[product].includes(value as WarningMapFilterId);
}

function simplify(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pl-PL")
    .replace(/ł/g, "l");
}

function warningMatchesFilter(warning: WeatherWarning, filter: WarningMapFilterId, province: Province | null) {
  if (filter === "province") return province !== null && warning.provinces.includes(province);
  if (filter === "heat") return simplify(warning.title).includes("upal");
  if (filter === "storms") return simplify(warning.title).includes("burz");
  if (filter === "level-2") return warning.level === 2;
  if (filter === "level-1") return warning.level === 1;
  if (filter === "drought") return warning.level === -1 || simplify(warning.title).includes("susza");
  return true;
}

function featureMatchesProvince(feature: WarningAreaGeometryFeature, province: Province | null) {
  if (!province) return false;
  if (feature.properties.province === province) return true;
  return (feature.properties.province ?? "").split(/[,;/]/).some((value) => normalizeProvinceName(value) === province);
}

function warningMatchesFeature(
  warning: WeatherWarning,
  feature: WarningAreaGeometryFeature,
  product: WarningMapProductId,
) {
  return product === "meteo"
    ? warning.terytCodes.some((code) => code.trim().slice(0, 4) === feature.properties.id)
    : warning.catchmentCodes.some((code) => code.trim() === feature.properties.id);
}

function warningStatus(warnings: WeatherWarning[], now: number): WarningMapStatus {
  if (warnings.some((warning) => isWarningActive(warning, now))) return "active";
  return warnings.length > 0 ? "upcoming" : "inactive";
}

function warningLevelSeverity(level: number | null) {
  return level === -1 ? 0 : (level ?? 0);
}

function warningSeverity(warning: WeatherWarning) {
  return warningLevelSeverity(warning.level);
}

export function sortMapWarnings(warnings: WeatherWarning[]) {
  return [...warnings].sort((a, b) => {
    const severityDifference = warningSeverity(b) - warningSeverity(a);
    if (severityDifference !== 0) return severityDifference;
    return (Date.parse(b.publishedAt ?? "") || 0) - (Date.parse(a.publishedAt ?? "") || 0);
  });
}

export function buildWarningMapDataset({
  geometry,
  warnings,
  product,
  filter,
  province,
  now = Date.now(),
}: {
  geometry: WarningAreaGeometryDataset;
  warnings: WeatherWarning[];
  product: WarningMapProductId;
  filter: WarningMapFilterId;
  province: Province | null;
  now?: number;
}): WarningMapDataset {
  const matchingWarnings = warnings.filter(
    (warning) =>
      warning.kind === product && isWarningUnexpired(warning, now) && warningMatchesFilter(warning, filter, province),
  );

  const features = geometry.features.map((feature) => {
    const areaWarnings =
      filter === "province" && !featureMatchesProvince(feature, province)
        ? []
        : sortMapWarnings(matchingWarnings.filter((warning) => warningMatchesFeature(warning, feature, product)));
    const status = warningStatus(areaWarnings, now);
    const activeWarnings = areaWarnings.filter((warning) => isWarningActive(warning, now));
    const warningsForLevel = activeWarnings.length > 0 ? activeWarnings : areaWarnings;
    const highestLevel = warningsForLevel.reduce<number | null>((highest, warning) => {
      if (warning.level === null) return highest;
      if (highest === null || warningSeverity(warning) > warningLevelSeverity(highest)) {
        return warning.level;
      }
      return highest;
    }, null);

    return {
      ...feature,
      properties: {
        ...feature.properties,
        warningIds: areaWarnings.map((warning) => warning.id),
        level: highestLevel,
        status,
      },
    };
  });

  return {
    layer: "warnings",
    product,
    filter,
    renderMode: "geojson",
    intervalMinutes: 0,
    unit: null,
    bounds: geometry.bounds,
    frames: [],
    features,
    warnings: sortMapWarnings(matchingWarnings),
    legendUrl: null,
    source: geometry.source,
  };
}

export function countWarningMapAreas(dataset: WarningMapDataset) {
  return dataset.features.filter((feature) => feature.properties.warningIds.length > 0).length;
}
