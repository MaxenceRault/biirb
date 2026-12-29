"use client";

import { MENU_ITEM_CLASS_NAME, POPOVER_CLASS_NAME } from "@/components/ui/Popover";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Link, useRouter } from "@/i18n/navigation";
import { Fragment, useEffect, useId, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { useFormatter, useNow, useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import { InfoTip } from "@/components/ui/Tooltip";
import { ReasoningText } from "@/components/ui/ReasoningText";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { Icon, type IconName } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { OnlineOnly } from "@/components/ui/OnlineOnly";
import { ItemNote, TripNotepad } from "@/components/TripNotes";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { countryName, flagEmoji } from "@/lib/country";
import type { Archetype } from "@/lib/posts";
import { apiDownload, apiFetch, canOpenTrips, keepPagesOffline, loginPath } from "@/client/session";
import { CopilotCard, CopilotLauncher, TripCopilot, TripWishesEditor, type CopilotAsk, type CopilotRequest } from "@/components/TripCopilot";
import { TripConflictDialog, type TripConflict } from "@/components/TripConflictDialog";
import { TripExpenses } from "@/components/TripExpenses";
import { TripNotificationSettings } from "@/components/TripNotificationSettings";
import { useOnline } from "@/client/hooks/useOnline";
import { ItemWarnings } from "@/components/ItemWarnings";
import { itemWarnings, type ItemWarning } from "@/lib/tripChecks";
import { useLiveRefresh } from "@/client/hooks/useLiveRefresh";
import { TripMap, type TripMapData } from "@/components/TripMap";
import { RouteWarnings, TransportLinksCard } from "@/components/TripTransport";
import { TripSharePanel, type TripRole } from "@/components/TripSharePanel";
import { buildTripCsv, downloadFile } from "@/client/tripExport";
import { TripPassCard, TripPassDialog, type TripPass, type TripPassFeature } from "@/components/TripPassCard";
import { exportFileName } from "@/lib/fileName";
import { SimpleDay, SimplePlanNotice } from "@/components/TripSimplePlan";
import { TripTableView } from "@/components/TripTableView";
import { TravelCredit, TravelLegRow } from "@/components/TripTravel";
import { useDayTravel } from "@/client/hooks/useDayTravel";
import { useTripWeather } from "@/client/hooks/useTripWeather";
import { DayWeatherLine } from "@/components/TripWeather";
import { LodgingBlock, type TripLodging } from "@/components/TripLodging";
import { TripGroupVotes } from "@/components/TripGroupVotes";
import { TripGroupCard, type TripGroupData } from "@/components/TripGroupPreferences";
import { currentPhase, TripPhaseTimeline, type TripPhase } from "@/components/TripPhases";
import { PREP_TARGETS, TripPrepCard } from "@/components/TripPrepCard";
import {
  TRIP_PDF_TEMPLATES,
  TRIP_UNDO_HOURS,
  type TripItemColor,
  type TripPdfTemplate,
  type TripPlanChangeKind,
  type TripWeatherRisk,
} from "@/schemas/trip.schema";
import { useDismiss } from "@/client/hooks/useDismiss";
import { endTime, localDay, parseDay, tripDays, tripMoment } from "@/lib/tripDates";
import { TripJournal, type TripJournalData } from "@/components/TripJournal";
import { TripWrapped } from "@/components/TripWrapped";
import { TripFeedback } from "@/components/TripFeedback";
import { TripStory, type TripStoryData } from "@/components/TripStory";
import { TripSouvenir } from "@/components/TripSouvenir";
import type { TripFeedback as TripFeedbackData } from "@/schemas/trip.schema";

const ITEM_CATEGORIES = ["transport", "lodging", "activity", "food"] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export type Trip = {
  // Identifiant public (UUID).
  id: string;
  title: string;
  destination_country_code: string;
  destination_name: string | null;
  start_date: string;
  end_date: string;
  archetype: Archetype;
  budget_lodging: number;
  budget_transit: number;
  budget_dining: number;
  budget_activities: number;
  budget_target: number | null;
  source_post_count: number;
  generated_at: string | null;
  // null pour un voyage généré avant l'ajout des notes de saison.
  season_note: string | null;
  // Étapes choisies (ordre de saisie ; la première est destination_*). Biirbou décide du parcours.
  // Étapes choisies ; name : nom français du lieu (ville, région, île ou pays).
  destinations: { country_code: string; place_id: number | null; name: string }[];
  // Envies données à Biirbou à la création.
  instructions: string | null;
  traveler_count: number;
  // Ce que Biirbou a retenu de la discussion (contraintes durables) : null si rien.
  memory: string | null;
  // Bloc-notes des voyageurs (jamais lu par Biirbou) : null si vide.
  notes: string | null;
  // Version du titre et du budget, renvoyée dans If-Match (conflit entre membres → 412).
  version: number;
  // Récit repris (« Reprendre ce voyage ») ; null : aucun, ou récit retiré depuis.
  source_post: { id: number; slug: string; title: string } | null;
};

export type TripItem = {
  id: number;
  day: string;
  start_time: string;
  // Durée estimée en minutes (null : inconnue).
  duration_minutes: number | null;
  title: string;
  description: string | null;
  category: ItemCategory;
  // null : couleur de la catégorie (vue Tableau, PDF).
  color: TripItemColor | null;
  // Proposée par Biirbou (génération, proposition acceptée) ou saisie à la main.
  origin: "ai" | "manual";
  // Nom du lieu donné par Biirbou (temps de trajet) ; null : pas de lieu précis.
  place_name: string | null;
  // En extérieur (alerte météo) ; null : inconnu.
  outdoor: boolean | null;
  // Note des voyageurs (lien, rendez-vous…), cachée par défaut ; null : aucune.
  note: string | null;
  source_post: { id: number; title: string; slug: string } | null;
  // « Garder cette activité » : Biirbou ne la modifie ni ne la supprime jamais.
  pinned: boolean;
  // Renvoyée dans If-Match : modifiée entre-temps par un autre membre → 412, écran de choix.
  version: number;
};

export type TripTask = { id: number; label: string; detail: string | null; done: boolean };

// Bouton d'une fonction du pass sur un voyage sans pass : grisé, mais cliquable (ouvre la fenêtre du pass).
// Même seuil que le préfixe sm: de Tailwind (40rem).
const SM_UP = "(min-width: 40rem)";
// Biirbou content après une re-génération réussie.
const CHEER_MS = 1_500;
// Jours avant le départ à partir desquels l'offre du pass passe en bouton plein.
const PASS_SOON_DAYS = 7;

export type TripDetail = {
  trip: Trip;
  items: TripItem[];
  // Logements, une ligne par nuit (bloc « Logement » de chaque journée).
  lodgings: TripLodging[];
  tasks: TripTask[];
  role: TripRole;
  pass: TripPass;
  // Messages possibles dans la discussion IA (plus avec le pass).
  // Pass voyage : lien Google Maps de chaque jour (AAAA-MM-JJ).
  mapsUrls: Record<string, string> | null;
  // Requêtes IA du jour de l'utilisateur (limit null : illimité).
  aiQuota: { used: number; limit: number | null };
  // Carte : villes citées dans le planning, avec leurs jours.
  map: TripMapData;
  // Dernier changement de Biirbou encore annulable (null : rien, délai passé, planning modifié depuis, ou lecteur).
  undo: { kind: TripPlanChangeKind; created_at: string; count: number } | null;
  // Activités touchées par le dernier imprévu repéré par Biirbou (moins de 24 h), avec la raison.
  impacts: { item_id: number; reason: string }[];
  // Voyage en cours, jour local à la destination (null : avant, après, ou lecteur).
  live: { day: string; dayNumber: number } | null;
  // Total dépensé (unités mineures de la devise du voyage), pour le copilote.
  spending: { currency: string; total_minor: number; budget_minor: number | null };
  // Jour du voyage sur place ; frozen : voyage terminé depuis la veille, programme figé pour tous.
  lock: { today: string; frozen: boolean; afterUntil: string; afterOpen: boolean };
  // Carnet de voyage du lecteur (ses écarts au programme), null s'il n'a encore rien noté.
  journal: TripJournalData | null;
  feedback: TripFeedbackData | null;
  story: TripStoryData | null;
  // Voyage de groupe : mes préférences et synthèse anonyme ; null : un seul membre.
  group: TripGroupData | null;
};


const PLANNER_ERRORS = [
  "INVALID_INPUT",
  "TRIP_TOO_LONG",
  "INSTRUCTIONS_REJECTED",
  "TOO_MANY_REQUESTS",
  "AI_UNAVAILABLE",
  "SUGGESTION_OUTDATED",
  "NOTHING_TO_UNDO",
  "PLAN_CHANGED",
  "ITEM_LOCKED",
  "TRIP_FROZEN",
  "PAST_LOCKED",
  "TRIP_NOT_OVER",
  "JOURNAL_LOCKED",
  "AFTER_TRIP_CLOSED",
  "DAILY_LIMIT_REACHED",
  "AI_DISABLED",
  "FORBIDDEN",
  "PASS_REQUIRED",
  "PASS_ALREADY_ACTIVE",
  "PASS_UNAVAILABLE",
  "VOTE_PENDING",
  "VOTE_REFUSED",
  "VOTED_CHANGE",
  "NOT_FOUND",
  "UNAUTHORIZED",
  "INTERNAL_ERROR",
] as const;
export type PlannerError = (typeof PLANNER_ERRORS)[number];

export function plannerError(code: string): PlannerError {
  return (PLANNER_ERRORS as readonly string[]).includes(code) ? (code as PlannerError) : "INTERNAL_ERROR";
}

export const CATEGORY_ICONS: Record<ItemCategory, IconName> = {
  transport: "train",
  lodging: "hotel",
  activity: "explore",
  food: "restaurant",
};

const BUDGET_FIELDS = [
  { key: "budget_lodging", body: "budgetLodging", label: "lodging" },
  { key: "budget_transit", body: "budgetTransit", label: "transit" },
  { key: "budget_dining", body: "budgetDining", label: "dining" },
  { key: "budget_activities", body: "budgetActivities", label: "activities" },
] as const;

export { localDay, parseDay, tripDays, tripMoment } from "@/lib/tripDates";

export function budgetTotal(trip: Trip) {
  return trip.budget_lodging + trip.budget_transit + trip.budget_dining + trip.budget_activities;
}

// version : celle lue au début de la modification (If-Match) ; absente, la dernière écriture gagne.
type Mutate = (path: string, method: string, body?: unknown, version?: number) => Promise<boolean>;

type LoadState = { status: "loading" } | { status: "error"; error: PlannerError } | { status: "ready"; data: TripDetail };

type TripView = "plan" | "table" | "today" | "expenses" | "recap" | "wrapped";

// Onglets de chaque vue : avant, on prépare ; pendant, la journée et les dépenses ; après, le bilan.
const PHASE_VIEWS: Record<TripPhase, TripView[]> = {
  // Dépenses dès la préparation : acomptes, billets, « À payer ».
  before: ["plan", "table", "expenses"],
  during: ["today", "expenses"],
  after: ["recap", "wrapped", "expenses"],
};

const VIEW_ICONS: Record<TripView, IconName> = { plan: "calendar", table: "table", today: "today", expenses: "wallet", recap: "sparkles", wrapped: "dashboard" };

export function TripPlanner({ tripId }: { tripId: string }) {
  const t = useTranslations("Planner");
  const confirm = useConfirm();
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [error, setError] = useState<PlannerError | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [undoing, setUndoing] = useState(false);
  // Incrémenté après une annulation et à chaque synchronisation : la discussion relit ses messages et propositions.
  const [chatVersion, setChatVersion] = useState(0);
  // Biirbou du bouton flottant : réfléchit pendant une re-génération (voyage ou jour), content quand elle aboutit.
  const [dayBusy, setDayBusy] = useState(false);
  const [cheer, setCheer] = useState(false);
  // Compteur d'écritures : une relecture lancée avant ou pendant une modification ne doit pas écraser son résultat.
  const writes = useRef(0);
  const [sharing, setSharing] = useState(false);
  // Pass tout juste activé : invitation à faire venir les compagnons (ils en profitent sans payer).
  const [passWelcome, setPassWelcome] = useState(false);
  // Voyage de groupe : le dernier changement fait à la main est parti au vote (rien n'est encore appliqué).
  const [proposed, setProposed] = useState(false);
  // Vue Avant / Pendant / Après (null : celle du moment) et onglet ouvert dans cette vue (null : le premier).
  // Jour de l'appareil, fixé à l'ouverture : la phase du moment et le jour mis en avant.
  const [today] = useState(() => localDay(new Date()));
  const [chosenPhase, setChosenPhase] = useState<TripPhase | null>(null);
  const [chosenView, setChosenView] = useState<TripView | null>(null);
  // Gardé ici : changer d'onglet ne remet pas le planning en détaillé.
  const [simplePlan, setSimplePlan] = useState(false);
  const [passFeature, setPassFeature] = useState<TripPassFeature | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotRequest, setCopilotRequest] = useState<CopilotRequest | null>(null);
  // Erreur d'une action lancée plus bas (budget, checklist…) : le bandeau, en haut, revient à l'écran.
  const errorBanner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error && !copilotOpen) errorBanner.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [error, copilotOpen]);
  const [conflict, setConflict] = useState<TripConflict | null>(null);
  const conflictAnswer = useRef<((keepMine: boolean) => void) | null>(null);
  const online = useOnline();
  const basePath = `/api/v1/trips/${tripId}`;

  useEffect(() => {
    if (!canOpenTrips()) return router.replace(loginPath());

    apiFetch<TripDetail>(`/api/v1/trips/${tripId}`).then((result) => {
      if ("data" in result) {
        setState({ status: "ready", data: result.data });
        // Voyage ouvert depuis l'accueil ou un lien d'invitation, sans passer par la liste.
        keepPagesOffline(["/planner", `/planner/${tripId}`]);
        // Lien de l'accueil (?copilot=open ou adapt) : Biirbou s'ouvre directement, puis l'URL redevient celle du voyage.
        const ask = new URLSearchParams(window.location.search).get("copilot");
        if (ask === "open" || ask === "adapt") {
          const days = tripDays(result.data.trip.start_date, result.data.trip.end_date);
          const today = localDay(new Date());
          setCopilotRequest(
            ask === "adapt" ? { kind: "adapt", day: days.includes(today) ? today : days[0], nonce: Date.now() } : { kind: "chat", nonce: Date.now() },
          );
          setCopilotOpen(true);
          router.replace(`/planner/${tripId}`, { scroll: false });
        }
        return;
      }
      if (result.error === "UNAUTHORIZED") return router.replace(loginPath());
      setState({ status: "error", error: plannerError(result.error) });
    });
  }, [router, tripId]);

  async function reloadTrip() {
    const result = await apiFetch<TripDetail>(basePath);
    if (!("data" in result)) return null;
    setState({ status: "ready", data: result.data });
    return result.data;
  }

  // Biirbou depuis n'importe quel onglet, une activité, le budget ou « Adapter mon voyage ».
  function openCopilot(request: CopilotAsk = { kind: "chat" }) {
    setCopilotRequest({ ...request, nonce: Date.now() });
    setCopilotOpen(true);
  }

  // Après le paiement : true si le pass est maintenant actif.
  async function reloadPass() {
    const active = (await reloadTrip())?.pass.active ?? false;
    if (active) setPassWelcome(true);
    return active;
  }

  // Voyage partagé : les changements des autres membres apparaissent sans recharger la page. Échec silencieux.
  async function syncTrip() {
    if (state.status !== "ready") return;
    const before = writes.current;
    const result = await apiFetch<TripDetail>(basePath);
    if (!("data" in result) || writes.current !== before) return;
    setState({ status: "ready", data: result.data });
    setChatVersion((version) => version + 1);
  }

  useLiveRefresh(() => void syncTrip(), online);

  const mutate: Mutate = async (path, method, body, version) => {
    setError(null);
    setProposed(false);
    writes.current += 1;
    const result = await apiFetch<TripDetail & { proposed?: boolean }>(`${basePath}${path}`, { method, body, ifMatch: version });
    writes.current += 1;
    if ("data" in result) {
      setState({ status: "ready", data: result.data });
      if (result.data.proposed) setProposed(true);
      return true;
    }
    if (result.error === "CONFLICT") return resolveConflict(path, method, body);
    if (result.error === "UNAUTHORIZED") router.replace(loginPath());
    // Verrouillée entre-temps par un autre membre : on relit le planning pour afficher le cadenas.
    if (result.error === "ITEM_LOCKED") await reloadTrip();
    // Limite atteinte sur un voyage sans pass : on propose le pass plutôt qu'un simple message d'erreur.
    const upsell = upsellFor(result.error);
    if (upsell) setPassFeature(upsell);
    else setError(plannerError(result.error));
    return false;
  };

  // 412 : un autre membre a modifié la même chose entre-temps. On relit sa version, l'utilisateur choisit ;
  // « ma version » renvoie la modification sur la version relue (nouveau conflit possible si elle change encore).
  // true : formulaire fermé (version enregistrée gardée, ou la sienne appliquée).
  async function resolveConflict(path: string, method: string, body: unknown): Promise<boolean> {
    const current = await reloadTrip();
    if (!current) {
      setError("INTERNAL_ERROR");
      return false;
    }
    const itemId = /^\/items\/(\d+)$/.exec(path)?.[1];
    const item = itemId ? current.items.find((candidate) => candidate.id === Number(itemId)) : undefined;
    // Supprimée entre-temps : plus rien à choisir, le planning relu l'affiche déjà.
    if (itemId && !item) return true;

    const mine = (body ?? {}) as Record<string, unknown>;
    const keepMine = await new Promise<boolean>((resolve) => {
      conflictAnswer.current = resolve;
      setConflict(
        item ? (method === "DELETE" ? { kind: "delete", theirs: item } : { kind: "item", theirs: item, mine }) : { kind: "trip", theirs: current.trip, mine },
      );
    });
    if (!keepMine) return true;
    return mutate(path, method, body, item ? item.version : current.trip.version);
  }

  function answerConflict(keepMine: boolean) {
    conflictAnswer.current?.(keepMine);
    conflictAnswer.current = null;
    setConflict(null);
  }

  function upsellFor(code: string): TripPassFeature | null {
    if (state.status !== "ready" || state.data.pass.active) return null;
    if (code === "DAILY_LIMIT_REACHED") return "ai";
    return null;
  }

  async function regenerate() {
    const confirmed = await confirm({
      title: t("trip.regenerateConfirm.title"),
      message: t("trip.regenerateConfirm.message", { hours: TRIP_UNDO_HOURS }),
      confirmLabel: t("trip.regenerateConfirm.action"),
      icon: "sparkles",
    });
    if (!confirmed) return;
    setRegenerating(true);
    const ok = await mutate("/regenerate", "POST");
    setRegenerating(false);
    if (ok) celebrate();
  }

  function celebrate() {
    setCheer(true);
    setTimeout(() => setCheer(false), CHEER_MS);
  }

  // Voix sur une proposition au vote du groupe (lecteur compris) ; null : voix retirée. Le vote peut décider tout de
  // suite : planning et discussion relus.
  async function voteOn(voteId: number, value: boolean | null) {
    setError(null);
    const path = `${basePath}/suggestions/${voteId}/vote`;
    const result = value === null ? await apiFetch(path, { method: "DELETE" }) : await apiFetch(path, { method: "PUT", body: { vote: value } });
    if (!("data" in result)) setError(plannerError(result.error));
    await reloadTrip();
    setChatVersion((version) => version + 1);
  }

  // Une réimagination remplace tout le planning : on confirme avant de revenir en arrière.
  async function undo(kind: TripPlanChangeKind) {
    if (kind === "regenerate") {
      const confirmed = await confirm({
        title: t("undo.confirmRegenerate.title"),
        message: t("undo.confirmRegenerate.message"),
        confirmLabel: t("undo.confirmRegenerate.action"),
        icon: "refresh",
      });
      if (!confirmed) return;
    }
    setUndoing(true);
    const ok = await mutate("/undo", "POST");
    // Refusée (délai passé, planning modifié depuis) : le voyage relu ne propose plus d'annuler.
    if (!ok) await reloadTrip();
    setChatVersion((version) => version + 1);
    setUndoing(false);
  }

  async function handleDelete() {
    const confirmed = await confirm({
      title: t("trip.deleteConfirm.title"),
      message: t("trip.deleteConfirm.message"),
      confirmLabel: t("trip.deleteConfirm.action"),
      icon: "delete",
      danger: true,
    });
    if (!confirmed) return;
    setError(null);
    const result = await apiFetch(basePath, { method: "DELETE" });
    if ("data" in result || result.error === "NOT_FOUND") return router.push("/planner");
    setError(plannerError(result.error));
  }

  if (state.status === "loading") return <PlannerSkeleton />;
  if (state.status === "error") {
    return (
      <div className="flex flex-col items-start gap-4">
        <FormError>{t(state.error === "NOT_FOUND" ? "trip.notFound" : "trip.loadError")}</FormError>
        <Link href="/planner" className="text-label-lg text-accent hover:underline">
          {t("trip.back")}
        </Link>
      </div>
    );
  }

  const { trip, items, tasks, role, pass, mapsUrls, map, undo: lastChange } = state.data;
  const phase = chosenPhase ?? currentPhase(trip, today);
  const view = chosenView && PHASE_VIEWS[phase].includes(chosenView) ? chosenView : PHASE_VIEWS[phase][0];
  const { frozen } = state.data.lock;
  // Lecteur, ou voyage terminé (programme figé) : consultation seule (l'API refuse de toute façon les modifications).
  const canEdit = role !== "viewer" && !frozen;
  // Notes : pas le programme, modifiables par les éditeurs même après le voyage.
  const canNote = role !== "viewer";
  const moment = tripMoment(trip, today);
  // « À préparer » : seulement avant le départ, sur le planning.
  const prepVisible = moment.kind === "before" && view === "plan";
  // Pass en avant (bouton plein) dans la dernière semaine avant le départ : exports, itinéraires du jour.
  const passSoon = moment.kind === "before" && moment.days <= PASS_SOON_DAYS;

  return (
    <div className="flex flex-col gap-6">
      <TripHeader
        trip={trip}
        today={today}
        items={items}
        role={role}
        frozen={frozen}
        passActive={pass.active}
        mutate={mutate}
        onError={setError}
        onLocked={setPassFeature}
        regenerating={regenerating}
        sharing={sharing}
        onOpenSharing={() => setSharing(true)}
        onRegenerate={regenerate}
        onDelete={handleDelete}
      />

      {/* Collé en haut de l'écran : l'explication reste visible à côté des boutons désactivés. */}
      {!online && (
        <p role="status" className="sticky top-2 z-30 flex items-center gap-2 rounded-lg bg-ink px-4 py-3 text-body-sm text-surface shadow-sm">
          <Icon name="visibilityOff" className="size-4.5 shrink-0" />
          {t("offline")}
        </p>
      )}

      {passWelcome && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-accent/10 px-4 py-3 text-body-sm text-ink">
          <Icon name="sparkles" className="size-4.5 shrink-0 text-accent" />
          <span className="flex-1">{t("pass.welcome")}</span>
          <Button size="sm" variant="secondary" onClick={() => setSharing(true)} className="gap-1.5">
            <Icon name="share" className="size-4" />
            {t("share.open")}
          </Button>
          <IconButton icon="close" label={t("pass.welcomeClose")} onClick={() => setPassWelcome(false)} />
        </p>
      )}

      {/* Fenêtre : membres et invitations chargés seulement à l'ouverture. */}
      <Dialog open={sharing} onClose={() => setSharing(false)} title={t("share.title")} closeLabel={t("share.close")}>
        {sharing && (
          <OnlineOnly>
            <TripSharePanel tripId={tripId} />
          </OnlineOnly>
        )}
      </Dialog>

      {canEdit && lastChange && (
        <OnlineOnly>
          <UndoBanner change={lastChange} pending={undoing} onUndo={() => void undo(lastChange.kind)} />
        </OnlineOnly>
      )}

      {proposed && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-accent/10 px-4 py-3 text-body-sm text-ink">
          <Icon name="group" className="size-4.5 shrink-0 text-accent" />
          <span className="flex-1">{t("groupVotes.proposed")}</span>
          <IconButton icon="close" label={t("groupVotes.proposedClose")} onClick={() => setProposed(false)} />
        </p>
      )}

      {error && (
        <div ref={errorBanner} role="alert" className="scroll-mt-24">
          <FormError>{t(`errors.${error}`)}</FormError>
        </div>
      )}

      {frozen && phase !== "after" && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-surface-muted px-4 py-3 text-body-sm text-ink">
          <Icon name="lock" className="size-4.5 shrink-0 text-ink-soft" />
          <span className="flex-1">{t("journal.frozenBanner")}</span>
          <button type="button" onClick={() => { setChosenPhase("after"); setChosenView(null); }} className="font-medium text-accent hover:underline">
            {t("journal.open")}
          </button>
        </p>
      )}

      {/* Étapes et vues sur une ligne dès le grand écran : le planning remonte dans le premier écran. */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <TripPhaseTimeline
          trip={trip}
          today={today}
          phase={phase}
          onChange={(value) => {
            setChosenPhase(value);
            setChosenView(null);
          }}
        />

        <SegmentedControl
          mode="tabs"
          label={t("views.label")}
          size="fluid"
          className={`grid sm:flex sm:self-start ${PHASE_VIEWS[phase].length === 3 ? "grid-cols-3" : "grid-cols-2"}`}
          value={view}
          onChange={setChosenView}
          tabId={(value) => `trip-view-${value}`}
          panelId="trip-view-panel"
          options={PHASE_VIEWS[phase].map((value) => ({
            value,
            label: (
              <>
                <Icon name={VIEW_ICONS[value]} className="size-4.5" />
                {t(`views.${value}`)}
              </>
            ),
          }))}
        />
      </div>

      <div role="tabpanel" id="trip-view-panel" aria-labelledby={`trip-view-${view}`}>
        {view === "expenses" ? (
          <OnlineOnly>
            <TripExpenses tripId={tripId} />
          </OnlineOnly>
        ) : view === "table" ? (
          <TripTableView
            trip={trip}
            items={items}
            canEdit={canEdit && online}
            onColor={(item, color) => mutate(`/items/${item.id}`, "PATCH", { color }, item.version)}
          />
        ) : view === "wrapped" ? (
          frozen ? (
            <TripWrapped
              title={trip.title}
              input={{
                startDate: trip.start_date,
                endDate: trip.end_date,
                countries: [trip.destination_country_code, ...trip.destinations.map((place) => place.country_code)],
                items,
                journal: state.data.journal,
                pins: map.pins,
                route: map.route,
              }}
            />
          ) : (
            <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <Icon name="clock" className="size-8 text-accent" />
              <h2 className="font-display text-headline-sm text-ink">{t("wrapped.notYetTitle")}</h2>
              <p className="max-w-md text-body-sm text-ink-soft">{t("wrapped.notYet")}</p>
            </Card>
          )
        ) : view === "recap" ? (
          <div className="flex flex-col gap-6">
            {/* key : repart du carnet enregistré après chaque écriture (finalisation, réouverture). */}
            <OnlineOnly>
              <TripJournal
                key={`${state.data.journal?.finalized_at ?? "draft"}-${frozen}`}
                trip={trip}
                items={items}
                journal={state.data.journal}
                frozen={frozen}
                after={state.data.lock}
                mutate={mutate}
              />
            </OnlineOnly>
            {frozen && (
              <OnlineOnly>
                <TripStory
                  key={JSON.stringify(state.data.story)}
                  tripId={tripId}
                  items={items}
                  skipped={state.data.journal?.skipped ?? []}
                  story={state.data.story}
                  open={state.data.lock.afterOpen}
                  mutate={mutate}
                />
              </OnlineOnly>
            )}
            {frozen && (
              <OnlineOnly>
                <TripSouvenir tripId={tripId} trip={trip} passActive={pass.active} onLocked={() => setPassFeature("pdf")} />
              </OnlineOnly>
            )}
            {frozen && (
              <OnlineOnly>
                <TripFeedback
                  key={JSON.stringify(state.data.feedback)}
                  feedback={state.data.feedback}
                  open={state.data.lock.afterOpen}
                  mutate={mutate}
                />
              </OnlineOnly>
            )}
            <TripNotepad notes={trip.notes} canEdit={canNote} mutate={mutate} />
          </div>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_var(--spacing-trip-aside)]">
            <div className="flex min-w-0 flex-col gap-6">
              {/* Téléphone : ce qui reste à préparer avant le planning (grand écran : en tête de la colonne). */}
              {prepVisible && <TripPrepCard trip={trip} lodgings={state.data.lodgings} tasks={tasks} className="lg:hidden" />}
              {state.data.group && state.data.group.votes.length > 0 && (
                <OnlineOnly>
                  <TripGroupVotes
                    tripId={tripId}
                    votes={state.data.group.votes}
                    members={state.data.group.members}
                    days={tripDays(trip.start_date, trip.end_date)}
                    onVote={(vote, value) => voteOn(vote.id, value)}
                  />
                </OnlineOnly>
              )}
              <div id={PREP_TARGETS.days} className="scroll-mt-24">
              <DayPlanner
                group={state.data.group !== null}
                voting={new Set(state.data.group?.votes.flatMap((vote) => (vote.status === "pending" && vote.target ? [vote.target.id] : [])))}
                trip={trip}
                simple={simplePlan}
                onSimpleChange={setSimplePlan}
                items={items}
                mutate={mutate}
                canEdit={canEdit}
                canNote={canNote}
                passActive={pass.active}
                mapsUrls={mapsUrls}
                impacts={state.data.impacts}
                lodgings={state.data.lodgings}
                onLocked={setPassFeature}
                onAsk={openCopilot}
                onBusyChange={setDayBusy}
                onDone={celebrate}
              />
              </div>
              <RouteWarnings map={map} lastDay={trip.end_date} />
              <TripMap map={map} />
            </div>
            <aside className="flex flex-col gap-6">
              {/* Avant le départ : ce qui reste à faire d'abord, Biirbou ensuite, le pass en bas (plus visible à l'approche
                  du départ), le bloc-notes en dernier. Pendant : seulement ce qui sert sur place. */}
              {prepVisible && <TripPrepCard trip={trip} lodgings={state.data.lodgings} tasks={tasks} className="max-lg:hidden" />}
              <OnlineOnly>
                <CopilotCard detail={state.data} onOpen={openCopilot} />
              </OnlineOnly>
              {view === "plan" && (
                <OnlineOnly>
                  <div id={PREP_TARGETS.tasks} className="scroll-mt-24">
                    <TaskChecklist tasks={tasks} mutate={mutate} canEdit={canEdit} />
                  </div>
                </OnlineOnly>
              )}
              {view === "plan" && state.data.group && (
                <OnlineOnly>
                  <TripGroupCard group={state.data.group} mutate={mutate} />
                </OnlineOnly>
              )}
              {view === "plan" && (
                <OnlineOnly>
                  <div id={PREP_TARGETS.budget} className="scroll-mt-24">
                    <BudgetCard trip={trip} mutate={mutate} canEdit={canEdit} onAsk={() => openCopilot({ kind: "chat", draft: t("copilot.prefill.budget") })} />
                  </div>
                </OnlineOnly>
              )}
              <TransportLinksCard
                countries={[...new Set([trip.destination_country_code, ...trip.destinations.map((place) => place.country_code)])]}
              />
              {view === "plan" && !pass.active && <TripPassCard pass={pass} prominent={passSoon} onOpen={() => setPassFeature("info")} />}
              <TripNotepad notes={trip.notes} canEdit={canNote} mutate={mutate} />
            </aside>
          </div>
        )}
      </div>

      {/* Monté en permanence (discussion et brouillon gardés à la fermeture) ; hors ligne : Biirbou est injoignable. */}
      <TripCopilot
        open={copilotOpen && online}
        onClose={() => setCopilotOpen(false)}
        request={copilotRequest}
        basePath={basePath}
        refreshKey={chatVersion}
        detail={state.data}
        mutate={mutate}
        onReload={reloadTrip}
        onUpsell={setPassFeature}
        pageError={copilotOpen ? error : null}
      />
      {/* Carnet de voyage : programme figé, Biirbou n'a plus rien à proposer (et son bouton cacherait « Finaliser »). */}
      {online && !copilotOpen && view !== "recap" && (
        <CopilotLauncher
          onOpen={() => openCopilot()}
          mood={
            regenerating || dayBusy
              ? "thinking"
              : cheer
                ? "happy"
                : state.data.aiQuota.limit !== null && state.data.aiQuota.used >= state.data.aiQuota.limit
                  ? "tired"
                  : "idle"
          }
          oops={chatVersion}
        />
      )}

      {!pass.active && (
        <TripPassDialog feature={passFeature} onClose={() => setPassFeature(null)} tripId={tripId} pass={pass} role={role} onRefresh={reloadPass} />
      )}
      <TripConflictDialog conflict={conflict} days={tripDays(trip.start_date, trip.end_date)} onAnswer={answerConflict} />
    </div>
  );
}

