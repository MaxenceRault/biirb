"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FilterBar, FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import {
  TRIP_FEEDBACK_CHANGE,
  TRIP_FEEDBACK_LIKED,
  TRIP_FEEDBACK_PACE,
  type TripFeedback as Feedback,
} from "@/schemas/trip.schema";

type Mutate = (path: string, method: string, body?: unknown) => Promise<boolean>;

// Retour pour Biirbou (onglet Après) : trois questions à puces, sans texte ; préremplit les curseurs du prochain voyage.
export function TripFeedback({ feedback, open, mutate }: { feedback: Feedback | null; open: boolean; mutate: Mutate }) {
  const t = useTranslations("Planner.feedback");
  const [pace, setPace] = useState<Feedback["pace"]>(feedback?.pace ?? null);
  const [liked, setLiked] = useState<Feedback["liked"]>(feedback?.liked ?? []);
  const [change, setChange] = useState<Feedback["change"]>(feedback?.change ?? []);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const empty = pace === null && liked.length === 0 && change.length === 0;

  function toggle<T extends string>(list: T[], value: T) {
    setSaved(false);
    return list.includes(value) ? list.filter((other) => other !== value) : [...list, value];
  }

  async function save() {
    setPending(true);
    const ok = await mutate("/feedback", "PUT", { pace, liked, change });
    setPending(false);
    setSaved(ok);
  }

  return (
    <Card className="flex flex-col gap-5 p-6">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 font-display text-headline-sm text-ink">
          <Icon name="sparkles" className="size-5 text-accent" />
          {t("title")}
        </h2>
        <p className="text-body-sm text-ink-soft">{open ? t("intro") : t("closed")}</p>
      </div>

      <fieldset disabled={!open || pending} className="flex flex-col gap-5">
        <Question legend={t("pace.question")}>
          {TRIP_FEEDBACK_PACE.map((value) => (
            <FilterChip
              key={value}
              active={pace === value}
              onClick={() => {
                setSaved(false);
                setPace(pace === value ? null : value);
              }}
            >
              {t(`pace.${value}`)}
            </FilterChip>
          ))}
        </Question>
        <Question legend={t("liked.question")} hint={t("several")}>
          {TRIP_FEEDBACK_LIKED.map((value) => (
            <FilterChip key={value} active={liked.includes(value)} onClick={() => setLiked(toggle(liked, value))}>
              {t(`liked.${value}`)}
            </FilterChip>
          ))}
        </Question>
        <Question legend={t("change.question")} hint={t("several")}>
          {TRIP_FEEDBACK_CHANGE.map((value) => (
            <FilterChip key={value} active={change.includes(value)} onClick={() => setChange(toggle(change, value))}>
              {t(`change.${value}`)}
            </FilterChip>
          ))}
        </Question>
      </fieldset>

      {open && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {saved && (
            <span role="status" className="mr-auto text-body-sm text-ink-soft">
              {t("saved")}
            </span>
          )}
          <Button size="sm" disabled={pending || empty} onClick={() => void save()}>
            {t("save")}
          </Button>
        </div>
      )}
    </Card>
  );
}

function Question({ legend, hint, children }: { legend: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-display text-label-lg text-ink">
        {legend}
        {hint && <span className="ml-2 text-label-sm font-normal text-ink-soft">{hint}</span>}
      </p>
      <FilterBar label={legend}>{children}</FilterBar>
    </div>
  );
}
