"use client";

import { Select } from "@/components/ui/Select";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";
import { CATEGORY_ICONS } from "@/components/TripPlanner";
import { parseDay, tripDays } from "@/lib/tripDates";
import { TRIP_ITEM_CATEGORIES, TRIP_JOURNAL_MAX_ADDED, type TripItemCategory } from "@/schemas/trip.schema";

type JournalItem = { id: number; day: string; start_time: string; title: string; category: TripItemCategory };
type Added = { day: string; time: string; title: string; category: TripItemCategory };
// Délai après le dernier changement avant l'enregistrement automatique du brouillon.
const AUTOSAVE_MS = 1_500;

export type TripJournalData = { skipped: number[]; added: Added[]; finalized_at: string | null; reopen_until: string | null };
type Mutate = (path: string, method: string, body?: unknown) => Promise<boolean>;

// Carnet de voyage (onglet Après) : chaque voyageur note ce qu'il a vraiment fait. Le programme du groupe ne change pas
// (figé dès le lendemain du voyage) : seuls ses écarts sont enregistrés (activités pas faites, ajouts).
export function TripJournal({
  trip,
  items,
  journal,
  frozen,
  after,
  mutate,
}: {
  trip: { start_date: string; end_date: string };
  items: JournalItem[];
  journal: TripJournalData | null;
  frozen: boolean;
  // Après-voyage : modifiable jusqu'à afterUntil inclus (serveur), ensuite figé.
  after: { afterUntil: string; afterOpen: boolean };
  mutate: Mutate;
}) {
  const t = useTranslations("Planner.journal");
  const format = useFormatter();
  const confirm = useConfirm();
  const [skipped, setSkipped] = useState(() => new Set(journal?.skipped ?? []));
  const [added, setAdded] = useState<Added[]>(journal?.added ?? []);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const longDate = (value: string) => format.dateTime(new Date(value), { day: "numeric", month: "long", year: "numeric" });

  // Brouillon enregistré tout seul (peu après le dernier changement, et en quittant l'onglet) : changer de vue ne
  // perd plus rien.
  const draft = JSON.stringify({ skipped: [...skipped].sort((a, b) => a - b), added });
  const savedDraft = useRef(JSON.stringify({ skipped: [...(journal?.skipped ?? [])].sort((a, b) => a - b), added: journal?.added ?? [] }));
  const pendingDraft = useRef<string | null>(null);
  // Dernier mutate (l'enregistrement au démontage ne doit pas garder celui du premier rendu).
  const mutateRef = useRef(mutate);
  const editable = frozen && !journal?.finalized_at && after.afterOpen;

  async function saveDraft(body: string) {
    savedDraft.current = body;
    pendingDraft.current = null;
    if (await mutateRef.current("/journal", "PUT", { ...JSON.parse(body), finalize: false })) setSaved(true);
  }

  useEffect(() => {
    mutateRef.current = mutate;
  });
  useEffect(() => {
    if (!editable || draft === savedDraft.current) return;
    pendingDraft.current = draft;
    const timer = window.setTimeout(() => void saveDraft(draft), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  });
  useEffect(
    () => () => {
      const unsaved = pendingDraft.current;
      if (unsaved && unsaved !== savedDraft.current) {
        pendingDraft.current = null;
        void mutateRef.current("/journal", "PUT", { ...JSON.parse(unsaved), finalize: false });
      }
    },
    [],
  );

  async function reopen() {
    setPending(true);
    await mutate("/journal/reopen", "POST");
    setPending(false);
  }

  async function save(finalize: boolean) {
    if (finalize) {
      const confirmed = await confirm({
        title: t("finalizeConfirm.title"),
        message: t("finalizeConfirm.message"),
        confirmLabel: t("finalizeConfirm.action"),
        icon: "check",
      });
      if (!confirmed) return;
    }
    setPending(true);
    setSaved(false);
    savedDraft.current = draft;
    pendingDraft.current = null;
    const ok = await mutate("/journal", "PUT", { skipped: [...skipped], added, finalize });
    setPending(false);
    if (ok && !finalize) setSaved(true);
  }

  function toggle(id: number, done: boolean) {
    setSaved(false);
    setSkipped((current) => {
      const next = new Set(current);
      if (done) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (!frozen) {
    return (
      <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <Icon name="clock" className="size-8 text-accent" />
        <h2 className="font-display text-headline-sm text-ink">{t("title")}</h2>
        <p className="max-w-md text-body-sm text-ink-soft">{t("notYet")}</p>
      </Card>
    );
  }

  // Un mois après la fin : figé, finalisé ou non (le brouillon fait foi).
  if (journal?.finalized_at || !after.afterOpen) {
    const canReopen = after.afterOpen && journal?.reopen_until != null && new Date(journal.reopen_until) > new Date();
    const skippedIds = journal?.skipped ?? [];
    return (
      <Card className="flex flex-col gap-3 p-6">
        <h2 className="flex items-center gap-2 font-display text-headline-sm text-ink">
          <Icon name="check" className="size-5 text-accent" />
          {journal?.finalized_at ? t("finalizedTitle") : t("closedTitle")}
        </h2>
        <p className="text-body-sm text-ink-soft">
          {journal?.finalized_at
            ? t("finalizedSummary", {
                date: longDate(journal.finalized_at),
                done: items.filter((item) => !skippedIds.includes(item.id)).length,
                added: journal.added.length,
              })
            : t("closedSummary", {
                done: items.filter((item) => !skippedIds.includes(item.id)).length,
                added: journal?.added.length ?? 0,
              })}
        </p>
        {canReopen && (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" size="sm" disabled={pending} onClick={() => void reopen()} className="gap-1.5">
              <Icon name="edit" className="size-4" />
              {t("reopen")}
            </Button>
            <span className="text-label-sm text-ink-soft">
              {t("reopenUntil", { date: longDate(minDate(journal!.reopen_until!, `${after.afterUntil}T23:59:59`)) })}
            </span>
          </div>
        )}
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-2 p-6">
        <h2 className="flex items-center gap-2 font-display text-headline-sm text-ink">
          <Icon name="edit" className="size-5 text-accent" />
          {t("title")}
        </h2>
        <p className="text-body-sm text-ink-soft">{t("intro")}</p>
        <p className="text-label-sm text-ink-soft">{t("openUntil", { date: longDate(`${after.afterUntil}T12:00:00`) })}</p>
      </Card>

      {tripDays(trip.start_date, trip.end_date).map((day, index) => {
        const dayItems = items.filter((item) => item.day === day).sort((a, b) => a.start_time.localeCompare(b.start_time));
        const dayAdded = added.map((entry, position) => ({ entry, position })).filter(({ entry }) => entry.day === day);
        return (
          <Card key={day} className="flex flex-col gap-3 p-4 sm:p-6">
            <h3 className="font-display text-label-lg text-ink">
              {t("dayHeading", { number: index + 1, date: format.dateTime(parseDay(day), { weekday: "long", day: "numeric", month: "long" }) })}
            </h3>
            {dayItems.length === 0 && dayAdded.length === 0 && <p className="text-body-sm text-ink-soft">{t("emptyDay")}</p>}
            <ul className="flex flex-col gap-2">
              {dayItems.map((item) => {
                const done = !skipped.has(item.id);
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-surface-muted px-3 py-2.5">
                    <Icon name={CATEGORY_ICONS[item.category]} className="size-4 shrink-0 text-ink-soft" />
                    <span className="shrink-0 text-body-sm text-ink-soft tabular-nums">{item.start_time.slice(0, 5)}</span>
                    <span className={`min-w-0 flex-1 text-body-sm ${done ? "text-ink" : "text-ink-soft line-through"}`}>{item.title}</span>
                    <div role="group" aria-label={item.title} className="flex shrink-0 gap-1 rounded-lg bg-surface p-0.5">
                      {([true, false] as const).map((value) => (
                        <button
                          key={String(value)}
                          type="button"
                          aria-pressed={done === value}
                          onClick={() => toggle(item.id, value)}
                          className={`rounded-md px-2.5 py-1 text-label-md transition focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none ${
                            done === value ? (value ? "bg-accent text-on-accent" : "bg-ink text-surface") : "text-ink-soft hover:text-ink"
                          }`}
                        >
                          {value ? t("done") : t("skipped")}
                        </button>
                      ))}
                    </div>
                  </li>
                );
              })}
              {dayAdded.map(({ entry, position }) => (
                <li key={`added-${position}`} className="flex items-center gap-3 rounded-lg border border-dashed border-accent/40 px-3 py-2.5">
                  <Icon name={CATEGORY_ICONS[entry.category]} className="size-4 shrink-0 text-accent" />
                  <span className="shrink-0 text-body-sm text-ink-soft tabular-nums">{entry.time}</span>
                  <span className="min-w-0 flex-1 text-body-sm text-ink">{entry.title}</span>
                  <span className="hidden text-label-sm text-accent sm:inline">{t("addedBadge")}</span>
                  <IconButton
                    icon="close"
                    label={t("removeAdded", { title: entry.title })}
                    onClick={() => {
                      setSaved(false);
                      setAdded((current) => current.filter((_, other) => other !== position));
                    }}
                  />
                </li>
              ))}
            </ul>
            {added.length < TRIP_JOURNAL_MAX_ADDED && (
              <AddEntryForm
                day={day}
                onAdd={(entry) => {
                  setSaved(false);
                  setAdded((current) => [...current, entry]);
                }}
              />
            )}
          </Card>
        );
      })}

      <div className="sticky bottom-4 z-10 max-md:above-tab-bar flex flex-wrap items-center justify-end gap-2 rounded-lg border border-line bg-surface p-3 shadow-sm">
        {saved && (
          <span role="status" className="mr-auto text-body-sm text-ink-soft">
            {t("savedDraft")}
          </span>
        )}
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => void save(false)}>
          {t("saveDraft")}
        </Button>
        <Button size="sm" disabled={pending} onClick={() => void save(true)} className="gap-1.5">
          <Icon name="check" className="size-4" />
          {t("finalize")}
        </Button>
      </div>
    </div>
  );
}

// « J'ai aussi fait… » : un ajout hors programme sur ce jour (heure, titre, type).
function AddEntryForm({ day, onAdd }: { day: string; onAdd: (entry: Added) => void }) {
  const t = useTranslations("Planner");
  const [open, setOpen] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    if (!title) return;
    onAdd({ day, time: String(form.get("time") ?? "12:00"), title, category: String(form.get("category")) as TripItemCategory });
    setOpen(false);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 self-start text-body-sm font-medium text-accent hover:underline">
        <Icon name="add" className="size-4" />
        {t("journal.addEntry")}
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-2 sm:grid-cols-[110px_minmax(0,1fr)_150px_auto] sm:items-center">
      <Input name="time" type="time" defaultValue="12:00" aria-label={t("journal.time")} required />
      <Input name="title" maxLength={120} placeholder={t("journal.titlePlaceholder")} aria-label={t("journal.entryTitle")} required autoFocus />
      <Select
        name="category"
        defaultValue="activity"
        aria-label={t("journal.category")}

      >
        {TRIP_ITEM_CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {t(`categories.${category}`)}
          </option>
        ))}
      </Select>
      <div className="flex gap-2">
        <Button type="submit" size="sm">
          {t("journal.add")}
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
          {t("journal.back")}
        </Button>
      </div>
    </form>
  );
}

// Réouverture possible jusqu'à la plus proche des deux dates (3 jours après la finalisation, fin de l'après-voyage).
function minDate(a: string, b: string) {
  return new Date(a) < new Date(b) ? a : b;
}
