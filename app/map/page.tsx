import type { Metadata } from "next";
import { WeatherMapPage } from "@/components/map/weather-map-page";
import { isRadarProduct } from "@/lib/weather-map";

export const metadata: Metadata = { title: "Mapa pogody / Weather map" };

export default async function Page({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  return <WeatherMapPage initialProduct={isRadarProduct(product) ? product : "sri"} />;
}
