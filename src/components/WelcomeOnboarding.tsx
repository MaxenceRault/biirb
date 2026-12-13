"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { apiFetch, loginPath } from "@/client/session";
import type { Place } from "@/client/hooks/usePlaceSearch";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Biirbou } from "@/components/ui/Biirbou";
import { Card } from "@/components/ui/Card";
import { FilterBar, FilterChip } from "@/components/ui/FilterChip";
import { FormError } from "@/components/ui/FormError";
import { Icon, type IconName } from "@/components/ui/Icon";
import { DestinationsField } from "@/components/TripContextBar";
import { TripPreferenceSliders } from "@/components/TripPreferenceSliders";
import type { TravelProfile } from "@/components/TravelProfileForm";
import type { Archetype } from "@/lib/posts";
import { TRAVEL_PROFILE_MAX_PLACES } from "@/schemas/travel-profile.schema";
import type { TripPreferences } from "@/schemas/trip.schema";

// Envies de voyage (#91) : trois questions facultatives, puis la suite (la présentation de Biirb est la visite guidée).
const STEPS = ["interests", "places", "style", "done"] as const;
type Step = (typeof STEPS)[number];
const QUESTIONS: Step[] = ["interests", "places", "style"];

type Answers = { interests: string[]; places: Place[]; style: TripPreferences };

