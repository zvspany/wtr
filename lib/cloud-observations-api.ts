import type { CloudObservationResponse, StationCloudObservation } from "@/types/cloud-observation";

function code(value: unknown, maximum = 9) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= maximum ? value : null;
}

export async function fetchCloudObservation(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<CloudObservationResponse> {
  const params = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude) });
  const response = await fetch(`/api/cloud-observations?${params}`, { signal });
  if (!response.ok) throw new Error("Unable to load cloud observations.");
  const data = (await response.json()) as Partial<CloudObservationResponse> | null;
  if (data?.observation === null) return { observation: null };
  const row = data?.observation as Partial<StationCloudObservation> | undefined;
  if (
    !row ||
    typeof row.stationId !== "string" ||
    !/^12\d{3}$/.test(row.stationId) ||
    typeof row.stationName !== "string" ||
    !row.stationName.trim() ||
    typeof row.measuredAt !== "string" ||
    !Number.isFinite(Date.parse(row.measuredAt)) ||
    typeof row.distanceKm !== "number" ||
    !Number.isFinite(row.distanceKm) ||
    row.distanceKm < 0 ||
    row.distanceKm > 150
  )
    throw new Error("Invalid cloud observation.");
  return {
    observation: {
      stationId: row.stationId,
      stationName: row.stationName,
      measuredAt: row.measuredAt,
      distanceKm: row.distanceKm,
      cloudCoverOctas: code(row.cloudCoverOctas, 8),
      skyObscured: row.skyObscured === true,
      baseCode: code(row.baseCode),
      lowType: code(row.lowType),
      middleType: code(row.middleType),
      highType: code(row.highType),
      source: "SYNOP",
      distributor: "NOAA/NWS",
    },
  };
}
