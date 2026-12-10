"use client";

import { handleTabListKeys } from "@/components/ui/segmented";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Logo } from "@/components/ui/Logo";
import { parseDay, tripMoment } from "@/lib/tripDates";

export const TRIP_PHASES = ["before", "during", "after"] as const;
export type TripPhase = (typeof TRIP_PHASES)[number];

// Phase du moment (vue ouverte par défaut) : avant le départ, pendant, ou après le retour.
export function currentPhase(trip: { start_date: string; end_date: string }, today: string): TripPhase {
  return tripMoment(trip, today).kind;
}

// Fresque chronologique Avant · Pendant · Après : une route en pointillés (comme le tracé de la carte), une étape par
// phase, et l'oiseau du logo qui vole jusqu'à la phase ouverte (tourné vers l'arrière quand on revient en arrière).
// Le repère « aujourd'hui » marque la phase du moment.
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
  const reduceMotion = useReducedMotion();
  // Sens du vol, fixé au clic : l'oiseau regarde vers la phase où il va.
  const [backwards, setBackwards] = useState(false);
  const moment = tripMoment(trip, today);
  const now = moment.kind;
  const range = format.dateTimeRange(parseDay(trip.start_date), parseDay(trip.end_date), { day: "numeric", month: "short" });
  const subtitles: Record<TripPhase, string> = {
    before: moment.kind === "before" ? t("beforePrepare") : t("beforeDone"),
    during: moment.kind === "during" ? t("dayOf", { day: moment.day, total: moment.total }) : range,
    after: t("afterSubtitle"),
  };

  return (
    <nav aria-label={t("label")} className="rounded-lg border border-line bg-surface px-3 pt-4 pb-3 sm:px-6">
      <div role="tablist" aria-label={t("label")} onKeyDown={handleTabListKeys} className="relative grid grid-cols-3">
        {/* La route : pointillés entre la première et la dernière étape. */}
        <span aria-hidden="true" className="absolute top-[3.25rem] right-[16.66%] left-[16.66%] border-t-2 border-dashed border-ink/25" />
        {TRIP_PHASES.map((value) => {
          const active = value === phase;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={active}
              // Vue de la phase (onglets et contenu) affichée sous la fresque.
              aria-controls="trip-view-panel"
              tabIndex={active ? undefined : -1}
              onClick={() => {
                setBackwards(TRIP_PHASES.indexOf(value) < TRIP_PHASES.indexOf(phase));
                onChange(value);
              }}
              className="group relative flex flex-col items-center gap-1 rounded-lg px-1 pb-1 focus-visible:ring-2 focus-visible:ring-accent/30 focus-visible:outline-none"
            >
              {/* Emplacement de l'oiseau : il se pose au-dessus de l'étape ouverte (animation partagée entre les trois). */}
              <span className="flex h-10 items-end justify-center">
                {active && (
                  <motion.span
                    layoutId="trip-phase-bird"
                    transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 24 }}
                    className="block"
                  >
                    <Logo className={`size-9 transition-transform duration-300 ${backwards ? "-scale-x-100" : ""}`} />
                  </motion.span>
                )}
              </span>
              <span
                aria-hidden="true"
                className={`relative z-10 block size-3.5 rounded-full border-2 transition ${
                  active ? "border-accent bg-accent" : value === now ? "border-accent bg-surface" : "border-ink/30 bg-surface group-hover:border-ink/60"
                }`}
              />
              <span className={`mt-1 font-display text-label-lg ${active ? "text-ink" : "text-ink-soft group-hover:text-ink"}`}>{t(value)}</span>
              <span className="text-center text-label-sm text-ink-soft">{subtitles[value]}</span>
              {/* Compte à rebours jusqu'au départ, sous « Pendant », tant que le voyage n'a pas commencé. */}
              {value === "during" && moment.kind === "before" && (
                <span className="rounded-full bg-ink px-2 py-0.5 font-display text-label-sm text-surface tabular-nums">
                  {t("countdown", { days: moment.days })}
                </span>
              )}
              {value === now && <span className="rounded-full bg-accent/10 px-2 py-0.5 text-label-sm text-accent">{t("now")}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
