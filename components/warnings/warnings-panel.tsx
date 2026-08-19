"use client";

import { useEffect, useState } from "react";
import { Map, MapPinned, WifiOff } from "lucide-react";
import { useConnectionStatus } from "@/components/layout/connection-status-provider";
import { OfflineDataNotice } from "@/components/states/offline-data-notice";
import { useMeteoStationPositions } from "@/hooks/use-meteo-stations";
import { useWarnings } from "@/hooks/use-warnings";
import { usePointWarnings } from "@/hooks/use-point-warnings";
import { useWeatherStations } from "@/hooks/use-weather-stations";
import { WarningCard } from "@/components/warnings/warning-card";
import { PageLoadingSkeleton } from "@/components/states/loading-skeleton";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { DEFAULT_STATION_ID } from "@/lib/constants";
import { useI18n } from "@/lib/i18n";
import { locateSynopStations } from "@/lib/location-utils";
import { formatProvinceName, getProvinceForSelection } from "@/lib/provinces";
import { useWeatherStore } from "@/lib/store";
import { isWarningUnexpired } from "@/lib/warning-status";
import type { WeatherWarning } from "@/types/imgw";

function WarningGrid({ warnings, indexOffset = 0 }: { warnings: WeatherWarning[]; indexOffset?: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {warnings.map((warning, index) => (
        <WarningCard key={warning.id} warning={warning} index={index + indexOffset} />
      ))}
    </div>
  );
}

export function WarningsPanel() {
  const { language, t } = useI18n();
  const { data: warnings, fetchedAt, isPending, isError, refetch } = useWarnings();
  const { isUnverified } = useConnectionStatus();
  const selectedStationId = useWeatherStore((state) => state.selectedStationId);
  const selectedLocation = useWeatherStore((state) => state.selectedLocation);
  const [now, setNow] = useState<number | null>(null);
  const isGlobalLocation = selectedLocation?.region === "GLOBAL";
  const { data: stations } = useWeatherStations();
  const { data: positions = [] } = useMeteoStationPositions();
  const selectedStation =
    stations?.find((station) => station.id === selectedStationId) ??
    stations?.find((station) => station.id === DEFAULT_STATION_ID) ??
    stations?.[0];
  const stationPosition = selectedStation
    ? locateSynopStations(stations ?? [], positions).find((station) => station.id === selectedStation.id)
    : null;
  const localLatitude = selectedLocation?.latitude ?? stationPosition?.latitude;
  const localLongitude = selectedLocation?.longitude ?? stationPosition?.longitude;
  const meteoPointQuery = usePointWarnings("meteo", localLatitude, localLongitude, !isGlobalLocation);
  const hydroPointQuery = usePointWarnings("hydro", localLatitude, localLongitude, !isGlobalLocation);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setNow(Date.now()), 0);
    const intervalId = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, []);

  if (isGlobalLocation) {
    return (
      <EmptyState
        title={t("warnings.globalUnavailableTitle")}
        description={t("warnings.globalUnavailableDescription")}
      />
    );
  }
  if (isPending) return <PageLoadingSkeleton />;
  if (isError)
    return isUnverified ? (
      <EmptyState
        icon={WifiOff}
        title={t("warnings.offlineUnavailableTitle")}
        description={t("warnings.offlineUnavailableDescription")}
      />
    ) : (
      <ErrorState onRetry={() => refetch()} description={t("warnings.error")} />
    );
  const visibleWarnings = now === null ? warnings : warnings?.filter((warning) => isWarningUnexpired(warning, now));
  if (!visibleWarnings?.length) {
    if (!isUnverified)
      return <EmptyState title={t("warnings.emptyTitle")} description={t("warnings.emptyDescription")} />;
    return (
      <div className="space-y-4">
        <OfflineDataNotice
          title={t("warnings.offlineTitle")}
          description={t("warnings.offlineDescription")}
          fetchedAt={fetchedAt}
        />
        <EmptyState
          icon={WifiOff}
          title={t("warnings.offlineEmptyTitle")}
          description={t("warnings.offlineEmptyDescription")}
        />
      </div>
    );
  }

  const province = getProvinceForSelection(selectedLocation?.province, selectedStationId ?? DEFAULT_STATION_ID);
  const offlineNotice = isUnverified ? (
    <OfflineDataNotice
      title={t("warnings.offlineTitle")}
      description={t("warnings.offlineDescription")}
      fetchedAt={fetchedAt}
    />
  ) : null;
  const provinceLabel = province ? formatProvinceName(province, language) : null;
  const localLabel = meteoPointQuery.data?.area?.name ?? provinceLabel ?? selectedLocation?.name ?? "IMGW";
  const localWarningIds = new Set([
    ...(meteoPointQuery.data?.warnings ?? []).map((warning) => warning.id),
    ...(hydroPointQuery.data?.warnings ?? []).map((warning) => warning.id),
  ]);
  const localWarnings = visibleWarnings.filter((warning) => localWarningIds.has(warning.id));
  const otherWarnings = visibleWarnings.filter((warning) => !localWarningIds.has(warning.id));

  return (
    <div className="space-y-9">
      {offlineNotice}
      <section className="space-y-4">
        <div>
          <p className="section-kicker flex items-center gap-2">
            <MapPinned className="size-4" />
            {t("warnings.myProvince")}
          </p>
          <h2 className="mt-2 text-2xl font-semibold capitalize tracking-tight">{localLabel}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
            {t("warnings.myProvinceDescription", { province: localLabel })}
          </p>
        </div>
        {localWarnings.length ? (
          <WarningGrid warnings={localWarnings} />
        ) : (
          <EmptyState
            title={t("warnings.myProvinceEmptyTitle")}
            description={t("warnings.myProvinceEmptyDescription", { province: localLabel })}
          />
        )}
      </section>

      {otherWarnings.length > 0 && (
        <section className="space-y-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              <Map className="size-4" />
              {t("warnings.otherRegions")}
            </p>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">{t("warnings.otherRegionsDescription")}</p>
          </div>
          <WarningGrid warnings={otherWarnings} indexOffset={localWarnings.length} />
        </section>
      )}
    </div>
  );
}
