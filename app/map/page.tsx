import type { Metadata } from "next";
import { WeatherMapPage } from "@/components/map/weather-map-page";
import { isCurrentObservationProduct, isRadarProduct, isSatelliteProduct, isWeatherMapLayer } from "@/lib/weather-map";
import { isTemperatureModel } from "@/lib/weather-map-temperature";
import { isWindModel } from "@/lib/weather-map-wind";
import { isWarningMapFilter, isWarningMapProduct } from "@/lib/weather-warning-map";

export const metadata: Metadata = { title: "Mapa pogody / Weather map" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ layer?: string; product?: string; filter?: string }>;
}) {
  const { layer: requestedLayer, product, filter } = await searchParams;
  const layer = isWeatherMapLayer(requestedLayer) ? requestedLayer : "radar";
  const warningProduct = layer === "warnings" && isWarningMapProduct(product) ? product : "meteo";
  return (
    <WeatherMapPage
      initialLayer={layer}
      initialCurrentProduct={layer === "current" && isCurrentObservationProduct(product) ? product : "temperature"}
      initialTemperatureModel={layer === "temperature" && isTemperatureModel(product) ? product : "auto"}
      initialWindModel={layer === "wind" && isWindModel(product) ? product : "auto"}
      initialRadarProduct={layer === "radar" && isRadarProduct(product) ? product : "sri"}
      initialSatelliteProduct={layer === "satellite" && isSatelliteProduct(product) ? product : "clouds"}
      initialWarningProduct={warningProduct}
      initialWarningFilter={isWarningMapFilter(filter, warningProduct) ? filter : "all"}
    />
  );
}
