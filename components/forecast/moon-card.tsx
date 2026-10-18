"use client";

import { useId } from "react";
import { Circle, Moon, RefreshCw, Sparkles, Sun } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LoadingSkeleton } from "@/components/states/loading-skeleton";
import { useMoon } from "@/hooks/use-moon";
import { useI18n } from "@/lib/i18n";
import { useWeatherStore } from "@/lib/store";
import { convertDistance } from "@/lib/weather-utils";
import { getMoonCalendarOffset, getMoonDiscPath, getMoonPhase } from "@/lib/moon-utils";
import { MOON_PHASES, type MoonDetails } from "@/types/moon";

const zodiacKeys = [
  "moon.zodiac.0",
  "moon.zodiac.1",
  "moon.zodiac.2",
  "moon.zodiac.3",
  "moon.zodiac.4",
  "moon.zodiac.5",
  "moon.zodiac.6",
  "moon.zodiac.7",
  "moon.zodiac.8",
  "moon.zodiac.9",
  "moon.zodiac.10",
  "moon.zodiac.11",
] as const;

function MoonDisc({
  illumination,
  waxing,
  label,
  small = false,
}: {
  illumination: number;
  waxing: boolean;
  label?: string;
  small?: boolean;
}) {
  const clipId = useId();
  return (
    <svg
      viewBox="0 0 100 100"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={small ? "mx-auto size-10 sm:size-14" : "size-16 shrink-0 min-[380px]:size-20 sm:size-28"}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="50" cy="50" r="40" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="40" className="fill-surface-muted stroke-border" />
      <path d={getMoonDiscPath(illumination, waxing)} className="fill-warning/85" />
      <g clipPath={`url(#${clipId})`} className="fill-foreground/10">
        <circle cx="32" cy="33" r="10" />
        <circle cx="62" cy="25" r="6" />
        <circle cx="70" cy="53" r="12" />
        <circle cx="38" cy="68" r="8" />
        <circle cx="58" cy="77" r="5" />
      </g>
      <circle cx="50" cy="50" r="40" className="fill-none stroke-border/60" />
    </svg>
  );
}

