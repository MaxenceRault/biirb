"use client";

import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { TripLodging } from "@/components/TripLodging";
import { tripDays } from "@/lib/tripDates";

// Sections de la page d'un voyage vers lesquelles mène la carte (ancres posées par TripPlanner).
export const PREP_TARGETS = { days: "trip-days", tasks: "trip-tasks", budget: "trip-budget" } as const;

type Row = { key: "lodging" | "tasks" | "budget"; icon: IconName; done: boolean; detail: string; target: string };

// « À préparer » (étape Avant) : ce qui reste à faire avant le départ, calculé sur les données déjà chargées
// (logements par nuit, checklist, budget fixé). Chaque ligne mène à sa section ; rien n'est enregistré ici.
export function TripPrepCard({
  trip,
  lodgings,
  tasks,
  className = "",
}: {
  trip: { start_date: string; end_date: string; budget_target: number | null };
  lodgings: TripLodging[];
  tasks: { done: boolean }[];
  className?: string;
}) {
  const t = useTranslations("Planner.prep");
  // Une nuit par jour, sauf le dernier (retour).
  const nights = tripDays(trip.start_date, trip.end_date).slice(0, -1);
  const missingNights = nights.filter((night) => !lodgings.some((lodging) => lodging.day === night)).length;
  const doneTasks = tasks.filter((task) => task.done).length;

  const rows: Row[] = [
    ...(nights.length > 0
      ? [{ key: "lodging" as const, icon: "hotel" as const, done: missingNights === 0, detail: missingNights === 0 ? t("lodgingDone") : t("lodgingMissing", { count: missingNights }), target: PREP_TARGETS.days }]
      : []),
    {
      key: "tasks",
      icon: "check",
      done: tasks.length > 0 && doneTasks === tasks.length,
      detail: tasks.length === 0 ? t("tasksEmpty") : t("tasksProgress", { done: doneTasks, total: tasks.length }),
      target: PREP_TARGETS.tasks,
    },
    { key: "budget", icon: "wallet", done: trip.budget_target !== null, detail: trip.budget_target !== null ? t("budgetDone") : t("budgetMissing"), target: PREP_TARGETS.budget },
  ];
  const done = rows.filter((row) => row.done).length;

  function go(target: string) {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(target)?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
  }

  return (
    <Card className={`flex flex-col ${className}`}>
      <div className="flex flex-col gap-2 p-5 pb-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-headline-sm text-ink">{t("title")}</h2>
          <span className="text-label-md text-ink-soft">{t("progress", { done, total: rows.length })}</span>
        </div>
        <div
          role="progressbar"
          aria-label={t("title")}
          aria-valuemin={0}
          aria-valuemax={rows.length}
          aria-valuenow={done}
          className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
        >
          <div className="h-full rounded-full bg-ink transition-[width]" style={{ width: `${(done / rows.length) * 100}%` }} />
        </div>
      </div>
      <ul className="flex flex-col border-t border-line">
        {rows.map((row) => (
          <li key={row.key} className="border-b border-line last:border-b-0">
            <button
              type="button"
              onClick={() => go(row.target)}
              className="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-surface-muted/60 focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
            >
              <Icon name={row.done ? "check" : row.icon} className={`size-5 shrink-0 ${row.done ? "text-ink" : "text-ink-soft"}`} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`font-display text-label-lg ${row.done ? "text-ink-soft line-through decoration-ink-soft/50" : "text-ink"}`}>{t(`${row.key}Title`)}</span>
                <span className="text-body-sm text-ink-soft">{row.detail}</span>
              </span>
              {!row.done && <Icon name="arrowBack" className="size-4 shrink-0 rotate-180 text-ink-soft" />}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
