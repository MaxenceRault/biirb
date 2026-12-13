"use client";

import { useRouter } from "@/i18n/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { ReasoningText } from "@/components/ui/ReasoningText";
import { InfoTip } from "@/components/ui/Tooltip";
import { Button } from "@/components/ui/Button";
import { TripInvitations } from "@/components/TripInvitations";
import { Card } from "@/components/ui/Card";
import { FormError } from "@/components/ui/FormError";
import { Icon } from "@/components/ui/Icon";
import { OnlineOnly } from "@/components/ui/OnlineOnly";
import { useOnline } from "@/client/hooks/useOnline";
import { CurrentTripCard } from "@/components/CurrentTripCard";
import { TripCard, type TripSummary } from "@/components/TripCard";
import { TripContextBar } from "@/components/TripContextBar";
import type { Archetype } from "@/lib/posts";
import { Textarea } from "@/components/ui/Textarea";
import { TRIP_INSTRUCTIONS_MAX, TRIP_MAX_DAYS, TRIP_MAX_DESTINATIONS, type TripPreferences } from "@/schemas/trip.schema";
import { TripPreferenceSliders } from "@/components/TripPreferenceSliders";
import { TripImport, type BookedItem, type ImportDraft, type ImportedLodging } from "@/components/TripImport";
import { TripFromPost, type PostTripChoice } from "@/components/TripFromPost";
import type { Place } from "@/client/hooks/usePlaceSearch";
import { Link } from "@/i18n/navigation";
import { TRIP_MAX_TRAVELERS } from "@/schemas/trip-share.schema";
import { apiFetch, canOpenTrips, keepPagesOffline } from "@/client/session";
import { plannerError, type PlannerError } from "@/components/TripPlanner";

type AiQuota = { used: number; limit: number | null };

const EMPTY_DRAFT: ImportDraft = { destinations: [], startDate: null, endDate: null, travelers: null, items: [], lodgings: [], dayPlaces: [] };

type ListState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; trips: TripSummary[]; aiQuota: AiQuota };

// Curseurs proposés d'après le dernier « Retour pour Biirbou » (null : aucun retour).
type SuggestedPreferences = { preferences: TripPreferences; fromTrip: string } | null;

// « Créer le mien » depuis le voyage de démonstration (#92) : formulaire prérempli avec le même voyage.
export type DemoPrefill = {
  destination: Place;
  startDate: string;
  endDate: string;
  travelers: number;
  archetype: string | null;
  preferences: TripPreferences;
};

