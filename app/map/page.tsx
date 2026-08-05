import type { Metadata } from "next";
import { WeatherMapPage } from "@/components/map/weather-map-page";
import { isCurrentObservationProduct, isRadarProduct, isSatelliteProduct, isWeatherMapLayer } from "@/lib/weather-map";

export const metadata: Metadata = { title: "Mapa pogody / Weather map" };

export default async function Page({ searchParams }: { searchParams: Promise<{ layer?: string; product?: string }> }) {
  const { layer: requestedLayer, product } = await searchParams;
  const layer = isWeatherMapLayer(requestedLayer) ? requestedLayer : "radar";
  return (
    <WeatherMapPage
      initialLayer={layer}
      initialCurrentProduct={layer === "current" && isCurrentObservationProduct(product) ? product : "temperature"}
      initialRadarProduct={layer === "radar" && isRadarProduct(product) ? product : "sri"}
      initialSatelliteProduct={layer === "satellite" && isSatelliteProduct(product) ? product : "clouds"}
    />
  );
}