function MoonContent({ data }: { data: MoonDetails }) {
  const { t, locale } = useI18n();
  const distanceUnit = useWeatherStore((state) => state.distanceUnit);
  const { date, timeZone } = data;
  const phase = data.phaseOnDate?.phase ?? getMoonPhase(data.phaseAngle);
  const number = (value: number, digits = 1) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value);
  const eventDate = (value: string, year = false) =>
    new Intl.DateTimeFormat(locale, {
      timeZone,
      day: "numeric",
      month: "short",
      ...(year ? { year: "numeric" as const } : {}),
    }).format(new Date(value));
  const eventTime = (value: string) =>
    new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
      new Date(value),
    );
  const daysUntil = (value: string) => {
    const days = getMoonCalendarOffset(value, date, timeZone);
    return days === 0 ? t("moon.sameDay") : t("moon.inDays", { days });
  };
  const progress = Math.max(0, Math.min(100, (data.ageDays / data.cycleLengthDays) * 100));
  const distance = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 0 }).format(
    convertDistance(data.distanceKm, distanceUnit),
  );
  return (
    <>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-2 lg:gap-8">
        <div className="min-w-0">
          <div className="flex items-center gap-3 sm:gap-5">
            <MoonDisc
              illumination={data.illumination}
              waxing={data.phaseAngle < 180}
              label={t("moon.discLabel", { phase: t(`moon.phase.${phase}`) })}
            />
            <div className="min-w-0">
              {data.phaseOnDate && (
                <p className="mb-2 flex items-start gap-1.5 text-xs font-medium text-warning sm:text-sm">
                  <Sparkles aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  {t(data.isCurrentDay ? "moon.phaseToday" : "moon.phaseOnDate", {
                    phase: t(`moon.phase.${data.phaseOnDate.phase}`),
                  })}
                </p>
              )}
              <p className="text-2xl font-semibold tracking-tight tabular-nums min-[380px]:text-3xl sm:text-5xl">
                {number(data.illumination * 100)}%
              </p>
              <p className="mt-1 text-xs text-muted">{t("moon.illumination")}</p>
              <p className="mt-3 text-sm text-muted">{t("moon.newMoonIn", { when: daysUntil(data.nextNewMoon) })}</p>
            </div>
          </div>
          <div className="mt-5">
            <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
              <span className="text-muted">{t("moon.cycle")}</span>
              <span className="font-semibold tabular-nums">
                {t("moon.cycleDay", { day: Math.floor(data.ageDays) + 1, length: number(data.cycleLengthDays) })}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={t("moon.cycle")}
              aria-valuenow={Math.round(progress)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 overflow-hidden rounded-control bg-border/40"
            >
              <div className="h-full rounded-control bg-accent" style={{ width: `${progress}%` }} />
            </div>
            <div className="mt-2 flex justify-between gap-1 text-[0.6rem] text-muted sm:text-xs">
              {(["new", "firstQuarter", "full", "lastQuarter", "new"] as const).map((item, index) => (
                <span key={index}>{t(`moon.cycleLabel.${item}`)}</span>
              ))}
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-card bg-surface-muted/65 p-3">
              <dt className="flex items-center gap-1.5 text-xs text-muted">
                <Circle aria-hidden="true" className="size-3.5" />
                {t("moon.age")}
              </dt>
              <dd className="mt-2 font-semibold tabular-nums">{t("moon.daysValue", { days: number(data.ageDays) })}</dd>
            </div>
            <div className="rounded-card bg-surface-muted/65 p-3">
              <dt className="text-xs text-muted">{t("moon.distance")}</dt>
              <dd className="mt-2 font-semibold tabular-nums">
                {distance} {distanceUnit}
              </dd>
            </div>
            <div className="col-span-2 rounded-card bg-surface-muted/65 p-3 sm:col-span-1">
              <dt className="text-xs text-muted">{t("moon.zodiac")}</dt>
              <dd className="mt-2 font-semibold">{t(zodiacKeys[data.zodiacIndex])}</dd>
            </div>
          </dl>
        </div>
        <div className="min-w-0 space-y-5">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">{t("moon.eclipses")}</h4>
            <ul className="mt-3 divide-y divide-border/50 rounded-card bg-surface-muted/65 px-3">
              {data.eclipses.map((event) => {
                const Icon = event.body === "moon" ? Moon : Sun;
                return (
                  <li key={event.body} className="flex items-center gap-3 py-3">
                    <Icon
                      aria-hidden="true"
                      className={`size-9 shrink-0 rounded-control p-2 ${event.body === "moon" ? "bg-accent/10 text-accent" : "bg-warning/10 text-warning"}`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        {t(`moon.body.${event.body}`)} · {t(`moon.eclipse.${event.kind}`)}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        <time dateTime={event.peak}>{eventDate(event.peak, true)}</time> · {daysUntil(event.peak)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs leading-5 text-muted">{t("moon.eclipseScope")}</p>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">{t("moon.upcoming")}</h4>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {data.upcomingPhases.map((event) => {
                const angle = MOON_PHASES.indexOf(event.phase) * 45;
                return (
                  <li key={event.time} className="min-w-0 text-center">
                    <MoonDisc illumination={(1 - Math.cos((angle * Math.PI) / 180)) / 2} waxing={angle < 180} small />
                    <p className="mt-1 text-xs font-medium">{t(`moon.phase.${event.phase}`)}</p>
                    <time dateTime={event.time} className="mt-1 block text-xs leading-5 text-muted">
                      {eventDate(event.time)}
                      <span className="block tabular-nums">{eventTime(event.time)}</span>
                    </time>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
      <p className="mt-5 text-xs text-muted">
        {t(data.isCurrentDay ? "moon.asOf" : "moon.atNoon", { time: eventTime(data.referenceTime), timeZone })}
      </p>
      <details className="mt-3 border-t border-border/50 pt-3 text-xs leading-5 text-muted">
        <summary className="cursor-pointer rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
          {t("moon.about")}
        </summary>
        <p className="mt-2">{t("moon.source")}</p>
        <p className="mt-1">{t("moon.conventions")}</p>
      </details>
    </>
  );
}

export function MoonCard({ date, timeZone }: { date: string; timeZone: string }) {
  const { t } = useI18n();
  const titleId = useId();
  const query = useMoon(date, timeZone);
  const data = query.data;
  return (
    <Card role="region" aria-labelledby={titleId} className="p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={titleId} className="flex items-center gap-2 text-xl font-semibold">
          <Moon aria-hidden="true" className="size-6 text-accent" />
          {t("moon.title")}
        </h3>
        {data && (
          <span className="max-w-[55%] rounded-control bg-accent/10 px-3 py-1 text-center text-xs font-semibold text-accent">
            {t(`moon.phase.${data.phaseOnDate?.phase ?? getMoonPhase(data.phaseAngle)}`)}
          </span>
        )}
      </div>
      {query.isPending ? (
        <div className="mt-5 space-y-3" aria-busy="true" aria-label={t("moon.loading")}>
          <LoadingSkeleton className="h-28" />
          <LoadingSkeleton className="h-16" />
        </div>
      ) : query.isError || !data ? (
        <div className="mt-4 text-sm text-muted">
          <p>{t("moon.error")}</p>
          <Button variant="glass" className="mt-3" onClick={() => query.refetch()}>
            <RefreshCw aria-hidden="true" className="size-4" />
            {t("common.retry")}
          </Button>
        </div>
      ) : (
        <MoonContent data={data} />
      )}
    </Card>
  );
}