export function PlannerHome({
  archetypes,
  fromPostId: initialFromPostId,
  demo: initialDemo,
  openCreate,
}: {
  archetypes: readonly Archetype[];
  fromPostId: number | null;
  demo: DemoPrefill | null;
  // « + Voyage », « Créer mon voyage » (/planner?new=1) : formulaire ouvert d'office.
  openCreate: boolean;
}) {
  const t = useTranslations("Planner");
  const createPanelId = useId();
  // Carte « Nouveau voyage » repliée en haut de la page ; null : pas encore touchée (ouverte seulement pour un premier voyage).
  const [createOpen, setCreateOpen] = useState<boolean | null>(initialFromPostId !== null || initialDemo !== null || openCreate ? true : null);
  // Déjà sur la page : « + Planifier » rouvre la carte, l'onglet « Mes voyages » (sans ?new=1) la rend à son état par défaut.
  const [lastOpenCreate, setLastOpenCreate] = useState(openCreate);
  if (openCreate !== lastOpenCreate) {
    setLastOpenCreate(openCreate);
    setCreateOpen(openCreate ? true : null);
  }
  const online = useOnline();
  const router = useRouter();
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<PlannerError | null>(null);
  // Création en deux temps dans le même encadré : le voyage (étapes, dates…), puis « Affinez vos envies » (curseurs).
  const [step, setStep] = useState<"details" | "preferences">("details");
  const [preferences, setPreferences] = useState<TripPreferences>(initialDemo?.preferences ?? {});
  const [demo, setDemo] = useState(initialDemo);
  // Titre du voyage dont le retour a prérempli les curseurs, tant que le voyageur ne les a pas touchés.
  const [suggestedFrom, setSuggestedFrom] = useState<string | null>(null);
  // Voyage importé d'un document : préremplit le formulaire (remonté par sa clé) ; réservations gardées à la création.
  const [imported, setImported] = useState<{ draft: ImportDraft; version: number } | null>(
    initialDemo && {
      draft: { ...EMPTY_DRAFT, destinations: [initialDemo.destination], startDate: initialDemo.startDate, endDate: initialDemo.endDate, travelers: initialDemo.travelers },
      version: 0,
    },
  );
  const [booked, setBooked] = useState<BookedItem[]>([]);
  const [lodgings, setLodgings] = useState<ImportedLodging[]>([]);
  // « Reprendre ce voyage » (/planner?from=<id du récit>) : récit à relire, puis récit et lieux choisis.
  const [fromPostId, setFromPostId] = useState<number | null>(initialFromPostId);
  const [fromPost, setFromPost] = useState<PostTripChoice | null>(null);

  // Confort uniquement : la vraie protection est la vérification du JWT par l'API.
  useEffect(() => {
    // Retour ici après la connexion ou l'inscription (récit à reprendre compris).
    const next = initialFromPostId !== null ? `/planner?from=${initialFromPostId}` : initialDemo ? "/planner?demo=1" : openCreate ? "/planner?new=1" : "/planner";
    const login = `/login?${new URLSearchParams({ next })}`;
    if (!canOpenTrips()) return router.replace(login);

    // Curseurs de départ : la démo reprise, sinon le dernier « Retour pour Biirbou », sinon le style du profil (#91).
    if (!initialDemo) {
      apiFetch<{ profile: { style: TripPreferences } | null }>("/api/v1/users/me/travel-profile").then((result) => {
        const style = "data" in result ? result.data.profile?.style : undefined;
        if (style) setPreferences((current) => (Object.keys(current).length > 0 ? current : style));
      });
    }
    apiFetch<{ trips: TripSummary[]; aiQuota: AiQuota; suggestedPreferences: SuggestedPreferences }>("/api/v1/trips").then((result) => {
      if ("data" in result) {
        const { suggestedPreferences, ...data } = result.data;
        keepPagesOffline(["/planner", ...data.trips.map((trip) => `/planner/${trip.id}`)]);
        if (!initialDemo && suggestedPreferences && Object.keys(suggestedPreferences.preferences).length > 0) {
          setPreferences(suggestedPreferences.preferences);
          setSuggestedFrom(suggestedPreferences.fromTrip);
        }
        return setList({ status: "ready", ...data });
      }
      if (result.error === "UNAUTHORIZED") return router.replace(login);
      setList({ status: "error" });
    });
  }, [router, initialFromPostId, initialDemo, openCreate]);

  // Next garde la page en mémoire (cacheComponents) : sans ce nettoyage, le bouton resterait « en cours » au retour.
  useEffect(
    () => () => {
      setPending(false);
      setError(null);
    },
    [],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Étape 1 validée par le navigateur (champs requis) : on passe aux curseurs, sans appeler Biirbou.
    if (step === "details") return setStep("preferences");
    const form = new FormData(event.currentTarget);
    const inTrip = ({ day }: { day: string }) => day >= String(form.get("startDate") ?? "") && day <= String(form.get("endDate") ?? "");
    const body = {
      ...Object.fromEntries(
        ["startDate", "endDate", "archetype", "instructions"]
          .map((key) => [key, String(form.get(key) ?? "").trim()])
          .filter(([, value]) => value !== ""),
      ),
      // Champs cachés du TripContextBar.
      destinations: form.getAll("destination").map((value) => JSON.parse(String(value)) as unknown),
      travelers: Number(form.get("travelers")),
      preferences,
      // Dates changées depuis l'import : seules les réservations encore dans le voyage partent.
      bookedItems: booked.filter(inTrip),
      importedLodgings: lodgings.filter(inTrip),
      importedDayPlaces: (imported?.draft.dayPlaces ?? []).filter(inTrip).map(({ day, placeId }) => ({ day, placeId })),
      fromPost: fromPost ? { postId: fromPost.post.id, items: fromPost.items } : undefined,
    };

    setPending(true);
    setError(null);
    const result = await apiFetch<{ id: string }>("/api/v1/trips", { method: "POST", body });
    if ("data" in result) return router.push(`/planner/${result.data.id}`);

    setPending(false);
    setError(plannerError(result.error));
  }

  const open = createOpen ?? (list.status === "ready" && list.trips.length === 0);

  // Ouverte par « + Voyage » : la carte vient en haut de l'écran (sous la carte du voyage en cours sinon).
  useEffect(() => {
    if (openCreate) document.getElementById("create")?.scrollIntoView({ block: "start" });
  }, [openCreate]);

  // Repliée, la carte garde le formulaire (masqué, pas retiré) : rien n'est perdu en la refermant.
  const creation = (
    <section id="create" aria-labelledby="planner-create-title" data-tour="planner-create" className="scroll-mt-24">
      <Card>
        <h2>
          <button
            type="button"
            onClick={() => setCreateOpen(!open)}
            aria-expanded={open}
            aria-controls={createPanelId}
            className="flex w-full items-center gap-3 rounded-lg p-4 text-left transition hover:bg-surface-muted/60 focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none md:p-5"
          >
            {/* Étincelle de Biirbou, pas un second « + » corail à côté de celui de la barre d'onglets. */}
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-accent">
              <Icon name="sparkles" className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span id="planner-create-title" className="font-display text-headline-sm text-ink">
                {t("create.title")}
              </span>
              <span className="text-body-sm text-ink-soft">{t("create.teaser")}</span>
            </span>
            <Icon name="chevronDown" className={`size-5 text-ink-soft transition ${open ? "rotate-180" : ""}`} />
          </button>
        </h2>
        <div id={createPanelId} className={open ? "flex flex-col gap-3 border-t border-line p-4 md:p-6" : "hidden"}>
          {!online && <p className="text-body-sm text-ink-soft">{t("create.offline")}</p>}
          <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-3">
            <OnlineOnly>
            {/* Étape 1 masquée (pas retirée) à l'étape 2 : ses champs partent avec le formulaire. */}
            <div className={step === "details" ? "flex flex-col gap-3" : "hidden"}>
              {fromPostId !== null && (
                <TripFromPost
                  postId={fromPostId}
                  onUse={(choice) => {
                    setFromPost(choice);
                    setFromPostId(null);
                    // Remonte le formulaire avec la destination et le type du récit.
                    setImported((current) => ({ draft: { ...EMPTY_DRAFT, destinations: choice.post.destination ? [choice.post.destination] : [] }, version: (current?.version ?? 0) + 1 }));
                  }}
                  onCancel={() => {
                    setFromPostId(null);
                    router.replace("/planner");
                  }}
                />
              )}
              <TripImport
                onUse={(draft) => {
                  setImported((current) => ({ draft, version: (current?.version ?? 0) + 1 }));
                  setBooked(draft.items);
                  setLodgings(draft.lodgings);
                }}
              />
              <TripContextBar
                key={imported?.version ?? 0}
                initial={imported ? { ...imported.draft, archetype: fromPost?.post.archetype ?? demo?.archetype } : undefined}
                idPrefix="trip"
                archetypes={archetypes}
                maxDays={TRIP_MAX_DAYS}
                maxDestinations={TRIP_MAX_DESTINATIONS}
                maxTravelers={TRIP_MAX_TRAVELERS}
                disablePast
              />
              {demo && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink-soft">
                  <Icon name="sparkles" className="size-4 text-accent" />
                  {t("demo.summary", { place: demo.destination.name })}
                  <button
                    type="button"
                    onClick={() => {
                      setDemo(null);
                      // Formulaire remonté à vide (nouvelle clé).
                      setImported((current) => ({ draft: EMPTY_DRAFT, version: (current?.version ?? 0) + 1 }));
                      setPreferences({});
                      router.replace("/planner");
                    }}
                    className="font-medium text-accent hover:underline"
                  >
                    {t("demo.drop")}
                  </button>
                </p>
              )}
              {fromPost && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink-soft">
                  <Icon name="sparkles" className="size-4 text-accent" />
                  {t("fromPost.summary", { title: fromPost.post.title, count: fromPost.items.length })}
                  <button
                    type="button"
                    onClick={() => {
                      setFromPost(null);
                      router.replace("/planner");
                    }}
                    className="font-medium text-accent hover:underline"
                  >
                    {t("fromPost.drop")}
                  </button>
                </p>
              )}
              {booked.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink-soft">
                  <Icon name="lock" className="size-4 text-accent" />
                  {t("import.keptCount", { count: booked.length })}
                  <button type="button" onClick={() => setBooked([])} className="font-medium text-accent hover:underline">
                    {t("import.dropKept")}
                  </button>
                </p>
              )}
              {lodgings.length > 0 && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink-soft">
                  <Icon name="hotel" className="size-4 text-accent" />
                  {t("import.lodgingCount", { count: lodgings.length })}
                  <button type="button" onClick={() => setLodgings([])} className="font-medium text-accent hover:underline">
                    {t("import.dropLodgings")}
                  </button>
                </p>
              )}
              <TripWishes />
            </div>
            {step === "preferences" && (
              <Card className="flex flex-col gap-5 p-6">
                <div className="flex flex-col gap-1">
                  <h3 className="font-display text-headline-sm text-ink">{t("preferences.title")}</h3>
                  <p className="text-body-sm text-ink-soft">{t("preferences.intro")}</p>
                  {suggestedFrom && (
                    <p className="flex items-center gap-1.5 text-body-sm text-ink">
                      <Icon name="sparkles" className="size-4 shrink-0 text-accent" />
                      {t("preferences.fromFeedback", { title: suggestedFrom })}
                    </p>
                  )}
                </div>
                <TripPreferenceSliders
                  value={preferences}
                  onChange={(value) => {
                    setSuggestedFrom(null);
                    setPreferences(value);
                  }}
                />
              </Card>
            )}
            <div className="flex flex-col items-end gap-2">
              <FormError>{error && t(`errors.${error}`)}</FormError>
              {list.status === "ready" && list.aiQuota.limit !== null && (
                <p className="text-body-sm text-ink-soft">
                  {t("create.quota", { count: Math.max(0, list.aiQuota.limit - list.aiQuota.used) })}
                </p>
              )}
              {pending && <ReasoningText phrases={t.raw("create.reasoning") as string[]} />}
              <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
                {step === "preferences" && (
                  <Button variant="secondary" onClick={() => setStep("details")} disabled={pending} className="w-full gap-2 sm:w-auto">
                    <Icon name="arrowBack" className="size-4.5" />
                    {t("create.back")}
                  </Button>
                )}
                <Button type="submit" disabled={pending} className="w-full gap-2 sm:w-auto">
                  {step === "details" ? (
                    <>
                      {t("create.next")}
                      <Icon name="arrowBack" className="size-4.5 rotate-180" />
                    </>
                  ) : (
                    <>
                      <Icon name="sparkles" className="size-4.5" />
                      {t("create.submit")}
                    </>
                  )}
                </Button>
              </div>
            </div>
            </OnlineOnly>
          </form>
        </div>
      </Card>
    </section>
  );
  const myTrips = (
    <>
      <OnlineOnly>
        <TripInvitations />
      </OnlineOnly>

      <section aria-labelledby="planner-list-title" className="flex flex-col gap-3">
        <h2 id="planner-list-title" className="font-display text-headline-sm text-ink">
          {t("list.title")}
        </h2>
        <TripList state={list} />
      </section>
    </>
  );

  return (
    <div className="flex flex-col gap-10">
      <CurrentTripCard />

      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg-mobile text-ink md:text-display-lg">{t("heading")}</h1>
        <p className="max-w-2xl text-body-md text-ink-soft">{t("subheading")}</p>
        <Link href="/planner/demo" className="flex w-fit items-center gap-1.5 text-label-md font-medium text-accent hover:underline">
          <Icon name="visibility" className="size-4" />
          {t("demo.link")}
        </Link>
      </header>

      {/* Création repliée en haut : un geste pour l'ouvrir, la liste reste visible juste en dessous. */}
      {creation}
      {myTrips}
    </div>
  );
}

