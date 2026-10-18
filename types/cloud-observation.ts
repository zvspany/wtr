export type CloudLayer = "low" | "middle" | "high";

export interface SynopCloudReport {
  stationId: string;
  measuredAt: string;
  cloudCoverOctas: number | null;
  skyObscured: boolean;
  baseCode: number | null;
  lowType: number | null;
  middleType: number | null;
  highType: number | null;
}

export interface StationCloudObservation extends SynopCloudReport {
  stationName: string;
  distanceKm: number;
  source: "SYNOP";
  distributor: "NOAA/NWS";
}

export interface CloudObservationResponse {
  observation: StationCloudObservation | null;
}
