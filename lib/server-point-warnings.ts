import { fetchWarningAreaGeometry } from "@/lib/server-warning-areas";
import { fetchWarningsByKind } from "@/lib/server-warnings";
import { resolveWarningsForPoint } from "@/lib/warning-area-resolution";
import { isWarningUnexpired } from "@/lib/warning-status";
import { sortMapWarnings } from "@/lib/weather-warning-map";
import type { PointWarningsResponse, WarningMapProductId } from "@/types/weather-map";

export async function fetchServerPointWarnings(
  kind: WarningMapProductId,
  latitude: number,
  longitude: number,
): Promise<PointWarningsResponse> {
  const [geometry, warnings] = await Promise.all([fetchWarningAreaGeometry(kind), fetchWarningsByKind(kind)]);
  const resolved = resolveWarningsForPoint(geometry, warnings, latitude, longitude);
  const now = Date.now();

  return {
    kind,
    area: resolved.area?.properties ?? null,
    warnings: sortMapWarnings(resolved.warnings.filter((warning) => isWarningUnexpired(warning, now))),
  };
}