function TripHeader({
  trip,
  today,
  items,
  role,
  frozen,
  passActive,
  mutate,
  onError,
  onLocked,
  regenerating,
  sharing,
  onOpenSharing,
  onRegenerate,
  onDelete,
}: {
  trip: Trip;
  // Jour du voyage calculé par le serveur (compte à rebours du départ).
  today: string;
  items: TripItem[];
  role: TripRole;
  // Voyage terminé : programme figé, plus de réimagination.
  frozen: boolean;
  passActive: boolean;
  mutate: Mutate;
  onError: (error: PlannerError) => void;
  onLocked: (feature: TripPassFeature) => void;
  regenerating: boolean;
  sharing: boolean;
  onOpenSharing: () => void;
  onRegenerate: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("Planner");
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  // Version du titre au début de l'édition (If-Match) : la synchronisation ne doit pas masquer un conflit. null : pas d'édition.
  const [editingVersion, setEditingVersion] = useState<number | null>(null);
  const editing = editingVersion !== null;
  function exportCsv() {
    const days = tripDays(trip.start_date, trip.end_date);
    const csv = buildTripCsv({ trip, items }, days, {
      headers: ["day", "date", "time", "end", "category", "title", "description", "source"].map((key) => t(`export.columns.${key}`)),
      category: (category) => t(`categories.${category as ItemCategory}`),
      dayLabel: (number) => t("days.label", { number }),
    });
    downloadFile(csv.name, csv.content, "text/csv;charset=utf-8");
  }

  const [downloading, setDownloading] = useState<"pdf" | "calendar" | null>(null);
  const online = useOnline();
  const [exportMenu, setExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  useDismiss(exportMenuRef, exportMenu, () => setExportMenu(false));
  // « ⋯ » : réimaginer et supprimer, à un geste de plus que les actions du quotidien (toujours confirmés).
  const [moreMenu, setMoreMenu] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  useDismiss(moreMenuRef, moreMenu, () => setMoreMenu(false));
  const canRegenerate = role !== "viewer" && !frozen;
  const moment = tripMoment(trip, today);

  // Pass voyage : fichier généré par le serveur, qui vérifie lui-même le pass.
  async function download(kind: "pdf" | "calendar", template?: TripPdfTemplate) {
    setExportMenu(false);
    if (!passActive) return onLocked(kind);
    setDownloading(kind);
    const query = template ? `?${new URLSearchParams({ template })}` : "";
    const result = await apiDownload(`/api/v1/trips/${trip.id}/export/${kind}${query}`);
    setDownloading(null);
    if ("error" in result) return onError(plannerError(result.error));
    const [extension, type] = kind === "pdf" ? ["pdf", "application/pdf"] : ["ics", "text/calendar"];
    downloadFile(`${exportFileName(trip.title)}.${extension}`, result.data, type);
  }
  const total = budgetTotal(trip);

  async function handleRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title") ?? "");
    if (await mutate("", "PATCH", { title }, editingVersion ?? undefined)) setEditingVersion(null);
  }

  return (
    <Card className="flex flex-col gap-5 p-6">
      {/* Titre et actions côte à côte seulement sur grand écran : sur tablette, les 7 boutons débordaient. */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-col gap-1">
          <nav aria-label={t("trip.breadcrumb")} className="font-display text-label-md text-ink-soft uppercase">
            <Link href="/planner" className="hover:text-accent">
              {t("trip.breadcrumb")}
            </Link>
            <span aria-hidden="true"> / </span>
            {flagEmoji(trip.destination_country_code)}{" "}
            {trip.destination_name ?? countryName(trip.destination_country_code, locale)}
          </nav>

          {editing ? (
            <form onSubmit={handleRename} className="flex flex-wrap items-center gap-2">
              <label htmlFor="trip-title" className="sr-only">
                {t("trip.titleLabel")}
              </label>
              <Input id="trip-title" name="title" defaultValue={trip.title} maxLength={100} required autoFocus className="max-w-md" />
              <OnlineOnly>
                <Button type="submit" size="sm">
                  {t("trip.save")}
                </Button>
              </OnlineOnly>
              <Button size="sm" variant="secondary" onClick={() => setEditingVersion(null)}>
                {t("trip.cancel")}
              </Button>
            </form>
          ) : (
            <h1 className="flex items-center gap-2 font-display text-headline-lg text-ink">
              <span className="min-w-0">{trip.title}</span>
              {role !== "viewer" && (
                <OnlineOnly>
                  <IconButton icon="edit" label={t("trip.editTitle")} onClick={() => setEditingVersion(trip.version)} />
                </OnlineOnly>
              )}
            </h1>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">
          <OnlineOnly>
            <TripNotificationSettings tripId={trip.id} compact />
          </OnlineOnly>
          {/* Un seul menu pour les exports : CSV (navigateur, hors ligne compris), PDF et calendrier (pass voyage, serveur). */}
          <div ref={exportMenuRef} className="relative">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setExportMenu((open) => !open)}
              disabled={downloading !== null}
              aria-expanded={exportMenu}
              aria-haspopup="menu"
              aria-label={t("export.open")}
              className="gap-1.5 max-sm:px-2.5"
            >
              <Icon name="download" className="size-4" />
              <span className="max-sm:sr-only">{downloading ? t("export.preparing") : t("export.open")}</span>
              <Icon name="chevronDown" className="size-4 max-sm:hidden" />
            </Button>
            {exportMenu && (
              <ul
                role="menu"
                aria-label={t("export.open")}
                className={`absolute left-0 z-20 mt-1 flex w-72 max-w-[calc(100vw-2rem)] flex-col p-1 lg:right-0 lg:left-auto ${POPOVER_CLASS_NAME}`}
              >
                <ExportMenuItem
                  label={t("export.csv")}
                  hint={t("export.csvHint")}
                  onClick={() => {
                    setExportMenu(false);
                    exportCsv();
                  }}
                />
                {TRIP_PDF_TEMPLATES.map((template) => (
                  <ExportMenuItem
                    key={template}
                    label={`${t("export.pdf")} · ${t(`export.templates.${template}`)}`}
                    hint={t(`export.templateHints.${template}`)}
                    locked={!passActive}
                    disabled={!online}
                    onClick={() => void download("pdf", template)}
                  />
                ))}
                <ExportMenuItem
                  label={t("export.calendar")}
                  hint={t("export.calendarHint")}
                  locked={!passActive}
                  disabled={!online}
                  onClick={() => void download("calendar")}
                />
              </ul>
            )}
          </div>
          {/* Partager : l'action qui fait avancer un voyage à plusieurs, en avant pour le propriétaire. */}
          <Button
            variant={role === "owner" && !frozen ? "primary" : "secondary"}
            size="sm"
            onClick={onOpenSharing}
            aria-haspopup="dialog"
            aria-expanded={sharing}
            className="gap-1.5 max-sm:flex-1"
          >
            <Icon name="share" className="size-4" />
            {t("share.open")}
          </Button>
          {(canRegenerate || role === "owner") && (
            <OnlineOnly>
              <div ref={moreMenuRef} className="relative">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setMoreMenu((open) => !open)}
                  disabled={regenerating}
                  aria-expanded={moreMenu}
                  aria-haspopup="menu"
                  aria-label={t("trip.more")}
                  className="px-2.5"
                >
                  <Icon name="more" className="size-4" />
                </Button>
                {moreMenu && (
                  <ul role="menu" aria-label={t("trip.more")} className={`absolute right-0 z-20 mt-1 flex w-72 max-w-[calc(100vw-2rem)] flex-col p-1 ${POPOVER_CLASS_NAME}`}>
                    {canRegenerate && (
                      <li role="none">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreMenu(false);
                            onRegenerate();
                          }}
                          className={`${MENU_ITEM_CLASS_NAME} items-start gap-2 rounded-lg px-3 py-2`}
                        >
                          <Icon name="sparkles" className="mt-0.5 size-4 shrink-0" />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="font-display text-label-lg text-ink">{t("trip.regenerate")}</span>
                            <span className="text-label-sm text-ink-soft">{t("trip.regenerateHint", { hours: TRIP_UNDO_HOURS })}</span>
                          </span>
                        </button>
                      </li>
                    )}
                    {role === "owner" && (
                      <li role="none">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreMenu(false);
                            onDelete();
                          }}
                          className={`${MENU_ITEM_CLASS_NAME} items-center gap-2 rounded-lg px-3 py-2 text-error`}
                        >
                          <Icon name="delete" className="size-4 shrink-0" />
                          <span className="font-display text-label-lg">{t("trip.delete")}</span>
                        </button>
                      </li>
                    )}
                  </ul>
                )}
              </div>
            </OnlineOnly>
          )}
        </div>
      </div>

      {regenerating && <ReasoningText phrases={t.raw("create.reasoning") as string[]} />}

      {/* Infos du voyage en une ligne discrète : les détails (Biirbou, récits sources) passent dans l'infobulle. */}
      <div className="flex flex-col gap-2">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-body-sm text-ink-soft">
          <Meta icon="calendar">
            {format.dateTimeRange(parseDay(trip.start_date), parseDay(trip.end_date), { day: "numeric", month: "short", year: "numeric" })}
          </Meta>
          {moment.kind === "before" && (
            <li>
              <Badge tone="ink" className="tabular-nums">
                {t("phases.countdown", { days: moment.days })}
              </Badge>
            </li>
          )}
          {trip.destinations.length > 1 && (
            <Meta icon="pin">
              <span className="sr-only">{t("trip.route")} </span>
              {trip.destinations.map((place) => place.name).join(" · ")}
            </Meta>
          )}
          <Meta icon="category">{trip.archetype.label}</Meta>
          <Meta icon="group">{t("trip.travelers", { count: trip.traveler_count })}</Meta>
          <Meta icon="wallet">
            {trip.budget_target === null ? t("trip.budgetChip", { total }) : t("trip.budgetChipTarget", { total, target: trip.budget_target })}
          </Meta>
          {passActive && (
            <li>
              <Badge tone="accent">
                <Icon name="ticket" className="size-3.5" />
                {t("pass.active")}
              </Badge>
            </li>
          )}
          {role !== "owner" && (
            <li>
              <Badge>{t(`share.yourRole.${role}`)}</Badge>
            </li>
          )}
          <li className="inline-flex">
            <InfoTip label={t("trip.aboutLabel")} align="end">
              {[
                trip.generated_at && t("trip.aiSynced", { when: format.relativeTime(new Date(trip.generated_at), now) }),
                t("trip.sources", { count: trip.source_post_count }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </InfoTip>
          </li>
        </ul>
        {trip.source_post && <SourcePostLine post={trip.source_post} />}
      </div>

      {/* Envies et saison repliées sur une ligne (voyage terminé : elles ne servent plus, programme figé). */}
      {!frozen && (
        <details className="group rounded-lg border border-line">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-3 text-body-sm text-ink-soft transition hover:bg-surface-muted/60 focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
            <Icon name="sparkles" className="size-4 shrink-0" />
            <span className="shrink-0 font-display text-label-md text-ink">{t("trip.knowsTitle")}</span>
            <span className="min-w-0 truncate">
              {[trip.instructions ? t("trip.knowsWishes") : t("trip.knowsNoWishes"), trip.season_note && t("trip.seasonTitle")].filter(Boolean).join(" · ")}
            </span>
            <Icon name="chevronDown" className="ml-auto size-4 shrink-0 transition group-open:rotate-180" />
          </summary>
          <div className="flex flex-col gap-3 border-t border-line p-3">
            <TripWishesEditor wishes={trip.instructions} canEdit={role !== "viewer"} mutate={mutate} />
            {trip.season_note && (
              <div className="flex gap-3 rounded-lg bg-surface-muted p-4">
                <Icon name="calendar" className="mt-0.5 size-5 shrink-0 text-ink-soft" />
                <div className="flex flex-col gap-0.5">
                  <p className="font-display text-label-lg text-ink">{t("trip.seasonTitle")}</p>
                  <p className="text-body-sm text-ink-soft">{trip.season_note}</p>
                </div>
              </div>
            )}
          </div>
        </details>
      )}
    </Card>
  );
}

// Voyage repris d'un récit (#85) : le récit d'origine reste accessible depuis l'itinéraire.
function SourcePostLine({ post }: { post: { slug: string; title: string } }) {
  const t = useTranslations("Planner");
  return (
    <p className="flex items-center gap-1.5 text-body-sm text-ink-soft">
      <Icon name="book" className="size-4 shrink-0" />
      <span>
        {t.rich("trip.sourcePost", {
          post: () => (
            <Link href={`/post/${post.slug}`} className="font-medium text-accent hover:underline">
              {post.title}
            </Link>
          ),
        })}
      </span>
    </p>
  );
}

// Libellé court sur téléphone (boutons côte à côte), complet dès la tablette ; le bouton porte le libellé complet en aria-label.
function ShortLabel({ short, long }: { short: string; long: string }) {
  return (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="max-sm:hidden">{long}</span>
    </>
  );
}

function Meta({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      <Icon name={icon} className="size-4 shrink-0" />
      {children}
    </li>
  );
}

// Entrée du menu Exporter ; verrouillée (pass voyage) : cadenas, le clic ouvre l'offre du pass.
function ExportMenuItem({ label, hint, locked = false, disabled = false, onClick }: { label: string; hint: string; locked?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <li role="none">
      <button
        type="button"
        role="menuitem"
        onClick={onClick}
        disabled={disabled}
        className={`${MENU_ITEM_CLASS_NAME} items-start gap-2 rounded-lg px-3 py-2`}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-display text-label-lg text-ink">{label}</span>
          <span className="text-label-sm text-ink-soft">{hint}</span>
        </span>
        {locked && <Icon name="lock" className="mt-0.5 size-4 shrink-0 text-ink-soft" />}
      </button>
    </li>
  );
}

// Même fenêtre que le serveur (trip.service, WEATHER_HORIZON_DAYS).
const WEATHER_HORIZON_DAYS = 9;

function DayPlanner({
  group,
  voting,
  trip,
  simple,
  onSimpleChange,
  items,
  lodgings,
  mutate,
  canEdit,
  canNote,
  passActive,
  mapsUrls,
  impacts,
  onLocked,
  onAsk,
  onBusyChange,
  onDone,
}: {
  // Voyage de groupe : chaque changement à la main part au vote ; voting : activités visées par un vote en cours.
  group: boolean;
  voting: Set<number>;
  trip: Trip;
  // Planning simple : tous les jours d'un coup d'œil, en lecture ; sinon un jour à la fois, modifiable.
  simple: boolean;
  onSimpleChange: (simple: boolean) => void;
  items: TripItem[];
  lodgings: TripLodging[];
  mutate: Mutate;
  canEdit: boolean;
  canNote: boolean;
  passActive: boolean;
  mapsUrls: Record<string, string> | null;
  impacts: TripDetail["impacts"];
  onLocked: (feature: TripPassFeature) => void;
  onAsk: (request: CopilotAsk) => void;
  // Re-génération du jour : Biirbou du bouton flottant réfléchit, puis est content.
  onBusyChange: (busy: boolean) => void;
  onDone: () => void;
}) {
  const t = useTranslations("Planner");
  const confirm = useConfirm();
  const format = useFormatter();
  const days = tripDays(trip.start_date, trip.end_date);
  // Pendant le voyage, la journée en cours s'affiche d'abord.
  const [today] = useState(() => localDay(new Date()));
  const [selectedDay, setSelectedDay] = useState(days.includes(today) ? today : days[0]);
  const [adding, setAdding] = useState(false);
  const [regeneratingDay, setRegeneratingDay] = useState(false);
  const section = useRef<HTMLElement>(null);
  // Le voyage a pu être régénéré entre-temps.
  const day = days.includes(selectedDay) ? selectedDay : days[0];
  const dayNumber = days.indexOf(day) + 1;
  const dayItems = items.filter((item) => item.day === day);
  const mapsUrl = mapsUrls?.[day];
  const online = useOnline();
  // Ce qui change un trajet : ordre, horaire, titre, lieu ou catégorie d'une activité du jour.
  const itemsKey = dayItems.map((item) => [item.id, item.start_time, item.title, item.place_name, item.category].join(":")).join("|");
  const travel = useDayTravel(trip.id, day, itemsKey, passActive && online && !simple);
  const legs = travel?.travel?.legs ?? [];
  // Activités en extérieur et leur créneau : un changement relit les alertes météo.
  const outdoorKey = items
    .filter((item) => item.outdoor)
    .map((item) => [item.id, item.day, item.start_time, item.duration_minutes].join(":"))
    .join("|");
  const weather = useTripWeather(trip.id, online, outdoorKey);
  // Prévisions sur 9 jours environ : au-delà, pas de ligne météo (la saison reste dans la note du voyage).
  const inForecast = Date.parse(day) - Date.parse(today) <= WEATHER_HORIZON_DAYS * 24 * 60 * 60 * 1000 && day >= today;

  async function regenerateDay() {
    if (!passActive) return onLocked("day");
    const confirmed = await confirm({
      title: t("days.regenerateConfirm.title"),
      message: t("days.regenerateConfirm.message", { hours: TRIP_UNDO_HOURS }),
      confirmLabel: t("days.regenerateConfirm.action"),
      icon: "refresh",
    });
    if (!confirmed) return;
    setRegeneratingDay(true);
    onBusyChange(true);
    const ok = await mutate(`/days/${day}/regenerate`, "POST");
    setRegeneratingDay(false);
    onBusyChange(false);
    if (ok) onDone();
  }

  return (
    <section ref={section} className="flex scroll-mt-24 flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-headline-sm text-ink">{t("days.title")}</h2>
        <SegmentedControl
          mode="toggle"
          label={t("planMode.label")}
          size="sm"
          className="flex shrink-0"
          value={simple}
          onChange={onSimpleChange}
          options={[
            { value: true, label: t("planMode.simple") },
            { value: false, label: t("planMode.detailed") },
          ]}
        />
      </div>

      {simple ? (
        <>
          {items.some((item) => item.origin === "ai") && <SimplePlanNotice />}
          {days.map((value, index) => (
            <SimpleDay
              key={value}
              number={index + 1}
              day={value}
              today={value === today}
              items={items.filter((item) => item.day === value)}
              lodging={lodgings.find((lodging) => lodging.day === value)?.title}
              onOpen={() => {
                setSelectedDay(value);
                setAdding(false);
                onSimpleChange(false);
                section.current?.scrollIntoView({ block: "start" });
              }}
              alert={(item) => {
                const risk = weather?.risks.find((entry) => entry.itemId === item.id)?.kind;
                return (
                  risk && (
                    <p className="flex items-start gap-1.5 text-body-sm text-ink">
                      <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-accent" />
                      {t(`weatherRisk.${risk}`)}
                    </p>
                  )
                );
              }}
            />
          ))}
        </>
      ) : (
    <Card className="flex flex-col gap-5 p-4 sm:p-6">
      <div role="tablist" aria-label={t("days.title")} className="flex gap-2 overflow-x-auto pb-1">
        {days.map((value, index) => {
          const active = value === day;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedDay(value);
                setAdding(false);
              }}
              className={`flex shrink-0 flex-col items-center rounded-lg px-4 py-2 font-display text-label-md transition focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none ${
                active ? "bg-ink text-surface" : "bg-surface-muted text-ink-soft hover:text-ink"
              }`}
            >
              <span>{value === today ? t("days.today") : t("days.label", { number: index + 1 })}</span>
              <span className="text-label-sm opacity-80">
                {format.dateTime(parseDay(value), { day: "numeric", month: "short" })}
              </span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-label-lg text-ink">
            {t("days.heading", {
              number: dayNumber,
              date: format.dateTime(parseDay(day), { weekday: "long", day: "numeric", month: "long" }),
            })}
          </h3>
          <span className="rounded-lg bg-surface-muted px-2.5 py-1 text-label-sm text-ink-soft">
            {t("days.count", { count: dayItems.length })}
          </span>
        </div>
        <DayWeatherLine weather={weather} day={day} horizon={inForecast} />
        {/* Rien n'est vérifié en direct (#69) : une mention par jour, visible (pas en infobulle), au lieu d'une par activité. */}
        {dayItems.some((item) => item.origin === "ai") && (
          <p className="flex items-start gap-1.5 text-body-sm text-ink-soft">
            <Icon name="info" className="mt-0.5 size-4 shrink-0" />
            {t("days.toVerify")}
          </p>
        )}

        {/* Téléphone : les trois actions côte à côte en libellés courts ; dès la tablette, libellés complets. */}
        <div className="grid grid-cols-3 gap-2 max-sm:[&_:is(a,button)]:px-2 sm:flex sm:flex-wrap">
          <OnlineOnly>
          {canEdit && (
            <Button
              size="sm"
              variant={day === today ? "primary" : "secondary"}
              onClick={() => onAsk({ kind: "adapt", day })}
              aria-label={t(day === today ? "copilot.adaptToday" : "copilot.adaptDay")}
              className="gap-1.5"
            >
              <Icon name="sparkles" className="size-4" />
              <ShortLabel short={t("days.adaptShort")} long={t(day === today ? "copilot.adaptToday" : "copilot.adaptDay")} />
            </Button>
          )}
          {canEdit && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void regenerateDay()}
              disabled={regeneratingDay}
              title={passActive ? undefined : t("pass.locked", { feature: t("days.regenerate") })}
              className="gap-1.5"
            >
              <Icon name="refresh" className="size-4" />
              {regeneratingDay ? t("days.regenerating") : <ShortLabel short={t("days.regenerateShort")} long={t("days.regenerate")} />}
            </Button>
          )}
          </OnlineOnly>
          {mapsUrl ? (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("days.maps")}
              className={buttonClassName("sm", "gap-1.5", "secondary")}
            >
              <Icon name="pin" className="size-4" />
              <ShortLabel short={t("days.mapsShort")} long={t("days.maps")} />
            </a>
          ) : (
            !passActive && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onLocked("maps")}
                title={t("pass.locked", { feature: t("days.maps") })}
                aria-label={t("days.maps")}
                className="gap-1.5"
              >
                <Icon name="pin" className="size-4" />
                <ShortLabel short={t("days.mapsShort")} long={t("days.maps")} />
              </Button>
            )
          )}
        </div>

        {dayItems.length === 0 && <p className="text-body-sm text-ink-soft">{t("days.empty")}</p>}

        <OnlineOnly>
        <ol className="flex flex-col gap-3">
          {dayItems.map((item, index) => {
            const next = dayItems[index + 1];
            const leg = next && legs.find((option) => option.fromItemId === item.id && option.toItemId === next.id);
            return (
              <Fragment key={item.id}>
                <ItemRow
                  item={item}
                  group={group}
                  voting={voting.has(item.id)}
                  impact={impacts.find((impact) => impact.item_id === item.id)?.reason}
                  warnings={itemWarnings(item, items, item.id)}
                  weatherRisk={weather?.risks.find((risk) => risk.itemId === item.id)?.kind}
                  onAdapt={() => onAsk({ kind: "adapt", day: item.day, reason: "rain" })}
                  days={days}
                  mutate={mutate}
                  canEdit={canEdit}
                  canNote={canNote}
                  onAsk={() =>
                    onAsk({
                      kind: "chat",
                      draft: t("copilot.prefill.item", { title: item.title, number: days.indexOf(item.day) + 1, time: item.start_time }),
                    })
                  }
                />
                {leg && <TravelLegRow leg={leg} from={item.title} to={next.title} />}
              </Fragment>
            );
          })}
        </ol>
        </OnlineOnly>
        {legs.length > 0 && <TravelCredit />}
        {travel?.unavailable && <p className="text-label-sm text-ink-soft">{t("travel.unavailable")}</p>}
        {travel?.travel?.deferred && <p className="text-label-sm text-ink-soft">{t("travel.deferred")}</p>}

        <OnlineOnly>
        {!canEdit ? null : adding ? (
          <ItemForm
            days={days}
            initial={{ day, start_time: "09:00", duration_minutes: 60, title: "", description: null, category: "activity", outdoor: null }}
            group={group}
            onCancel={() => setAdding(false)}
            onSubmit={async (body) => {
              if (await mutate("/items", "POST", body)) setAdding(false);
            }}
          />
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setAdding(true)} className="gap-1.5 self-start">
            <Icon name="add" className="size-4" />
            {t("item.add")}
          </Button>
        )}

        <LodgingBlock
          key={day}
          day={day}
          lodging={lodgings.find((lodging) => lodging.day === day) ?? null}
          previous={lodgings.find((lodging) => lodging.day === days[dayNumber - 2]) ?? null}
          canEdit={canEdit}
          mutate={mutate}
        />
        </OnlineOnly>
      </div>
    </Card>
      )}
    </section>
  );
}