// Envies de voyage en étapes (une question par écran, barre de progression, Biirbou qui commente), « Passer » à tout
// moment ; envies déjà saisies reprises. Enregistré à la dernière question, puis la suite.
export function WelcomeOnboarding({ nextPath }: { nextPath: string }) {
  const t = useTranslations("Welcome");
  const router = useRouter();
  const reduce = useReducedMotion() ?? false;
  const [archetypes, setArchetypes] = useState<Archetype[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [answers, setAnswers] = useState<Answers>({ interests: [], places: [], style: {} });
  const [saved, setSaved] = useState<TravelProfile | null>(null);
  const [step, setStep] = useState<Step>("interests");
  const [direction, setDirection] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    let active = true;
    apiFetch<{ profile: TravelProfile | null; archetypes: Archetype[] }>("/api/v1/users/me/travel-profile").then((result) => {
      if (!active) return;
      if ("error" in result) {
        if (result.error === "UNAUTHORIZED") return router.replace(loginPath());
        return setLoadError(true);
      }
      const { profile, archetypes: list } = result.data;
      setArchetypes(list);
      if (profile) setAnswers({ interests: profile.interests.map(({ slug }) => slug), places: profile.places, style: profile.style });
    });
    return () => {
      active = false;
    };
  }, [router]);

  // Nouvelle étape : le focus va à son titre (lecteur d'écran), sauf au premier affichage.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  function go(target: Step) {
    moved.current = true;
    setDirection(STEPS.indexOf(target) > STEPS.indexOf(step) ? 1 : -1);
    setError(false);
    setStep(target);
  }

  // « Passer » : parcours marqué fait sans toucher aux envies (déjà saisies ou non), retour à la page prévue.
  async function skip() {
    setPending(true);
    setError(false);
    const result = await apiFetch("/api/v1/users/me/onboarding", { method: "POST" });
    setPending(false);
    if ("error" in result) return setError(true);
    router.push(nextPath);
  }

  async function finish() {
    setPending(true);
    setError(false);
    const result = await apiFetch<{ profile: TravelProfile }>("/api/v1/users/me/travel-profile", {
      method: "PUT",
      body: { interests: answers.interests, placeIds: answers.places.map(({ id }) => id), style: answers.style },
    });
    setPending(false);
    if ("error" in result) return setError(true);
    setSaved(result.data.profile);
    go("done");
  }

  if (loadError) return <FormError>{t("loadError")}</FormError>;
  if (!archetypes) return <Card className="h-96 animate-pulse bg-surface-muted" />;

  const question = QUESTIONS.indexOf(step);
  const index = STEPS.indexOf(step);
  const offset = reduce ? 0 : 48;

  return (
    <Card className="relative flex flex-col gap-6 overflow-hidden p-5 shadow-xl sm:p-8">
      <div className="flex min-h-9 items-center gap-4">
        {question >= 0 ? (
          <Progress current={question} total={QUESTIONS.length} label={t("progress", { step: question + 1, total: QUESTIONS.length })} />
        ) : (
          <span className="flex-1" />
        )}
        {step !== "done" && (
          <button
            type="button"
            onClick={() => void skip()}
            disabled={pending}
            className="shrink-0 rounded-lg px-2 py-1 font-display text-label-md text-ink-soft transition hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none disabled:opacity-50"
          >
            {t("skip")}
          </button>
        )}
      </div>

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.div
          key={step}
          custom={direction}
          initial={{ opacity: 0, x: direction * offset }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -direction * offset }}
          transition={{ duration: reduce ? 0 : 0.25, ease: "easeOut" }}
          className="flex flex-col gap-6"
        >
          <Guide step={step} bounce={index} />

          {step === "interests" && (
            <>
              <StepTitle ref={heading} title={t("interests.title")} text={t("interests.hint")} />
              <FilterBar label={t("interests.title")}>
                {archetypes.map(({ slug, label }) => {
                  const active = answers.interests.includes(slug);
                  return (
                    <FilterChip
                      key={slug}
                      active={active}
                      onClick={() =>
                        setAnswers({
                          ...answers,
                          interests: active ? answers.interests.filter((other) => other !== slug) : [...answers.interests, slug],
                        })
                      }
                    >
                      {active && <Icon name="check" className="size-4" />}
                      {label}
                    </FilterChip>
                  );
                })}
              </FilterBar>
              <p role="status" className="text-label-md text-ink-soft">
                {t("interests.count", { count: answers.interests.length })}
              </p>
            </>
          )}

          {step === "places" && (
            <>
              <StepTitle
                ref={heading}
                title={t("places.title")}
                text={t("places.hint", { max: TRAVEL_PROFILE_MAX_PLACES })}
                htmlFor="welcome-places"
              />
              <div className="rounded-lg bg-surface-muted px-3 py-2">
                <DestinationsField
                  id="welcome-places"
                  max={TRAVEL_PROFILE_MAX_PLACES}
                  initial={answers.places}
                  optional
                  onChange={(places) => setAnswers((current) => ({ ...current, places }))}
                />
              </div>
            </>
          )}

          {step === "style" && (
            <>
              <StepTitle ref={heading} title={t("style.title")} text={t("style.hint")} />
              <TripPreferenceSliders value={answers.style} onChange={(style) => setAnswers({ ...answers, style })} />
            </>
          )}

          {step === "done" && saved && <Done ref={heading} profile={saved} nextPath={nextPath} />}
        </motion.div>
      </AnimatePresence>

      {step !== "done" && (
        <div className="flex flex-col gap-3">
          <FormError>{error ? t("saveError") : null}</FormError>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            {index > 0 ? (
              <Button variant="secondary" disabled={pending} onClick={() => go(STEPS[index - 1])} className="gap-2">
                <Icon name="arrowBack" className="size-4.5" />
                {t("back")}
              </Button>
            ) : (
              <span />
            )}
            {step === "style" ? (
              <Button disabled={pending} onClick={() => void finish()} className="gap-2">
                <Icon name="check" className="size-4.5" />
                {t("finish")}
              </Button>
            ) : (
              <Button disabled={pending} onClick={() => go(STEPS[index + 1])} className="gap-2">
                {t("next")}
                <Icon name="arrowBack" className="size-4.5 rotate-180" />
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

// Barre segmentée : une case par question, remplie jusqu'à la question en cours.
function Progress({ current, total, label }: { current: number; total: number; label: string }) {
  return (
    <div className="flex flex-1 flex-col gap-1.5">
      <span className="font-display text-label-sm text-ink-soft uppercase">{label}</span>
      <div role="progressbar" aria-label={label} aria-valuemin={1} aria-valuemax={total} aria-valuenow={current + 1} className="flex gap-1.5">
        {Array.from({ length: total }, (_, position) => (
          <span key={position} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
            <span
              className={`block h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none ${position <= current ? "w-full" : "w-0"}`}
            />
          </span>
        ))}
      </div>
    </div>
  );
}

// Biirbou commente l'étape dans une bulle ; il saute à chaque nouvelle étape, content à la fin.
function Guide({ step, bounce }: { step: Step; bounce: number }) {
  const t = useTranslations("Welcome");
  return (
    <div className="flex items-end gap-3">
      <Biirbou mood={step === "done" ? "happy" : "idle"} bounce={bounce} followPointer className="size-16 shrink-0 sm:size-20" />
      <p className="relative mb-3 rounded-lg rounded-bl-none bg-surface-muted px-4 py-3 text-body-sm text-ink">{t(`${step}.bubble`)}</p>
    </div>
  );
}

function StepTitle({
  ref,
  title,
  text,
  htmlFor,
  large = false,
}: {
  ref: Ref<HTMLHeadingElement>;
  title: string;
  text: string;
  htmlFor?: string;
  large?: boolean;
}) {
  const className = `font-display text-ink outline-none ${large ? "text-headline-xl-mobile md:text-headline-xl" : "text-headline-md"}`;
  return (
    <div className="flex flex-col gap-1.5">
      <h1 ref={ref} tabIndex={-1} className={className}>
        {htmlFor ? <label htmlFor={htmlFor}>{title}</label> : title}
      </h1>
      <p className="text-body-md text-ink-soft">{text}</p>
    </div>
  );
}

// Fin du parcours : récapitulatif des envies, puis ce que Biirb propose tout de suite.
function Done({ ref, profile, nextPath }: { ref: Ref<HTMLHeadingElement>; profile: TravelProfile; nextPath: string }) {
  const t = useTranslations("Welcome.done");
  const chosen = [...profile.interests.map(({ label }) => label), ...profile.places.map(({ name }) => name)];
  const actions: { key: string; href: string; icon: IconName; title: string; text: string }[] = [
    { key: "planner", href: "/planner?new=1", icon: "sparkles", title: t("planner.title"), text: t("planner.text") },
    { key: "demo", href: "/planner/demo", icon: "visibility", title: t("demo.title"), text: t("demo.text") },
    ...profile.places.slice(0, 2).map((place) => ({
      key: `place-${place.id}`,
      href: `/tags?place=${place.id}`,
      icon: "pin" as const,
      title: t("place.title", { place: place.name }),
      text: t("place.text"),
    })),
  ];

  return (
    <>
      <StepTitle ref={ref} title={t("title")} text={chosen.length > 0 ? t("summary") : t("nothing")} large />
      {chosen.length > 0 && (
        <ul aria-label={t("summaryLabel")} className="flex flex-wrap gap-2">
          {chosen.map((label) => (
            <li key={label} className="flex items-center gap-1 rounded-full border border-line bg-surface-muted px-3 py-1 text-label-md text-ink">
              <Icon name="check" className="size-3.5 text-accent" />
              {label}
            </li>
          ))}
        </ul>
      )}
      <ul className="grid gap-3 sm:grid-cols-2">
        {actions.map(({ key, href, icon, title, text }) => (
          <li key={key}>
            <ActionCard href={href} icon={icon} title={title} text={text} />
          </li>
        ))}
      </ul>
      <Link href={nextPath} className={buttonClassName("md", "gap-2 self-end", "secondary")}>
        {t("continue")}
        <Icon name="arrowBack" className="size-4.5 rotate-180" />
      </Link>
    </>
  );
}

function ActionCard({ href, icon, title, text }: { href: string; icon: IconName; title: string; text: ReactNode }) {
  return (
    <Link
      href={href}
      className="group flex h-full items-start gap-3 rounded-lg border border-line bg-surface p-4 transition hover:border-accent/40 hover:shadow-md focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-accent">
        <Icon name={icon} className="size-5" />
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="font-display text-label-lg text-ink group-hover:text-accent">{title}</span>
        <span className="text-body-sm text-ink-soft">{text}</span>
      </span>
    </Link>
  );
}