// Envies libres pour Biirbou (itinéraire, jours déjà prévus…) : cadrées et filtrées par le serveur.
function TripWishes() {
  const t = useTranslations("Planner");
  const [length, setLength] = useState(0);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-1">
          <label htmlFor="trip-instructions" className="font-display text-label-md text-ink">
            {t("create.wishesLabel")}
          </label>
          <InfoTip label={t("create.wishesHintLabel")} align="start">
            {t("create.wishesHint")}
          </InfoTip>
        </span>
        <span className="text-label-sm text-ink-soft">
          {t("create.wishesCount", { count: length, max: TRIP_INSTRUCTIONS_MAX })}
        </span>
      </div>
      <Textarea
        id="trip-instructions"
        name="instructions"
        maxLength={TRIP_INSTRUCTIONS_MAX}
        placeholder={t("create.wishesPlaceholder")}
        onChange={(event) => setLength(event.currentTarget.value.length)}
        aria-describedby="trip-instructions-hint"
        className="min-h-24"
      />
      <p id="trip-instructions-hint" className="sr-only">
        {t("create.wishesHint")}
      </p>
    </div>
  );
}

function TripList({ state }: { state: ListState }) {
  const t = useTranslations("Planner");

  if (state.status === "loading") {
    return (
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1].map((index) => (
          <Card key={index} className="h-28 animate-pulse bg-surface-muted" />
        ))}
      </div>
    );
  }
  if (state.status === "error") return <FormError>{t("list.loadError")}</FormError>;
  if (state.trips.length === 0) return <p className="text-body-md text-ink-soft">{t("list.empty")}</p>;

  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {state.trips.map((trip) => (
        <li key={trip.id}>
          <TripCard trip={trip} />
        </li>
      ))}
    </ul>
  );
}
