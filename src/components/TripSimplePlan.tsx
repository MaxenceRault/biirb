"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CATEGORY_ICONS, parseDay, type TripItem } from "@/components/TripPlanner";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { endTime, timeLabel } from "@/lib/tripDates";

type SimpleItem = Pick<TripItem, "id" | "start_time" | "duration_minutes" | "title" | "category" | "pinned">;

// Une journée du planning simple (vrai voyage et démonstration) : heure, icône et titre, rien à modifier.
export function SimpleDay({
  number,
  day,
  items,
  lodging,
  today = false,
  onOpen,
  badge,
  alert,
}: {
  number: number;
  day: string;
  items: SimpleItem[];
  lodging?: string;
  today?: boolean;
  // Ouvre cette journée dans le planning détaillé ; absent : lecture seule (démonstration).
  onOpen?: () => void;
  badge?: (item: SimpleItem) => ReactNode;
  alert?: (item: SimpleItem) => ReactNode;
}) {
  const t = useTranslations("Planner");
  const format = useFormatter();
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-headline-sm text-ink">
          {t(today ? "days.today" : "days.label", { number })}
          <span className="ml-2 text-body-sm font-normal text-ink-soft">
            {format.dateTime(parseDay(day), { weekday: "long", day: "numeric", month: "long" })}
          </span>
        </h3>
        {onOpen && (
          <button type="button" onClick={onOpen} aria-label={t("planMode.openDay", { number })} className="shrink-0 font-display text-label-md text-ink-soft hover:text-ink hover:underline">
            {t("planMode.open")}
          </button>
        )}
      </div>
      {items.length === 0 && <p className="text-body-sm text-ink-soft">{t("days.empty")}</p>}
      <ul className="flex flex-col divide-y divide-line">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3 py-2.5">
            {/* Téléphone : heure de fin sous l'heure de début, pour laisser la largeur au titre. */}
            <span className="w-11 shrink-0 pt-0.5 font-display text-label-md text-ink-soft tabular-nums sm:w-28">
              <span className="hidden sm:inline">{timeLabel(item.start_time, item.duration_minutes)}</span>
              <span className="flex flex-col sm:hidden">
                {item.start_time}
                <span className="text-label-sm opacity-70">{endTime(item.start_time, item.duration_minutes)}</span>
              </span>
            </span>
            <Icon name={CATEGORY_ICONS[item.category]} className="mt-0.5 size-4.5 shrink-0 text-ink-soft" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2 text-body-md text-ink">
                {item.title}
                {item.pinned && (
                  <span role="img" aria-label={t("item.pinned")} title={t("item.pinnedHint")}>
                    <Icon name="lock" className="size-3.5 text-ink-soft" />
                  </span>
                )}
                {badge?.(item)}
              </span>
              {alert?.(item)}
            </div>
          </li>
        ))}
      </ul>
      {lodging && (
        <p className="flex items-center gap-2 border-t border-line pt-3 text-body-sm text-ink-soft">
          <Icon name={CATEGORY_ICONS.lodging} className="size-4 shrink-0" />
          {lodging}
        </p>
      )}
    </Card>
  );
}

// Rien n'est vérifié en direct (#69, #74) : une seule mention pour tout le programme simple.
export function SimplePlanNotice() {
  const t = useTranslations("Planner");
  return (
    <p className="flex items-center gap-1.5 text-label-sm text-ink-soft">
      <Icon name="info" className="size-3.5 shrink-0" />
      {t("planMode.toVerify")}
    </p>
  );
}