function ItemRow({
  item,
  group,
  voting,
  impact,
  warnings,
  weatherRisk,
  onAdapt,
  days,
  mutate,
  canEdit,
  canNote,
  onAsk,
}: {
  item: TripItem;
  group: boolean;
  // Visée par un vote en cours : ni modifiée, ni retirée, ni verrouillée d'ici la décision.
  voting: boolean;
  // Raison donnée par Biirbou si l'activité est touchée par le dernier imprévu.
  impact?: string;
  warnings: ItemWarning[];
  // Activité en extérieur dont le créneau tombe sous la pluie, la neige ou l'orage (prévisions).
  weatherRisk?: TripWeatherRisk;
  // « Adapter la journée » avec le motif pluie déjà choisi.
  onAdapt: () => void;
  days: string[];
  mutate: Mutate;
  canEdit: boolean;
  canNote: boolean;
  onAsk: () => void;
}) {
  const t = useTranslations("Planner");
  // Version au début de l'édition (If-Match), comme pour le titre du voyage. null : pas d'édition.
  const [editingVersion, setEditingVersion] = useState<number | null>(null);
  const confirm = useConfirm();
  const [menuOpen, setMenuOpen] = useState(false);
  // Cadenas qui se referme seulement quand le voyageur vient de verrouiller (pas au chargement).
  const [justPinned, setJustPinned] = useState(false);
  const card = useRef<HTMLLIElement>(null);
  const menuId = useId();
  const online = useOnline();
  useDismiss(card, menuOpen, () => setMenuOpen(false));

  // Verrouillée par un autre membre pendant la saisie : le formulaire se ferme avec le planning relu.
  if (editingVersion !== null && !item.pinned) {
    return (
      <li>
        <ItemForm
          days={days}
          initial={item}
          group={group}
          onCancel={() => setEditingVersion(null)}
          onSubmit={async (body) => {
            if (await mutate(`/items/${item.id}`, "PATCH", body, editingVersion)) setEditingVersion(null);
          }}
        />
      </li>
    );
  }

  const togglePin = () => {
    setJustPinned(!item.pinned);
    void mutate(`/items/${item.id}`, "PATCH", { pinned: !item.pinned }, item.version);
  };
  // Verrouillée : plus aucune action, sauf la déverrouiller (le serveur refuse le reste, ITEM_LOCKED).
  const actions: { icon: IconName; label: string; hint: string; run: () => void; danger?: boolean }[] = item.pinned
    ? [{ icon: "lockOpen", label: t("item.menu.unpin"), hint: t("item.hints.unpin"), run: togglePin }]
    : voting
      ? [{ icon: "sparkles", label: t("item.menu.ask"), hint: t("item.hints.ask"), run: onAsk }]
      : [
          { icon: "sparkles", label: t("item.menu.ask"), hint: t("item.hints.ask"), run: onAsk },
          { icon: "lock", label: t("item.menu.pin"), hint: t("item.hints.pin"), run: togglePin },
          { icon: "edit", label: t("item.menu.edit"), hint: t("item.hints.edit"), run: () => setEditingVersion(item.version) },
          { icon: "delete", label: t("item.menu.delete"), hint: t("item.hints.delete"), run: () => void remove(), danger: true },
        ];

  // Une suppression à la main ne s'annule pas (« Annuler » ne concerne que les changements de Biirbou).
  async function remove() {
    // Voyage de groupe : retirer, c'est proposer au vote (rien ne disparaît sans la majorité).
    const confirmed = await confirm(
      group
        ? {
            title: t("item.proposeDeleteConfirm.title"),
            message: t("item.proposeDeleteConfirm.message", { title: item.title }),
            confirmLabel: t("item.proposeDeleteConfirm.action"),
            icon: "group",
          }
        : {
            title: t("item.deleteConfirm.title"),
            message: t("item.deleteConfirm.message", { title: item.title }),
            confirmLabel: t("item.deleteConfirm.action"),
            icon: "delete",
            danger: true,
          },
    );
    // Version affichée au moment de confirmer : un changement d'un autre membre entre-temps ouvre l'écran de choix.
    if (confirmed) await mutate(`/items/${item.id}`, "DELETE", undefined, item.version);
  }

  // Mobile : toucher l'activité ouvre le menu (les boutons en ligne ne restent qu'à partir de sm). Un lien de la carte
  // (récit source) garde son comportement.
  function openFromCard(event: MouseEvent<HTMLLIElement>) {
    if (!canEdit || !online || window.matchMedia(SM_UP).matches) return;
    if ((event.target as Element).closest("a, button, details, form")) return;
    setMenuOpen((open) => !open);
  }

  return (
    <li
      ref={card}
      onClick={openFromCard}
      className={`relative flex gap-3 rounded-lg bg-surface-muted p-4 sm:gap-4 ${impact ? "ring-1 ring-accent/60" : ""} ${canEdit && online ? "cursor-pointer active:bg-line/60 sm:cursor-auto sm:active:bg-surface-muted" : ""}`}
    >
      <span className="flex w-11 shrink-0 flex-col sm:w-12">
        <span className="font-display text-label-lg text-ink">{item.start_time}</span>
        {item.duration_minutes !== null && (
          <span className="text-label-sm text-ink-soft tabular-nums" title={durationText(t, item.duration_minutes)}>
            {endTime(item.start_time, item.duration_minutes)}
          </span>
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2 font-display text-label-lg text-ink">
          <Icon name={CATEGORY_ICONS[item.category]} className="size-4.5 text-ink-soft" />
          {item.title}
          {item.pinned && (
            <Badge tone="accent" title={t("item.pinnedHint")}>
              <Icon name="lock" className="size-3" />
              {t("item.pinned")}
            </Badge>
          )}
          {voting && (
            <Badge title={t("groupVotes.itemHint")}>
              <Icon name="group" className="size-3" />
              {t("groupVotes.item")}
            </Badge>
          )}
        </span>
        {item.description && <p className="text-body-sm text-ink-soft">{item.description}</p>}
        {impact && (
          <p className="flex items-start gap-1.5 text-body-sm text-ink">
            <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-accent" />
            {t("item.impacted", { reason: impact })}
          </p>
        )}
        <ItemWarnings warnings={warnings} days={days} />
        {weatherRisk && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink">
            <p className="flex items-start gap-1.5">
              <Icon name="warning" className="mt-0.5 size-4 shrink-0 text-accent" />
              {t(`weatherRisk.${weatherRisk}`)}
            </p>
            {canEdit && online && (
              <button type="button" onClick={onAdapt} className="font-medium text-accent hover:underline">
                {t("weatherRisk.adapt")}
              </button>
            )}
          </div>
        )}
        <ItemOrigin item={item} />
        <ItemNote itemId={item.id} title={item.title} note={item.note} canEdit={canNote} mutate={mutate} />
      </div>
      {canEdit && (
        <>
          {/* self-center + items-center : centrés dans la carte sans s'étirer sur sa hauteur (fond du survol compris). */}
          <div className="hidden shrink-0 flex-row items-center gap-1 self-center sm:flex">
            {!item.pinned && (
              <IconButton
                icon="sparkles"
                label={t("copilot.askItem", { title: item.title })}
                hint={t("item.hints.ask")}
                onClick={onAsk}
              />
            )}
            {/* Visée par un vote en cours : ni verrouillée, ni modifiée, ni supprimée d'ici la décision (comme le menu mobile). */}
            {!voting && (
              <IconButton
                icon={item.pinned ? "lock" : "lockOpen"}
                label={t(item.pinned ? "item.unpin" : "item.pin", { title: item.title })}
                hint={t(item.pinned ? "item.hints.unpin" : "item.hints.pin")}
                pressed={item.pinned}
                iconClassName={item.pinned && justPinned ? "motion-safe:[&_.icon-shackle]:animate-icon-shackle" : ""}
                onClick={togglePin}
              />
            )}
            {!item.pinned && !voting && (
              <>
                <IconButton
                  icon="edit"
                  label={t("item.edit", { title: item.title })}
                  hint={t("item.hints.edit")}
                  onClick={() => setEditingVersion(item.version)}
                />
                <IconButton
                  icon="delete"
                  label={t("item.delete", { title: item.title })}
                  hint={t("item.hints.delete")}
                  onClick={() => void remove()}
                />
              </>
            )}
          </div>
          {/* Mobile : bouton « ⋯ » visible (toucher la carte ouvre aussi le menu). */}
          <span className="shrink-0 self-start sm:hidden">
            <IconButton
              icon="more"
              label={t("item.actions", { title: item.title })}
              menu={{ open: menuOpen, id: menuId }}
              onClick={() => setMenuOpen((open) => !open)}
            />
          </span>
          {menuOpen && (
            <ul
              id={menuId}
              role="menu"
              aria-label={t("item.actions", { title: item.title })}
              className={`absolute top-2 right-2 z-20 flex w-64 flex-col p-1 sm:hidden ${POPOVER_CLASS_NAME}`}
            >
              {actions.map((action) => (
                <li key={action.icon} role="none">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      action.run();
                    }}
                    className={`${MENU_ITEM_CLASS_NAME} items-start gap-2.5 rounded-lg px-3 py-2.5 ${
                      action.danger ? "text-error" : "text-ink"
                    }`}
                  >
                    <Icon name={action.icon} className="mt-0.5 size-4.5 shrink-0" />
                    <span className="flex flex-col">
                      <span className="font-display text-label-lg">{action.label}</span>
                      <span className="text-body-sm text-ink-soft">{action.hint}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </li>
  );
}

// Provenance (#39) : récit de la communauté, proposition de Biirbou ou saisie à la main. La mention « à vérifier » (#69)
// est donnée une fois par jour, sous le titre de la journée (DayPlanner).
function ItemOrigin({ item }: { item: TripItem }) {
  const t = useTranslations("Planner");
  if (item.source_post) {
    return (
      <p className="flex flex-wrap items-center gap-1.5 text-body-sm text-ink-soft">
        <Badge tone="accent">{t("origin.post")}</Badge>
        <Link href={`/post/${item.source_post.slug}`} className="font-medium text-accent hover:underline">
          {item.source_post.title}
        </Link>
      </p>
    );
  }
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-body-sm">
      <Badge>{t(item.origin === "ai" ? "origin.ai" : "origin.manual")}</Badge>
    </p>
  );
}

type ItemFormValues = Pick<TripItem, "day" | "start_time" | "duration_minutes" | "title" | "description" | "category" | "outdoor">;

// Durées proposées à la main (minutes) ; une durée estimée par Biirbou hors de la liste reste choisie.
const DURATION_CHOICES = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480, 600, 720];

// « 45 min », « 2 h », « 2 h 30 ».
export function durationText(t: ReturnType<typeof useTranslations<"Planner">>, minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours === 0 ? t("item.durationMinutes", { minutes: rest }) : t("item.durationHours", { hours, minutes: String(rest).padStart(2, "0"), rest });
}

function ItemForm({
  days,
  initial,
  group = false,
  onSubmit,
  onCancel,
}: {
  days: string[];
  initial: ItemFormValues;
  // Voyage de groupe : l'enregistrement part au vote.
  group?: boolean;
  onSubmit: (body: Record<string, string | number | boolean | null>) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useTranslations("Planner");
  const format = useFormatter();
  const [outdoor, setOutdoor] = useState(initial.outdoor === true);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    await onSubmit({
      day: String(form.get("day")),
      startTime: String(form.get("startTime")),
      durationMinutes: form.get("durationMinutes") ? Number(form.get("durationMinutes")) : null,
      title: String(form.get("title")),
      description: String(form.get("description") ?? ""),
      category: String(form.get("category")),
      // Toujours envoyé (un titre changé sans lui efface l'indication de Biirbou) ; décochée, une activité marquée
      // en extérieur passe à false, sinon l'indication reste (null : inconnu).
      outdoor: outdoor ? true : initial.outdoor === true ? false : initial.outdoor,
    });
    setPending(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-lg border border-line p-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Field id="item-day" label={t("days.title")}>
          <Select id="item-day" name="day" defaultValue={initial.day}>
            {days.map((value, index) => (
              <option key={value} value={value}>
                {t("days.dayTab", {
                  number: index + 1,
                  date: format.dateTime(parseDay(value), { day: "numeric", month: "short" }),
                })}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="item-time" label={t("item.time")}>
          <Input id="item-time" name="startTime" type="time" defaultValue={initial.start_time} required />
        </Field>
        <Field id="item-duration" label={t("item.duration")}>
          <Select id="item-duration" name="durationMinutes" defaultValue={initial.duration_minutes ?? ""}>
            <option value="">{t("item.durationUnknown")}</option>
            {[...new Set([...DURATION_CHOICES, ...(initial.duration_minutes ? [initial.duration_minutes] : [])])]
              .sort((a, b) => a - b)
              .map((minutes) => (
                <option key={minutes} value={minutes}>
                  {durationText(t, minutes)}
                </option>
              ))}
          </Select>
        </Field>
        <Field id="item-category" label={t("item.category")}>
          <Select id="item-category" name="category" defaultValue={initial.category}>
            {ITEM_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {t(`categories.${category}`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field id="item-title" label={t("item.title")}>
        <Input
          id="item-title"
          name="title"
          defaultValue={initial.title}
          maxLength={120}
          placeholder={t("item.titlePlaceholder")}
          required
        />
      </Field>
      <Field id="item-description" label={t("item.description")}>
        <Textarea
          id="item-description"
          name="description"
          defaultValue={initial.description ?? ""}
          maxLength={500}
          placeholder={t("item.descriptionPlaceholder")}
          className="min-h-20"
        />
      </Field>
      <span className="flex items-center gap-1">
        <Checkbox checked={outdoor} onChange={(event) => setOutdoor(event.target.checked)} aria-describedby="item-outdoor-hint">
          {t("item.outdoor")}
        </Checkbox>
        <InfoTip label={t("item.outdoorHintLabel")} align="start">
          {t("item.outdoorHint")}
        </InfoTip>
        <span id="item-outdoor-hint" className="sr-only">
          {t("item.outdoorHint")}
        </span>
      </span>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onCancel}>
          {t("item.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {t(group ? "item.propose" : "item.save")}
        </Button>
      </div>
    </form>
  );
}

function TaskChecklist({ tasks, mutate, canEdit }: { tasks: TripTask[]; mutate: Mutate; canEdit: boolean }) {
  const t = useTranslations("Planner");
  const confirm = useConfirm();
  const done = tasks.filter((task) => task.done).length;

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const label = String(new FormData(form).get("label") ?? "");
    if (await mutate("/tasks", "POST", { label })) form.reset();
  }

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-headline-sm text-ink">{t("tasks.title")}</h2>
        <span className="rounded-lg bg-surface-muted px-2.5 py-1 text-label-sm text-ink-soft">
          {t("tasks.progress", { done, total: tasks.length })}
        </span>
      </div>

      {tasks.length === 0 && <p className="text-body-sm text-ink-soft">{t("tasks.empty")}</p>}

      <ul className="flex flex-col gap-2">
        {tasks.map((task) => (
          <li key={task.id} className="flex items-start gap-2 rounded-lg bg-surface-muted px-3 py-2.5">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <Checkbox
                checked={task.done}
                disabled={!canEdit}
                onChange={(event) => void mutate(`/tasks/${task.id}`, "PATCH", { done: event.currentTarget.checked })}
                className="items-start"
              >
                <span className={task.done ? "text-ink-soft line-through" : "text-ink"}>{task.label}</span>
              </Checkbox>
              {task.detail && <span className="pl-6.5 text-label-sm text-ink-soft">{task.detail}</span>}
            </div>
            {canEdit && (
              <IconButton
                icon="close"
                label={t("tasks.delete", { label: task.label })}
                onClick={async () => {
                  if (
                    await confirm({
                      title: t("tasks.deleteConfirm.title", { label: task.label }),
                      message: t("tasks.deleteConfirm.message"),
                      confirmLabel: t("tasks.deleteConfirm.action"),
                      icon: "delete",
                      danger: true,
                    })
                  ) void mutate(`/tasks/${task.id}`, "DELETE");
                }}
              />
            )}
          </li>
        ))}
      </ul>

      {canEdit && (
        <form onSubmit={handleAdd} className="flex gap-2">
          <label htmlFor="task-label" className="sr-only">
            {t("tasks.addLabel")}
          </label>
          <Input id="task-label" name="label" maxLength={120} placeholder={t("tasks.addPlaceholder")} required />
          <Button type="submit" variant="secondary" className="shrink-0">
            {t("tasks.add")}
          </Button>
        </form>
      )}
    </Card>
  );
}

// Budget : un seul chiffre (le vôtre s'il est fixé, sinon l'estimation de Biirbou, dite comme telle) et la répartition.
// Les champs ne s'ouvrent que pour fixer ou modifier.
function BudgetCard({ trip, mutate, canEdit, onAsk }: { trip: Trip; mutate: Mutate; canEdit: boolean; onAsk: () => void }) {
  const t = useTranslations("Planner");
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const total = budgetTotal(trip);
  const target = trip.budget_target;
  const progress = target ? Math.min(100, Math.round((total / target) * 100)) : 100;
  const liveKey = `${trip.generated_at}-${total}-${target}`;
  // Saisie en cours : version lue au premier changement (If-Match) et formulaire figé, pour que la synchronisation
  // n'efface pas ce que l'utilisateur tape (un changement d'un autre membre passe par l'écran de choix).
  const [draft, setDraft] = useState<{ version: number; key: string } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = (name: string) => Math.max(0, Math.round(Number(form.get(name) || 0)));
    const targetValue = String(form.get("budgetTarget") ?? "").trim();

    setSaved(false);
    const ok = await mutate(
      "",
      "PATCH",
      {
        ...Object.fromEntries(BUDGET_FIELDS.map(({ body }) => [body, amount(body)])),
        budgetTarget: targetValue === "" ? null : amount("budgetTarget"),
      },
      draft?.version ?? trip.version,
    );
    if (ok) {
      setDraft(null);
      setEditing(false);
    }
    setSaved(ok);
  }

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-headline-sm text-ink">{t("budget.title")}</h2>
          <span className="font-display text-headline-sm text-ink">{t("budget.total", { total: target ?? total })}</span>
        </div>
        <p className="text-body-sm text-ink-soft">
          {target === null ? t("budget.estimated", { count: trip.traveler_count }) : t("budget.withTarget", { total })}
        </p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
        <div
          className={`h-full rounded-full ${target !== null && total > target ? "bg-error" : "bg-ink"}`}
          style={{ width: `${progress}%` }}
        />
      </div>

      {editing ? (
        // key : repart des valeurs à jour (régénération, autre membre), sauf pendant une saisie.
        <form
          key={draft?.key ?? liveKey}
          onSubmit={handleSubmit}
          onChange={() => {
            setSaved(false);
            if (!draft) setDraft({ version: trip.version, key: liveKey });
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-3">
            {BUDGET_FIELDS.map(({ key, body, label }) => (
              <Field key={key} id={`budget-${label}`} label={t(`budget.${label}`)}>
                <Input id={`budget-${label}`} name={body} type="number" min={0} max={1_000_000} step={1} defaultValue={trip[key]} />
              </Field>
            ))}
          </div>
          <Field id="budget-target" label={t("budget.target")}>
            <Input
              id="budget-target"
              name="budgetTarget"
              type="number"
              min={0}
              max={1_000_000}
              step={1}
              defaultValue={target ?? ""}
              placeholder={t("budget.targetPlaceholder")}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setDraft(null);
                setEditing(false);
              }}
            >
              {t("budget.back")}
            </Button>
            <Button type="submit" size="sm">
              {t("budget.save")}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-body-sm">
            {BUDGET_FIELDS.map(({ key, label }) => (
              <div key={key} className="flex justify-between gap-2">
                <dt className="text-ink-soft">{t(`budget.${label}`)}</dt>
                <dd className="text-ink tabular-nums">{t("budget.total", { total: trip[key] })}</dd>
              </div>
            ))}
          </dl>
          {saved && (
            <p role="status" className="text-body-sm text-ink-soft">
              {t("budget.saved")}
            </p>
          )}
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)} className="flex-1">
                {t(target === null ? "budget.set" : "budget.edit")}
              </Button>
              <Button size="sm" variant="secondary" onClick={onAsk} className="flex-1 gap-1.5">
                <Icon name="sparkles" className="size-4" />
                {t("copilot.askBudget")}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

// Dernier changement de Biirbou : « Annuler » restaure le planning d'avant (le plus récent d'abord, pendant TRIP_UNDO_HOURS).
function UndoBanner({ change, pending, onUndo }: { change: NonNullable<TripDetail["undo"]>; pending: boolean; onUndo: () => void }) {
  const t = useTranslations("Planner");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg bg-surface-muted px-4 py-3">
      <Icon name="sparkles" className="size-4.5 shrink-0 text-accent" />
      <p className="mr-auto text-body-sm text-ink">
        {t(`undo.messages.${change.kind}`, { when: format.relativeTime(new Date(change.created_at), now), count: change.count })}{" "}
        <span className="text-ink-soft">{t("undo.hint", { hours: TRIP_UNDO_HOURS })}</span>
      </p>
      <Button size="sm" variant="secondary" disabled={pending} onClick={onUndo} className="gap-1.5">
        <Icon name="refresh" className="size-4" />
        {pending ? t("undo.undoing") : t("undo.action")}
      </Button>
    </div>
  );
}

function PlannerSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Card className="h-40 animate-pulse bg-surface-muted" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_var(--spacing-trip-aside)]">
        <Card className="h-96 animate-pulse bg-surface-muted" />
        <Card className="h-96 animate-pulse bg-surface-muted" />
      </div>
    </div>
  );
}
