"use client";

import { handleTabListKeys } from "@/components/ui/segmented";
import { Fragment } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { parseDay, tripMoment } from "@/lib/tripDates";

export const TRIP_PHASES = ["before", "during", "after"] as const;
export type TripPhase = (typeof TRIP_PHASES)[number];

// Phase du moment (vue ouverte par défaut) : avant le départ, pendant, ou après le retour.
export function currentPhase(trip: { start_date: string; end_date: string }, today: string): TripPhase {
  return tripMoment(trip, today).kind;
}

// Étapes Avant · Pendant · Après, en puces sur une ligne (onglets) : la phase ouverte en encre, la phase du moment
// marquée d'un point. Le compte à rebours du départ est dans l'en-tête du voyage : la ligne reste courte, et le
// planning remonte dans le premier écran.
export function TripPhaseTimeline({
  trip,
  today,
  phase,
  onChange,
}: {
  trip: { start_date: string; end_date: string };
  today: string;
  phase: TripPhase;
  onChange: (phase: TripPhase) => void;
}) {
  const t = useTranslations("Planner.phases");
  const format = useFormatter();
  const moment = tripMoment(trip, today);
  const now = moment.kind;
  const range = format.dateTimeRange(parseDay(trip.start_date), parseDay(trip.end_date), { day: "numeric", month: "short" });
  const subtitles: Record<TripPhase, string> = {
    before: moment.kind === "before" ? t("beforePrepare") : t("beforeDone"),
    during: moment.kind === "during" ? t("dayOf", { day: moment.day, total: moment.total }) : range,
    after: t("afterSubtitle"),
  };

  return (
    <nav aria-label={t("label")}>
      <div role="tablist" aria-label={t("label")} onKeyDown={handleTabListKeys} className="flex items-center gap-1.5">
        {TRIP_PHASES.map((value, index) => {
          const active = value === phase;
          return (
            <Fragment key={value}>
              {index > 0 && <span aria-hidden="true" className="h-0 w-3 shrink border-t-2 border-dashed border-ink/25 sm:w-6" />}
              <button
                type="button"
                role="tab"
                aria-selected={active}
                // Vue de la phase (onglets et contenu) affichée en dessous.
                aria-controls="trip-view-panel"
                tabIndex={active ? undefined : -1}
                onClick={() => onChange(value)}
                className={`inline-flex min-w-0 items-center gap-1.5 rounded-full px-3 py-1.5 font-display text-label-md whitespace-nowrap transition focus-visible:ring-2 focus-visible:ring-accent/30 focus-visible:outline-none ${
                  active ? "bg-ink text-surface" : "bg-surface text-ink-soft ring-1 ring-line hover:text-ink"
                }`}
              >
                {value === now && (
                  <>
                    <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${active ? "bg-surface" : "bg-ink"}`} />
                    <span className="sr-only">{t("now")} : </span>
                  </>
                )}
                {t(value)}
                <span className={`max-sm:hidden ${active ? "text-surface/75" : "text-ink-soft/80"}`}>· {subtitles[value]}</span>
              </button>
            </Fragment>
          );
        })}
      </div>
    </nav>
  );
}
