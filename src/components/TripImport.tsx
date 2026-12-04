"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { apiFetch } from "@/client/session";
import type { Place } from "@/client/hooks/usePlaceSearch";
import { Badge } from "@/components/ui/Badge";
import { Tooltip } from "@/components/ui/Tooltip";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FormError } from "@/components/ui/FormError";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { ReasoningText } from "@/components/ui/ReasoningText";
import { CATEGORY_ICONS } from "@/components/TripPlanner";
import { parseDay, timeLabel } from "@/lib/tripDates";
import type { TripItemCategory } from "@/schemas/trip.schema";

export type BookedItem = { day: string; startTime: string; durationMinutes: number | null; title: string; category: TripItemCategory };
export type ImportedLodging = { day: string; title: string; address: string | null; url: string | null };
export type ImportDraft = {
  destinations: Place[];
  startDate: string | null;
  endDate: string | null;
  travelers: number | null;
  items: BookedItem[];
  // Une ligne par nuit : enregistrées dans le bloc Logement de chaque journée.
  lodgings: ImportedLodging[];
  // Ville du jour (lieu GeoNames) : pas affichée, sert à la carte du voyage créé.
  dayPlaces: { day: string; placeId: number; name: string }[];
};

// Nuits consécutives dans le même logement regroupées en un séjour (affichage de la vérification).
function lodgingStays(lodgings: ImportedLodging[]) {
  const stays: { first: string; last: string; nights: number; lodging: ImportedLodging }[] = [];
  for (const lodging of lodgings) {
    const stay = stays.at(-1);
    const next = stay && new Date(Date.parse(stay.last) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const same = stay && stay.lodging.title === lodging.title && stay.lodging.address === lodging.address && stay.lodging.url === lodging.url;
    if (stay && same && next === lodging.day) Object.assign(stay, { last: lodging.day, nights: stay.nights + 1 });
    else stays.push({ first: lodging.day, last: lodging.day, nights: 1, lodging });
  }
  return stays;
}

// Même limite que le serveur (src/server/tripImport.ts) : refusé tout de suite, sans envoi.
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = ".pdf,.xlsx,.csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";
const KNOWN_ERRORS = ["UNSUPPORTED_FILE", "FILE_TOO_LARGE", "UNREADABLE_FILE", "IMPORT_REJECTED", "AI_UNAVAILABLE", "DAILY_LIMIT_REACHED", "AI_DISABLED", "TOO_MANY_REQUESTS"];

// « J'ai déjà mon voyage » : Biirbou lit le document (rien n'est gardé), le voyageur vérifie, puis le formulaire est
// prérempli. Les réservations deviennent des activités gardées à la création.
export function TripImport({ onUse }: { onUse: (draft: ImportDraft) => void }) {
  const t = useTranslations("Planner.import");
  const format = useFormatter();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ status: "idle" | "reading" } | { status: "review"; draft: ImportDraft } | { status: "error"; code: string }>({
    status: "idle",
  });

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > MAX_BYTES) return setState({ status: "error", code: "FILE_TOO_LARGE" });
    setState({ status: "reading" });
    const body = new FormData();
    body.append("file", file);
    const result = await apiFetch<{ draft: ImportDraft }>("/api/v1/trips/import", { method: "POST", body });
    if ("error" in result) return setState({ status: "error", code: KNOWN_ERRORS.includes(result.error) ? result.error : "generic" });
    setState({ status: "review", draft: result.data.draft });
  }

  const date = (day: string) => format.dateTime(parseDay(day), { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="flex flex-col gap-3">
      <input ref={input} type="file" accept={ACCEPT} onChange={(event) => void handleFile(event)} className="sr-only" tabIndex={-1} aria-hidden="true" />
      {state.status !== "review" && (
        <div className="flex">
          <Tooltip content={t("formats")} align="start">
            <Button variant="secondary" size="sm" onClick={() => input.current?.click()} disabled={state.status === "reading"} className="gap-1.5">
              <Icon name="download" className="size-4 rotate-180" />
              {t("open")}
            </Button>
          </Tooltip>
        </div>
      )}
      {state.status === "reading" && <ReasoningText phrases={t.raw("reading") as string[]} />}
      {state.status === "error" && <FormError>{t(`errors.${state.code}`)}</FormError>}

      {state.status === "review" && (
        <Card className="flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1">
            <h3 className="font-display text-label-lg text-ink">{t("reviewTitle")}</h3>
            <p className="text-body-sm text-ink-soft">{t("reviewIntro")}</p>
          </div>
          <dl className="grid gap-2 text-body-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-4">
            <dt className="font-display text-label-md text-ink-soft">{t("places")}</dt>
            <dd className="text-ink">{state.draft.destinations.map((place) => place.label).join(" · ") || t("unknown")}</dd>
            <dt className="font-display text-label-md text-ink-soft">{t("dates")}</dt>
            <dd className="text-ink">
              {state.draft.startDate && state.draft.endDate ? t("dateRange", { start: date(state.draft.startDate), end: date(state.draft.endDate) }) : t("unknownDates")}
            </dd>
            <dt className="font-display text-label-md text-ink-soft">{t("travelers")}</dt>
            <dd className="text-ink">{state.draft.travelers ?? t("unknown")}</dd>
          </dl>
          {state.draft.items.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="font-display text-label-md text-ink-soft">{t("itemsTitle", { count: state.draft.items.length })}</p>
              <ul className="flex flex-col gap-1.5">
                {state.draft.items.map((item, index) => (
                  <li key={`${item.day}-${item.startTime}-${index}`} className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-body-sm text-ink">
                    <Icon name={CATEGORY_ICONS[item.category]} className="size-4 shrink-0 text-ink-soft" />
                    <span className="shrink-0 text-ink-soft">
                      {format.dateTime(parseDay(item.day), { day: "numeric", month: "short" })} · {timeLabel(item.startTime, item.durationMinutes)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    <IconButton
                      icon="close"
                      label={t("removeItem", { title: item.title })}
                      onClick={() =>
                        setState({ status: "review", draft: { ...state.draft, items: state.draft.items.filter((_, other) => other !== index) } })
                      }
                    />
                  </li>
                ))}
              </ul>
              <p className="flex items-center gap-1.5 text-label-sm text-ink-soft">
                <Badge tone="accent">
                  <Icon name="lock" className="size-3" />
                  {t("kept")}
                </Badge>
                {t("keptHint")}
              </p>
            </div>
          ) : (
            <p className="text-body-sm text-ink-soft">{t("noItems")}</p>
          )}
          {state.draft.lodgings.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="font-display text-label-md text-ink-soft">{t("lodgingsTitle", { count: state.draft.lodgings.length })}</p>
              <ul className="flex flex-col gap-1.5">
                {lodgingStays(state.draft.lodgings).map((stay) => (
                  <li key={stay.first} className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-body-sm text-ink">
                    <Icon name="hotel" className="size-4 shrink-0 text-ink-soft" />
                    <span className="shrink-0 text-ink-soft">
                      {t("lodgingNights", { count: stay.nights, start: format.dateTime(parseDay(stay.first), { day: "numeric", month: "short" }) })}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{stay.lodging.title}</span>
                    <IconButton
                      icon="close"
                      label={t("removeItem", { title: stay.lodging.title })}
                      onClick={() =>
                        setState({
                          status: "review",
                          draft: { ...state.draft, lodgings: state.draft.lodgings.filter((lodging) => lodging.day < stay.first || lodging.day > stay.last) },
                        })
                      }
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-label-sm text-ink-soft">{t("privacy")}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setState({ status: "idle" })}>
              {t("cancel")}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onUse(state.draft);
                setState({ status: "idle" });
              }}
              className="gap-1.5"
            >
              <Icon name="check" className="size-4" />
              {t("use")}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
