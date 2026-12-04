"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/Badge";
import { Biirbou, type BiirbouMood } from "@/components/ui/Biirbou";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FilterBar, FilterChip } from "@/components/ui/FilterChip";
import { Icon } from "@/components/ui/Icon";
import { ReasoningText } from "@/components/ui/ReasoningText";
import { CATEGORY_ICONS, parseDay, tripDays, type Trip, type TripItem } from "@/components/TripPlanner";
import { TripMap } from "@/components/TripMap";
import { TripTableView } from "@/components/TripTableView";
import { TripWrapped } from "@/components/TripWrapped";
import { DEMO_AFTER_FEATURES, DEMO_ITEMS, DEMO_JOURNAL, DEMO_PINS, DEMO_QUESTIONS, DEMO_TASKS, DEMO_TRIP, type DemoItem } from "@/lib/demoTrip";
import { timeLabel } from "@/lib/tripDates";

// Mêmes durées que le panneau Biirbou du planning (TripCopilot).
const THINK_MS = 1_400;
const CHEER_MS = 2_500;
const SAD_MS = 1_500;

type Exchange = { key: string; phase: "thinking" | "answered"; decision: "pending" | "accepted" | "refused" };

// Voyage de démonstration (#92) : lecture seule par construction (aucun appel à l'API, aucun bouton qui écrit),
// réponses de Biirbou pré-enregistrées. Seule une proposition acceptée change le programme affiché, jamais enregistrée.
export function TripDemo({ startDate, endDate }: { startDate: string; endDate: string }) {
  const t = useTranslations("TripDemo");
  const tp = useTranslations("Planner");
  const format = useFormatter();
  const [view, setView] = useState<"plan" | "table" | "after">("plan");
  const [added, setAdded] = useState<DemoItem[]>([]);
  const copilot = useDemoCopilot((item) => setAdded((current) => (current.some(({ key }) => key === item.key) ? current : [...current, item])));
  const copilotRef = useRef<HTMLDivElement>(null);
  const days = tripDays(startDate, endDate);
  const demoItems = [...DEMO_ITEMS, ...added].sort((a, b) => a.day - b.day || a.time.localeCompare(b.time));
  const budgetTotal = Object.values(DEMO_TRIP.budget).reduce((sum, value) => sum + value, 0);
  const money = (value: number) => format.number(value, { style: "currency", currency: DEMO_TRIP.currency, maximumFractionDigits: 0 });

  // Mêmes formes que l'API, pour réutiliser la vue Tableau en lecture seule.
  const items: TripItem[] = demoItems.map((item, index) => ({
    id: index + 1,
    day: days[item.day],
    start_time: item.time,
    duration_minutes: item.duration,
    title: t(`items.${item.key}`),
    description: null,
    category: item.category,
    color: null,
    outdoor: item.outdoor ?? null,
    origin: "ai",
    place_name: null,
    note: null,
    source_post: null,
    pinned: false,
    version: 1,
  }));
  const trip: Trip = {
    id: "demo",
    title: t("title"),
    destination_country_code: DEMO_TRIP.country,
    destination_name: t("pins.lisbon"),
    start_date: startDate,
    end_date: endDate,
    archetype: { slug: DEMO_TRIP.archetype, label: t("archetype") },
    budget_lodging: DEMO_TRIP.budget.lodging,
    budget_transit: DEMO_TRIP.budget.transit,
    budget_dining: DEMO_TRIP.budget.dining,
    budget_activities: DEMO_TRIP.budget.activities,
    budget_target: null,
    source_post_count: 0,
    generated_at: null,
    season_note: t("season"),
    destinations: [{ country_code: DEMO_TRIP.country, place_id: DEMO_TRIP.placeId, name: t("pins.lisbon") }],
    instructions: null,
    traveler_count: DEMO_TRIP.travelers,
    memory: null,
    notes: null,
    version: 1,
    source_post: null,
  };
  const map = {
    pins: DEMO_PINS.map((pin) => ({
      name: t(`pins.${pin.key}`),
      latitude: pin.latitude,
      longitude: pin.longitude,
      stays: pin.stays.map(([first, last]) => ({ start: days[first], end: days[last] })),
    })),
    route: [DEMO_PINS[0], DEMO_PINS[1], DEMO_PINS[0]].map((pin): [number, number] => [pin.longitude, pin.latitude]),
  };
  // « Mon bilan » du voyage terminé, avec un carnet d'exemple (une activité pas faite, un ajout).
  const wrapped = {
    startDate,
    endDate,
    countries: [DEMO_TRIP.country],
    items: items.map(({ id, day, start_time, title, category }) => ({ id, day, start_time, title, category })),
    journal: {
      skipped: items.filter((_, index) => (DEMO_JOURNAL.skipped as readonly string[]).includes(demoItems[index].key)).map(({ id }) => id),
      added: DEMO_JOURNAL.added.map(({ key, day, time, category }) => ({ day: days[day], time, title: t(`items.${key}`), category })),
    },
    pins: map.pins.map(({ name, latitude, longitude }) => ({ name, latitude, longitude })),
    route: map.route,
  };

  function adaptDay() {
    copilot.ask("rain");
    copilotRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4 border-accent/30 bg-accent/5 p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <p className="flex items-center gap-2 font-display text-label-lg text-ink">
            <Icon name="visibility" className="size-4.5 text-accent" />
            {t("banner.title")}
          </p>
          <p className="text-body-sm text-ink-soft">{t("banner.text")}</p>
        </div>
        <Link href="/planner?demo=1" className={buttonClassName("md", "shrink-0 gap-2")}>
          <Icon name="sparkles" className="size-4.5" />
          {t("createMine")}
        </Link>
      </Card>

      <header className="flex flex-col gap-3">
        <h1 className="font-display text-headline-lg text-ink">{t("title")}</h1>
        <div className="flex flex-wrap gap-2 text-body-sm text-ink-soft">
          <Badge>
            <Icon name="pin" className="size-3.5" />
            {t("pins.lisbon")} · {t("pins.sintra")}
          </Badge>
          <Badge>
            <Icon name="calendar" className="size-3.5" />
            {format.dateTimeRange(parseDay(startDate), parseDay(endDate), { day: "numeric", month: "long" })}
          </Badge>
          <Badge>
            <Icon name="group" className="size-3.5" />
            {t("travelers", { count: DEMO_TRIP.travelers })}
          </Badge>
          <Badge>
            <Icon name="category" className="size-3.5" />
            {t("archetype")}
          </Badge>
        </div>
        <p className="max-w-3xl text-body-sm text-ink-soft">{t("season")}</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div data-tour="demo-plan" className="flex min-w-0 flex-col gap-4">
          <div data-tour="demo-views" className="w-fit">
          <FilterBar label={tp("views.label")}>
            <FilterChip active={view === "plan"} onClick={() => setView("plan")}>
              <Icon name="calendar" className="size-4" />
              {tp("views.plan")}
            </FilterChip>
            <FilterChip active={view === "table"} onClick={() => setView("table")}>
              <Icon name="table" className="size-4" />
              {tp("views.table")}
            </FilterChip>
            <FilterChip active={view === "after"} onClick={() => setView("after")}>
              <Icon name="sparkles" className="size-4" />
              {t("after.view")}
            </FilterChip>
          </FilterBar>
          </div>

          {view === "after" ? (
            <div className="flex flex-col gap-4">
              <p className="text-body-sm text-ink-soft">{t("after.intro")}</p>
              <TripWrapped title={t("title")} input={wrapped} />
              <Card className="flex flex-col gap-3 p-5">
                <h2 className="font-display text-headline-sm text-ink">{t("after.title")}</h2>
                <ul className="flex flex-col gap-3">
                  {DEMO_AFTER_FEATURES.map(({ key, icon }) => (
                    <li key={key} className="flex items-start gap-3">
                      <Icon name={icon} className="mt-0.5 size-4.5 shrink-0 text-accent" />
                      <span className="flex flex-col">
                        <span className="font-display text-label-lg text-ink">{t(`after.features.${key}.title`)}</span>
                        <span className="text-body-sm text-ink-soft">{t(`after.features.${key}.text`)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          ) : view === "table" ? (
            <TripTableView trip={trip} items={items} canEdit={false} onColor={async () => false} />
          ) : (
            <>
              {/* Comme sous chaque activité de Biirbou du vrai planning : rien n'est vérifié en direct (#69, #74). */}
              <p className="flex items-center gap-1.5 text-label-sm text-ink-soft">
                <Icon name="info" className="size-3.5 shrink-0" />
                {t("toVerify")}
              </p>
              {days.map((day, index) => (
                <Card key={day} className="flex flex-col gap-3 p-5">
                  <h2 className="font-display text-headline-sm text-ink">
                    {t("day", { number: index + 1 })}
                    <span className="ml-2 text-body-sm font-normal text-ink-soft">{format.dateTime(parseDay(day), { weekday: "long", day: "numeric", month: "long" })}</span>
                  </h2>
                  <ul className="flex flex-col divide-y divide-line">
                    {items
                      .filter((item) => item.day === day)
                      .map((item) => {
                        const rain = demoItems[item.id - 1].rain === true;
                        const fromBiirbou = added.some(({ day: addedDay, time }) => days[addedDay] === item.day && time === item.start_time);
                        return (
                          <li key={item.id} className="flex items-start gap-3 py-2.5">
                            <span className="w-28 shrink-0 pt-0.5 font-display text-label-md text-ink-soft tabular-nums">
                              {timeLabel(item.start_time, item.duration_minutes)}
                            </span>
                            <Icon name={CATEGORY_ICONS[item.category]} className="mt-0.5 size-4.5 shrink-0 text-ink-soft" />
                            <div className="flex flex-1 flex-col gap-1">
                              <span className="flex flex-wrap items-center gap-2 text-body-md text-ink">
                                {item.title}
                                {fromBiirbou && (
                                  <Badge tone="accent">
                                    <Icon name="sparkles" className="size-3.5" />
                                    {t("addedByBiirbou")}
                                  </Badge>
                                )}
                              </span>
                              {/* Même alerte que le planning (activité en extérieur sous la pluie), prévision d'exemple. */}
                              {rain && (
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink">
                                  <p className="flex items-start gap-1.5">
                                    <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-accent" />
                                    {tp("weatherRisk.rain")}
                                  </p>
                                  {!copilot.asked("rain") && (
                                    <button type="button" onClick={adaptDay} disabled={copilot.thinking} className="font-medium text-accent hover:underline disabled:opacity-50">
                                      {tp("weatherRisk.adapt")}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                  </ul>
                </Card>
              ))}
            </>
          )}
          <TripMap map={map} />
        </div>

        <aside className="flex flex-col gap-4">
          <div ref={copilotRef} data-tour="demo-copilot" className="scroll-mt-24">
            <DemoCopilot copilot={copilot} />
          </div>

          <Card className="flex flex-col gap-3 p-5">
            <h2 className="flex items-center gap-2 font-display text-headline-sm text-ink">
              <Icon name="wallet" className="size-5 text-accent" />
              {tp("budget.title")}
            </h2>
            <dl className="flex flex-col gap-2 text-body-sm">
              {(["lodging", "transit", "dining", "activities"] as const).map((key) => (
                <div key={key} className="flex justify-between gap-3">
                  <dt className="text-ink-soft">{tp(`budget.${key}`)}</dt>
                  <dd className="font-medium text-ink tabular-nums">{money(DEMO_TRIP.budget[key])}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t border-line pt-2">
                <dt className="font-display text-label-lg text-ink">{t("budget.total")}</dt>
                <dd className="font-display text-label-lg text-ink tabular-nums">{money(budgetTotal)}</dd>
              </div>
            </dl>
            <p className="text-label-sm text-ink-soft">{t("budget.note", { count: DEMO_TRIP.travelers })}</p>
          </Card>

          <Card className="flex flex-col gap-3 p-5">
            <h2 className="flex items-center gap-2 font-display text-headline-sm text-ink">
              <Icon name="check" className="size-5 text-accent" />
              {t("checklist")}
            </h2>
            <ul className="flex flex-col gap-2 text-body-sm text-ink">
              {DEMO_TASKS.map((key) => (
                <li key={key} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-0.5 size-4 shrink-0 rounded border border-line" />
                  {t(`tasks.${key}`)}
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}

// Biirbou de la démo : questions toutes prêtes, réponses pré-enregistrées (rien n'est envoyé, aucun quota).
// État remonté : « Adapter la journée » d'une activité du programme lui pose aussi sa question.
function useDemoCopilot(onAccept: (item: DemoItem) => void) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [mood, setMood] = useState<BiirbouMood>("idle");
  const [answers, setAnswers] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const thinking = exchanges.some(({ phase }) => phase === "thinking");

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function later(fn: () => void, ms: number) {
    timers.current.push(setTimeout(fn, ms));
  }

  function ask(key: string) {
    if (exchanges.some((exchange) => exchange.key === key)) return;
    setExchanges((current) => [...current, { key, phase: "thinking", decision: "pending" }]);
    setMood("thinking");
    later(() => {
      setExchanges((current) => current.map((exchange) => (exchange.key === key ? { ...exchange, phase: "answered" } : exchange)));
      setAnswers((count) => count + 1);
      setMood("idle");
    }, THINK_MS);
  }

  function decide(key: string, accepted: boolean) {
    setExchanges((current) => current.map((exchange) => (exchange.key === key ? { ...exchange, decision: accepted ? "accepted" : "refused" } : exchange)));
    const proposal = DEMO_QUESTIONS.find((question) => question.key === key)?.proposal;
    if (accepted && proposal) onAccept(proposal);
    setMood(accepted ? "happy" : "sad");
    later(() => setMood("idle"), accepted ? CHEER_MS : SAD_MS);
  }

  return { exchanges, mood, answers, thinking, ask, decide, asked: (key: string) => exchanges.some((exchange) => exchange.key === key) };
}

function DemoCopilot({ copilot }: { copilot: ReturnType<typeof useDemoCopilot> }) {
  const t = useTranslations("TripDemo.copilot");
  const reduce = useReducedMotion() ?? false;
  const { exchanges, mood, answers, thinking, ask, decide } = copilot;
  const bubble = {
    initial: reduce ? false : { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.25, ease: [0.23, 1, 0.32, 1] },
  } as const;
  const remaining = DEMO_QUESTIONS.filter(({ key }) => !exchanges.some((exchange) => exchange.key === key));

  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex items-center gap-2 border-b border-line pb-3">
        <Biirbou mood={mood} bounce={answers} followPointer className="size-10" />
        <div className="flex flex-col">
          <span className="font-display text-label-lg text-ink">{t("name")}</span>
          <span className="text-label-sm text-ink-soft">{t("recorded")}</span>
        </div>
      </div>
      <div aria-live="polite" className="flex flex-col gap-3">
        <p className="max-w-[90%] rounded-lg rounded-bl-none bg-surface-muted px-3.5 py-2.5 text-body-sm text-ink">{t("hello")}</p>
        <AnimatePresence initial={false}>
          {exchanges.map((exchange) => {
            const proposal = DEMO_QUESTIONS.find(({ key }) => key === exchange.key)?.proposal;
            return (
              <motion.div key={exchange.key} {...bubble} className="flex flex-col gap-3">
                <p className="ml-auto max-w-[85%] rounded-lg rounded-br-none bg-ink px-3.5 py-2.5 text-body-sm text-surface">
                  {t(`questions.${exchange.key}.question`)}
                </p>
                {exchange.phase === "thinking" ? (
                  <div className="max-w-[90%] rounded-lg rounded-bl-none bg-surface-muted px-3.5 py-2.5">
                    <ReasoningText phrases={t.raw("reasoning") as string[]} />
                  </div>
                ) : (
                  <>
                    <p className="max-w-[90%] rounded-lg rounded-bl-none bg-surface-muted px-3.5 py-2.5 text-body-sm text-ink">
                      {t(`questions.${exchange.key}.answer`)}
                    </p>
                    {proposal && (
                      <div className={`flex flex-col gap-3 rounded-lg border border-line p-3.5 ${exchange.decision === "refused" ? "opacity-60" : ""}`}>
                        <p className="flex items-center gap-2 font-display text-label-md text-ink">
                          <Icon name="sparkles" className="size-4 text-accent" />
                          {t(`questions.${exchange.key}.proposal`)}
                        </p>
                        {exchange.decision === "pending" ? (
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => decide(exchange.key, true)}>
                              <Icon name="check" className="size-4" />
                              {t("accept")}
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => decide(exchange.key, false)}>
                              {t("refuse")}
                            </Button>
                          </div>
                        ) : (
                          <span className={`flex items-center gap-1.5 text-label-sm ${exchange.decision === "accepted" ? "text-accent" : "text-ink-soft"}`}>
                            {exchange.decision === "accepted" && <Icon name="check" className="size-4" />}
                            {t(exchange.decision === "accepted" ? "accepted" : "refused")}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {remaining.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-label-sm text-ink-soft">{t("try")}</p>
          <div className="flex flex-col gap-2">
            {remaining.map(({ key }) => (
              <Button key={key} size="sm" variant="secondary" disabled={thinking} onClick={() => ask(key)} className="justify-start text-left">
                {t(`questions.${key}.question`)}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-body-sm text-ink-soft">{t("done")}</p>
      )}
    </Card>
  );
}
