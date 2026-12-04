"use client";

import { useFormatter, useNow, useTranslations } from "next-intl";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { DayWeather, TripWeather } from "@/client/hooks/useTripWeather";
import type { TripWeatherKind } from "@/schemas/trip.schema";

const WEATHER_ICONS: Record<TripWeatherKind, IconName> = {
  clear: "sun",
  partly: "cloudSun",
  cloudy: "cloud",
  fog: "fog",
  rain: "rain",
  snow: "snow",
  storm: "storm",
};

// Au-delà, des prévisions sont dites « peut-être dépassées » (hors ligne, l'app montre les dernières gardées).
const STALE_MS = 6 * 60 * 60_000;

// Météo d'une journée du planning (#26). horizon : jour couvert par les prévisions ; au-delà, rien n'est affiché
// (ni estimé). Source citée, exigée par la licence CC BY 4.0 de MET Norway, avec l'heure de calcul des prévisions.
export function DayWeatherLine({ weather, day, horizon }: { weather: TripWeather | null; day: string; horizon: boolean }) {
  const t = useTranslations("Planner.weather");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  if (!weather || !horizon) return null;
  const forecast: DayWeather | undefined = weather.days.find((entry) => entry.day === day);

  if (!forecast) {
    return weather.unavailable ? <p className="text-label-sm text-ink-soft">{t("unavailable")}</p> : null;
  }
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink">
      <Icon name={WEATHER_ICONS[forecast.kind]} className="size-4 text-ink-soft" />
      <span>
        {t(forecast.place ? "summaryAt" : "summary", {
          kind: t(`kinds.${forecast.kind}`),
          place: forecast.place ?? "",
          min: forecast.min,
          max: forecast.max,
          rain: forecast.precipitationMm,
        })}
      </span>
      <a href="https://www.met.no/en" target="_blank" rel="noopener noreferrer" className="text-label-sm text-ink-soft hover:underline">
        {t("source")}
      </a>
      {weather.updatedAt && <UpdatedAt updatedAt={new Date(weather.updatedAt)} now={now} format={format} t={t} />}
    </p>
  );
}

// « mises à jour à 14:05 », la veille ou avant : avec la date ; trop anciennes : signalé.
function UpdatedAt({
  updatedAt,
  now,
  format,
  t,
}: {
  updatedAt: Date;
  now: Date;
  format: ReturnType<typeof useFormatter>;
  t: ReturnType<typeof useTranslations<"Planner.weather">>;
}) {
  const stale = now.getTime() - updatedAt.getTime() > STALE_MS;
  const key = stale ? "updatedStale" : updatedAt.toDateString() === now.toDateString() ? "updatedAt" : "updatedOn";
  return (
    <span className={`text-label-sm ${stale ? "font-medium text-ink" : "text-ink-soft"}`}>
      {t(key, {
        time: format.dateTime(updatedAt, { hour: "2-digit", minute: "2-digit" }),
        date: format.dateTime(updatedAt, { day: "numeric", month: "short" }),
      })}
    </span>
  );
}
