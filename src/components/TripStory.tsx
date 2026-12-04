"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { CATEGORY_ICONS } from "@/components/TripPlanner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FilterBar, FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import {
  STORY_LAYOUTS,
  TRIP_STORY_MAX_HIGHLIGHTS,
  TRIP_STORY_MESSAGE_MAX,
  TRIP_STORY_OPINION_MAX,
  type StoryLayout,
  type TripItemCategory,
} from "@/schemas/trip.schema";

type StoryItem = { id: number; day: string; start_time: string; title: string; category: TripItemCategory };
type Highlight = { itemId: number; rating: number; opinion: string };
export type TripStoryData = { highlights: Highlight[]; message: string | null; layout: StoryLayout };
type Mutate = (path: string, method: string, body?: unknown) => Promise<boolean>;

const RATINGS = [1, 2, 3, 4, 5] as const;

// « Raconter mon voyage » (onglet Après) : le voyageur choisit ses moments forts (note, avis), ce qu'il veut mettre en
// avant et une mise en page, puis ouvre l'éditeur de récit prérempli (/post/new?trip=). Rien n'est publié sans lui.
export function TripStory({
  tripId,
  items,
  skipped,
  story,
  open,
  mutate,
}: {
  tripId: string;
  items: StoryItem[];
  // Activités pas faites d'après son carnet : jamais proposées comme moments forts.
  skipped: number[];
  story: TripStoryData | null;
  open: boolean;
  mutate: Mutate;
}) {
  const t = useTranslations("Planner.story");
  const tLayouts = useTranslations("PostEditor.editor.layouts");
  const router = useRouter();
  const [highlights, setHighlights] = useState<Highlight[]>(story?.highlights ?? []);
  const [message, setMessage] = useState(story?.message ?? "");
  const [layout, setLayout] = useState<StoryLayout>(story?.layout ?? "dayByDay");
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);

  const candidates = items
    .filter((item) => (item.category === "activity" || item.category === "food") && !skipped.includes(item.id))
    .sort((a, b) => a.day.localeCompare(b.day) || a.start_time.localeCompare(b.start_time));
  const full = highlights.length >= TRIP_STORY_MAX_HIGHLIGHTS;

  function update(next: Highlight[]) {
    setSaved(false);
    setHighlights(next);
  }

  function toggle(itemId: number) {
    const chosen = highlights.some((highlight) => highlight.itemId === itemId);
    if (chosen) return update(highlights.filter((highlight) => highlight.itemId !== itemId));
    if (!full) update([...highlights, { itemId, rating: 5, opinion: "" }]);
  }

  async function save(write: boolean) {
    setPending(true);
    // Après l'après-voyage : rien à enregistrer, le récit part de ce qui a été gardé.
    const ok = !open || (await mutate("/story", "PUT", { highlights, message, layout }));
    setPending(false);
    if (!ok) return;
    if (write) return router.push(`/post/new?trip=${tripId}`);
    setSaved(true);
  }

  return (
    <Card className="flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 font-display text-headline-sm text-ink">
          <Icon name="book" className="size-5 text-accent" />
          {t("title")}
        </h2>
        <p className="text-body-sm text-ink-soft">{open ? t("intro") : t("closed")}</p>
      </div>

      <fieldset disabled={!open || pending} className="flex flex-col gap-3">
        <legend className="mb-2 font-display text-label-lg text-ink">
          {t("highlightsQuestion")}
          <span className="ml-2 text-label-sm font-normal text-ink-soft">
            {t("highlightsCount", { count: highlights.length, max: TRIP_STORY_MAX_HIGHLIGHTS })}
          </span>
        </legend>
        {candidates.length === 0 && <p className="text-body-sm text-ink-soft">{t("noCandidates")}</p>}
        <ul className="flex flex-col gap-2">
          {candidates.map((item) => {
            const highlight = highlights.find((entry) => entry.itemId === item.id);
            return (
              <li key={item.id} className={`flex flex-col gap-2 rounded-lg px-3 py-2.5 ${highlight ? "border border-accent/40 bg-surface" : "bg-surface-muted"}`}>
                <button
                  type="button"
                  aria-pressed={Boolean(highlight)}
                  disabled={!highlight && full}
                  onClick={() => toggle(item.id)}
                  className="flex items-center gap-3 text-left focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none disabled:opacity-50"
                >
                  <Icon name={highlight ? "check" : CATEGORY_ICONS[item.category]} className={`size-4 shrink-0 ${highlight ? "text-accent" : "text-ink-soft"}`} />
                  <span className="min-w-0 flex-1 text-body-sm text-ink">{item.title}</span>
                </button>
                {highlight && (
                  <div className="flex flex-col gap-2 pl-7">
                    <FilterBar label={t("rating", { title: item.title })}>
                      {RATINGS.map((rating) => (
                        <FilterChip
                          key={rating}
                          active={highlight.rating === rating}
                          aria-label={t("ratingValue", { rating })}
                          onClick={() => update(highlights.map((entry) => (entry.itemId === item.id ? { ...entry, rating } : entry)))}
                        >
                          {rating}
                        </FilterChip>
                      ))}
                    </FilterBar>
                    <Input
                      value={highlight.opinion}
                      maxLength={TRIP_STORY_OPINION_MAX}
                      placeholder={t("opinionPlaceholder")}
                      aria-label={t("opinion", { title: item.title })}
                      onChange={(event) =>
                        update(highlights.map((entry) => (entry.itemId === item.id ? { ...entry, opinion: event.target.value } : entry)))
                      }
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </fieldset>

      <fieldset disabled={!open || pending} className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-label-lg text-ink">{t("messageQuestion")}</legend>
        <Textarea
          value={message}
          maxLength={TRIP_STORY_MESSAGE_MAX}
          placeholder={t("messagePlaceholder")}
          aria-label={t("messageQuestion")}
          onChange={(event) => {
            setSaved(false);
            setMessage(event.target.value);
          }}
          className="min-h-24"
        />
      </fieldset>

      <fieldset disabled={!open || pending} className="flex flex-col gap-2">
        <legend className="mb-2 font-display text-label-lg text-ink">{t("layoutQuestion")}</legend>
        <FilterBar label={t("layoutQuestion")}>
          {STORY_LAYOUTS.map((value) => (
            <FilterChip
              key={value}
              active={layout === value}
              onClick={() => {
                setSaved(false);
                setLayout(value);
              }}
            >
              {tLayouts(value)}
            </FilterChip>
          ))}
        </FilterBar>
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {saved && (
          <span role="status" className="mr-auto text-body-sm text-ink-soft">
            {t("saved")}
          </span>
        )}
        {open && (
          <Button variant="secondary" size="sm" disabled={pending} onClick={() => void save(false)}>
            {t("save")}
          </Button>
        )}
        <Button size="sm" disabled={pending} onClick={() => void save(true)} className="gap-1.5">
          <Icon name="edit" className="size-4" />
          {t("write")}
        </Button>
      </div>
    </Card>
  );
}
