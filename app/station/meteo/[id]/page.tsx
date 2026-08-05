import type { Metadata } from "next";
import { MeteoStationDetailPage } from "@/components/weather/meteo-station-detail-page";
import { isCurrentObservationProduct } from "@/lib/weather-map";

export const metadata: Metadata = { title: "Stacja meteorologiczna IMGW / IMGW weather station" };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ product?: string }>;
}) {
  const [{ id }, { product }] = await Promise.all([params, searchParams]);
  return <MeteoStationDetailPage id={id} product={isCurrentObservationProduct(product) ? product : "temperature"} />;
}
