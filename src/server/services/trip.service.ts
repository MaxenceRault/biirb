import "server-only";
import { afterTripUntil } from "@/lib/tripDates";
import { serverLocale } from "@/server/locale";
import { shortPlaceName, timeZoneAt, withPlaceName } from "@/server/services/location.service";
import { AiQuotaError, consumeAiCall, getAiQuota } from "@/server/services/ai-quota.service";
import { requireTripRole } from "@/server/services/trip-access.service";
import { notifyTripMembers } from "@/server/services/notification.service";
import { type ForecastResult } from "@/server/services/weather.service";
import { getTripPassStatus } from "@/server/services/trip-pass.service";
import { findTripFeedback, findTripJournal, findTripStory } from "@/server/repositories/trip-journal.repository";
import { findSpendingByCategory } from "@/server/repositories/trip-expense.repository";
import { getEuroRates } from "@/server/infra/exchangeRates";
import { currencyDecimals } from "@/schemas/trip-expense.schema";
import { countryName } from "@/lib/country";
import { type TripAccessRole } from "@/schemas/trip-share.schema";
import { deleteTrip as deleteTripRow, deleteTripItem as deleteTripItemRow, deleteTripLodging, deleteTripTask as deleteTripTaskRow, findRecentImpacts, findTripById, findTripInternalId, findTripItems, findTripItemTitle, findTripLodgings, findTripsByUser, findTripTasks, findUndoablePlanChange, insertTripItem, insertTripTask, type TripItemRow, type TripRow, undoLastPlanChange, updateTrip as updateTripRow, updateTripItem as updateTripItemRow, updateTripItemNote as updateTripItemNoteRow, updateTripTask as updateTripTaskRow, upsertTripLodging } from "@/server/repositories/trip.repository";
import { type CreateTripItemInput, type TripLodgingInput, type UpdateTripInput, type UpdateTripItemInput, type UpdateTripTaskInput } from "@/schemas/trip.schema";
import { logError } from "@/server/logger";
import { isDuringTrip, localDateTime, PARIS_TIME } from "@/server/tripDays";
import { dayMapsUrls, liveDay, stepPlace, tripDayAreas, tripForecast, tripLocalNow, tripMap } from "@/server/services/trip-map.service";
import { blockedBy } from "@/server/aiGuard";
import { findGroupPreferences, findTripsWithExpiredVotes } from "@/server/repositories/trip-group.repository";
import { findTravelProfile } from "@/server/repositories/travel-profile.repository";
import { GROUP_MIN_ANSWERS, groupSynthesis, type GroupSynthesis } from "@/lib/tripGroup";
import { recordAiFilterBlock } from "@/server/repositories/ai-filter.repository";
import { groupVotes, isGroupTrip, openVoteTargets, proposeChange, refusedByGroup, settleExpiredVotes } from "@/server/services/trip-vote.service";
import { type TripProposal } from "@/server/repositories/trip.repository";

export class TripError extends Error {
  constructor(
    public readonly code:
      | "INVALID_INPUT"
      // Import d'un document : type non reconnu, trop gros (taille, pages, décompression), illisible, ou injection repérée.
      | "UNSUPPORTED_FILE"
      | "FILE_TOO_LARGE"
      | "UNREADABLE_FILE"
      | "IMPORT_REJECTED"
      // Temps de trajet : OpenRouteService indisponible (quota, panne, clé absente).
      | "TRAVEL_UNAVAILABLE"
      | "TRIP_TOO_LONG"
      // Envies du voyageur refusées (tentative d'injection connue) : l'IA n'est pas appelée.
      | "INSTRUCTIONS_REJECTED"
      | "NOT_FOUND"
      | "AI_UNAVAILABLE"
      // L'activité qu'une proposition modifie ou supprime n'existe plus.
      | "SUGGESTION_OUTDATED"
      // « Annuler » : aucun changement de Biirbou dans le délai, ou planning modifié à la main depuis.
      | "NOTHING_TO_UNDO"
      | "PLAN_CHANGED"
      // Verrouillage optimiste (If-Match) : modifié par un autre membre depuis la version lue.
      | "CONFLICT"
      // Activité verrouillée (cadenas) : ni modifiée, ni supprimée, ni changée par « Annuler » tant qu'elle l'est.
      | "ITEM_LOCKED"
      // Voyage terminé depuis la veille : programme figé (ni à la main, ni par Biirbou).
      | "TRIP_FROZEN"
      // Pendant le voyage : un jour déjà passé ne change plus par Biirbou.
      | "PAST_LOCKED"
      // Carnet de voyage : seulement après le voyage, et plus après sa finalisation (sauf réouverture dans les 3 jours).
      | "TRIP_NOT_OVER"
      | "JOURNAL_LOCKED"
      // Plus d'un mois après la fin : carnet, avis et retour figés.
      | "AFTER_TRIP_CLOSED"
      // Vote du groupe : activité visée par un vote en cours, ajout refusé récemment par le groupe, ou « Annuler » d'une
      // décision du groupe.
      | "VOTE_PENDING"
      | "VOTE_REFUSED"
      | "VOTED_CHANGE"
      // Quota IA (ai-quota.service).
      | "FORBIDDEN"
      | "AI_DISABLED"
      | "DAILY_LIMIT_REACHED",
  ) {
    super(code);
  }
}

// Centre de notifications relu (toutes les 30 s, page ouverte) : les votes finis des voyages de l'utilisateur sont
// décidés, et leur résultat notifié, même sans ouvrir le voyage.
export async function settleMyExpiredVotes(userId: string) {
  for (const tripId of await findTripsWithExpiredVotes(userId)) {
    const trip = await findTripById(tripId);
    if (trip) await settleExpiredVotes(tripId, () => planLock(trip).lockedBefore);
  }
}

// Activités touchées surlignées dans le planning tant que l'imprévu est récent.
const DISRUPTION_HIGHLIGHT_HOURS = 24;
export async function listTrips(userId: string) {
  const [trips, aiQuota] = await Promise.all([findTripsByUser(userId), getAiQuota(userId)]);
  return { trips: trips.map(withPlaceName), aiQuota };
}

// Accueil (#02) : le voyage en cours ce jour-là (jour de l'appareil) avec son programme du jour, sinon le prochain.
export async function getCurrentTrip(userId: string, day: string) {
  const trips = (await findTripsByUser(userId)).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const current = trips.find((trip) => isDuringTrip(trip.start_date, trip.end_date, day));
  const trip = current ?? trips.find((trip) => trip.start_date > day);
  if (!trip) return null;

  const tripId = current ? await findTripInternalId(current.id) : null;
  const items = tripId ? (await findTripItems(tripId)).filter((item) => item.day === day) : [];
  return {
    status: current ? ("during" as const) : ("upcoming" as const),
    trip: {
      id: trip.id,
      title: trip.title,
      destination_country_code: trip.destination_country_code,
      destination_name: shortPlaceName(trip.destination_place_id),
      start_date: trip.start_date,
      end_date: trip.end_date,
      role: trip.role,
    },
    items: items.map(({ id, start_time, title, category }) => ({ id, start_time, title, category })),
  };
}

// role : ce que l'utilisateur peut faire sur ce voyage (affichage des actions côté client).
// pass : état du pass voyage ; mapsUrls (itinéraire de chaque jour) seulement avec le pass.
export async function getTrip(userId: string, tripId: number) {
  const { trip, role } = await findTripFor(userId, tripId, "viewer");
  // Votes arrivés à leur fin : décidés (et appliqués) avant d'afficher le planning.
  await settleExpiredVotes(tripId, () => planLock(trip).lockedBefore);
  const [items, tasks, pass, change, spending, impacts, lodgings, journal, feedback, story, group] = await Promise.all([
    findTripItems(tripId),
    findTripTasks(tripId),
    getTripPassStatus(tripId, userId),
    // Lecteur : ne peut rien annuler.
    role === "viewer" ? null : findUndoablePlanChange(tripId),
    findSpendingByCategory(tripId),
    findRecentImpacts(tripId, DISRUPTION_HIGHLIGHT_HOURS),
    findTripLodgings(tripId),
    findTripJournal(tripId, userId),
    findTripFeedback(tripId, userId),
    findTripStory(tripId, userId),
    tripGroup(tripId, userId),
  ]);
  const lock = planLock(trip, items);
  // Voyage de groupe : une décision du groupe (proposition votée) ne s'annule pas.
  const undo = change && !undoLocked(lock, change.created_at) && !(group && change.kind === "suggestion") ? change : null;
  const currency = spending?.currency ?? "EUR";
  return {
    trip: publicTrip(trip),
    items,
    lodgings,
    tasks,
    role,
    pass,
    // Requêtes IA du jour de l'utilisateur sur ce voyage : le chat propose le pass avant d'atteindre l'erreur.
    aiQuota: await getAiQuota(userId, { tripPass: pass.active }),
    mapsUrls: pass.active ? dayMapsUrls(trip, items) : null,
    map: tripMap(trip, items),
    // Dernier changement de Biirbou encore annulable (null : rien, délai passé ou planning modifié depuis).
    undo,
    // Activités touchées par le dernier imprévu repéré par Biirbou (moins de 24 h) : surlignées dans le planning.
    impacts,
    // Jour du voyage sur place (serveur) ; frozen : terminé depuis la veille, programme figé ; après-voyage (carnet) ouvert
    // jusqu'à afterUntil inclus.
    lock: { today: lock.today, frozen: lock.frozen, afterUntil: lock.afterUntil, afterOpen: lock.afterOpen },
    // Carnet de voyage du lecteur (ses écarts au programme), null tant qu'il n'y a rien.
    journal,
    // Retour pour Biirbou du lecteur (null : pas encore répondu).
    feedback,
    // « Raconter mon voyage » du lecteur : moments forts, message, mise en page (null : pas commencé).
    story,
    // Voyage de groupe (#44, #45) : préférences du lecteur et synthèse anonyme ; null : voyage à un seul membre.
    group,
    // Voyage en cours (« Que faire maintenant ? ») : jour local à la destination. Lecteur : ne peut pas écrire à Biirbou.
    live: liveDay(role === "viewer" ? null : tripLocalNow(trip, items)),
    // Copilote (« Biirbou sait que… ») : total dépensé, en unités mineures de la devise du voyage.
    spending: {
      currency,
      total_minor: Object.values(spending?.byCategory ?? {}).reduce((sum, amount) => sum + amount, 0),
      // Budget prévu (saisi en euros) dans la devise du voyage ; null si le taux est indisponible.
      budget_minor: await plannedBudgetMinor(trip, currency),
    },
  };
}

// Jour du voyage là où il se passe, calculé par le serveur (jamais l'horloge de l'appareil, que le voyageur règle à sa
// guise) : fuseau de la ville du jour pendant le voyage, sinon de la première ou de la dernière ville.
function tripToday(trip: TripRow, items: TripItemRow[] = [], now = new Date()) {
  const live = tripLocalNow(trip, items, now);
  if (live) return { day: live.day, timeZone: live.timeZone };
  const parisDay = PARIS_TIME.format(now).slice(0, 10);
  const point = tripDayAreas(trip, items)(parisDay > trip.end_date ? trip.end_date : trip.start_date);
  const timeZone = (point && timeZoneAt(point)) ?? "Europe/Paris";
  return { day: localDateTime(now, timeZone).day, timeZone };
}

// afterOpen : après-voyage encore modifiable (carnet, avis), jusqu'à afterUntil inclus.
type PlanLock = { today: string; timeZone: string; frozen: boolean; lockedBefore: string | null; afterUntil: string; afterOpen: boolean };

// Gel du programme : pendant le voyage, Biirbou ne change plus les jours passés (lockedBefore : aujourd'hui) ; dès le
// lendemain de la fin, plus rien ne change (ni à la main, ni par Biirbou) : le programme sert aux carnets de voyage.
export function planLock(trip: TripRow, items: TripItemRow[] = []): PlanLock {
  const { day, timeZone } = tripToday(trip, items);
  const afterUntil = afterTripUntil(trip.end_date);
  return { today: day, timeZone, frozen: day > trip.end_date, lockedBefore: day >= trip.start_date ? day : null, afterUntil, afterOpen: day <= afterUntil };
}

function requireEditable(trip: TripRow) {
  if (planLock(trip).frozen) throw new TripError("TRIP_FROZEN");
}

// Un changement de Biirbou fait un jour passé du voyage a pu toucher ce jour-là : plus annulable (ni après le voyage).
function undoLocked(lock: PlanLock, createdAt: string) {
  return lock.frozen || (lock.lockedBefore !== null && localDateTime(new Date(createdAt), lock.timeZone).day < lock.lockedBefore);
}

// Annule le dernier changement de Biirbou (proposition acceptée, re-génération) : le plus récent d'abord, pendant TRIP_UNDO_HOURS.
export async function undoPlanChange(userId: string, tripId: number) {
  const { trip } = await findTripFor(userId, tripId, "editor");
  const lock = planLock(trip);
  if (lock.frozen) throw new TripError("TRIP_FROZEN");
  const change = await findUndoablePlanChange(tripId);
  if (change && undoLocked(lock, change.created_at)) throw new TripError("PAST_LOCKED");
  if (change?.kind === "suggestion" && (await isGroupTrip(tripId))) throw new TripError("VOTED_CHANGE");
  const result = await undoLastPlanChange(tripId);
  if (result === "none") throw new TripError("NOTHING_TO_UNDO");
  if (result === "changed") throw new TripError("PLAN_CHANGED");
  if (result === "locked") throw new TripError("ITEM_LOCKED");
  await notifyTripMembers(tripId, userId, "plan_undone");
  return getTrip(userId, tripId);
}

// expectedVersion : version lue par le client (If-Match) ; absente, la dernière écriture gagne.
// Message ou texte bloqué par un filtre sans IA : compté (motif seulement, jamais le texte), sans jamais bloquer la
// requête ni la retarder.
export function countFilterBlock(filter: string) {
  recordAiFilterBlock(filter).catch((error) => logError("ai-filter", error));
}

export async function updateTrip(userId: string, tripId: number, input: UpdateTripInput, expectedVersion?: number) {
  await findTripFor(userId, tripId, "editor");
  // La mémoire est relue par Biirbou à chaque message : même filtre que la discussion.
  // Envies : relues dans chaque prompt (génération, jour, discussion), même filtre qu'à la création.
  const blocked = blockedBy(input.memory, input.instructions);
  if (blocked) {
    countFilterBlock(blocked);
    throw new TripError("INSTRUCTIONS_REJECTED");
  }
  const result = await updateTripRow(tripId, {
    title: input.title,
    memory: input.memory,
    instructions: input.instructions,
    notes: input.notes,
    budget_target: input.budgetTarget,
    budget_lodging: input.budgetLodging,
    budget_transit: input.budgetTransit,
    budget_dining: input.budgetDining,
    budget_activities: input.budgetActivities,
  }, expectedVersion);
  if (result === "not_found") throw new TripError("NOT_FOUND");
  if (result === "conflict") throw new TripError("CONFLICT");
  // Titre ou budget : la mémoire, les envies et le bloc-notes ne sont pas un changement du programme.
  if (Object.keys(input).some((key) => key !== "memory" && key !== "instructions" && key !== "notes")) await notifyTripMembers(tripId, userId, "trip_updated", input.title ?? null);
  return getTrip(userId, tripId);
}

// Logement d'une nuit (éditeurs) : adresse et lien sont des données du voyageur, affichées comme texte (lien https).
export async function setTripLodging(userId: string, tripId: number, day: string, input: TripLodgingInput) {
  const { trip } = await findTripFor(userId, tripId, "editor");
  if (!isDuringTrip(trip.start_date, trip.end_date, day)) throw new TripError("INVALID_INPUT");
  requireEditable(trip);
  await upsertTripLodging(tripId, { day, title: input.title, address: input.address ?? null, url: input.url ?? null });
  return getTrip(userId, tripId);
}

export async function removeTripLodging(userId: string, tripId: number, day: string) {
  requireEditable((await findTripFor(userId, tripId, "editor")).trip);
  if (!(await deleteTripLodging(tripId, day))) throw new TripError("NOT_FOUND");
  return getTrip(userId, tripId);
}

export async function deleteTrip(userId: string, tripId: number) {
  await findTripFor(userId, tripId, "owner");
  await deleteTripRow(tripId);
}

export async function addTripItem(userId: string, tripId: number, input: CreateTripItemInput) {
  const { trip } = await findTripFor(userId, tripId, "editor");
  if (!isDuringTrip(trip.start_date, trip.end_date, input.day)) throw new TripError("INVALID_INPUT");
  requireEditable(trip);

  const fields = { ...input, start_time: input.startTime, duration_minutes: input.durationMinutes ?? null };
  if (await isGroupTrip(tripId)) {
    if ((await refusedByGroup(tripId)).matches(fields)) throw new TripError("VOTE_REFUSED");
    const proposal: TripProposal = { ...fields, outdoor: input.outdoor ?? null, source_post_id: null, place_name: null, action: "add", target_item_id: null };
    await proposeChange(userId, tripId, proposal, planLock(trip), null);
    return { ...(await getTrip(userId, tripId)), proposed: true };
  }
  await insertTripItem(tripId, fields);
  await notifyTripMembers(tripId, userId, "item_added", input.title);
  return { ...(await getTrip(userId, tripId)), proposed: false };
}

export async function updateTripItem(userId: string, tripId: number, itemId: number, input: UpdateTripItemInput, expectedVersion?: number) {
  const { trip } = await findTripFor(userId, tripId, "editor");
  if (input.day && !isDuringTrip(trip.start_date, trip.end_date, input.day)) throw new TripError("INVALID_INPUT");
  requireEditable(trip);

  const { startTime, durationMinutes, ...fields } = input;
  // Contenu changé à la main (pas seulement la couleur, l'épingle ou l'extérieur) : l'activité n'est plus celle proposée par Biirbou.
  const edited = Object.keys(input).some((key) => key !== "color" && key !== "pinned" && key !== "outdoor");
  if (await isGroupTrip(tripId)) {
    // Verrouiller une activité visée par un vote bloquerait la décision du groupe.
    const targets = edited || input.pinned ? await openVoteTargets(tripId) : null;
    if (targets?.has(itemId)) throw new TripError("VOTE_PENDING");
    if (edited) {
      const proposal = await proposedUpdate(tripId, itemId, input, expectedVersion);
      if (proposal) {
        await proposeChange(userId, tripId, proposal.change, planLock(trip), proposal.targetDay);
        return { ...(await getTrip(userId, tripId)), proposed: true };
      }
      // Contenu inchangé : seuls la couleur, l'épingle ou l'extérieur s'appliquent, sans vote.
      const { color, pinned, outdoor } = input;
      const rest = Object.fromEntries(Object.entries({ color, pinned, outdoor }).filter(([, value]) => value !== undefined));
      if (Object.keys(rest).length === 0) return { ...(await getTrip(userId, tripId)), proposed: false };
      return updateTripItem(userId, tripId, itemId, rest, expectedVersion);
    }
  }
  // Verrouillée : seul le déverrouillage passe (vérifié dans la même requête que l'écriture).
  const unlockOnly = Object.keys(input).every((key) => key === "pinned");
  const result = await updateTripItemRow(
    tripId,
    itemId,
    {
      ...fields,
      ...(startTime ? { start_time: startTime } : {}),
      ...(durationMinutes !== undefined ? { duration_minutes: durationMinutes } : {}),
      ...(edited ? { origin: "manual" as const } : {}),
    },
    expectedVersion,
    !unlockOnly,
  );
  if (result === "not_found") throw new TripError("NOT_FOUND");
  if (result === "locked") throw new TripError("ITEM_LOCKED");
  if (result === "conflict") throw new TripError("CONFLICT");
  // Couleur, épingle ou extérieur seuls : pas un changement du programme.
  if (edited) await notifyTripMembers(tripId, userId, "item_updated", input.title ?? (await findTripItemTitle(tripId, itemId)));
  return { ...(await getTrip(userId, tripId)), proposed: false };
}

// Activité de CE voyage que le groupe peut encore changer par un vote (ni verrouillée, ni modifiée depuis la version lue).
async function votableItem(tripId: number, itemId: number, expectedVersion?: number) {
  const item = (await findTripItems(tripId)).find((candidate) => candidate.id === itemId);
  if (!item) throw new TripError("NOT_FOUND");
  if (item.pinned) throw new TripError("ITEM_LOCKED");
  if (expectedVersion !== undefined && item.version !== expectedVersion) throw new TripError("CONFLICT");
  return item;
}

// Modification d'une activité dans un voyage de groupe : l'activité entière telle qu'elle serait (le vote l'applique
// d'un bloc) ; null si rien ne change dans le contenu (formulaire renvoyé tel quel).
async function proposedUpdate(tripId: number, itemId: number, input: UpdateTripItemInput, expectedVersion?: number) {
  const item = await votableItem(tripId, itemId, expectedVersion);
  const next = {
    day: input.day ?? item.day,
    start_time: input.startTime ?? item.start_time,
    duration_minutes: input.durationMinutes !== undefined ? input.durationMinutes : item.duration_minutes,
    title: input.title ?? item.title,
    description: input.description !== undefined ? input.description : item.description,
    category: input.category ?? item.category,
  };
  if ((Object.keys(next) as (keyof typeof next)[]).every((key) => next[key] === item[key])) return null;
  const renamed = next.title !== item.title;
  if (renamed && (await refusedByGroup(tripId)).matches({ title: next.title })) throw new TripError("VOTE_REFUSED");
  // Titre changé : le lieu et l'extérieur donnés par Biirbou ne correspondent plus (comme une modification directe).
  const change: TripProposal = {
    ...next,
    outdoor: input.outdoor !== undefined ? input.outdoor : renamed ? null : item.outdoor,
    place_name: renamed ? null : item.place_name,
    source_post_id: item.source_post?.id ?? null,
    action: "update",
    target_item_id: item.id,
  };
  return { change, targetDay: item.day };
}

// Note d'une activité (éditeurs) : texte du voyageur, affiché comme texte, jamais envoyé à Biirbou. Permise sur une activité
// verrouillée et après le voyage : elle ne change pas le programme (ni notification, ni provenance « manuel »).
export async function setTripItemNote(userId: string, tripId: number, itemId: number, note: string | null) {
  await findTripFor(userId, tripId, "editor");
  if (!(await updateTripItemNoteRow(tripId, itemId, note))) throw new TripError("NOT_FOUND");
  return getTrip(userId, tripId);
}

export async function deleteTripItem(userId: string, tripId: number, itemId: number, expectedVersion?: number) {
  const { trip } = await findTripFor(userId, tripId, "editor");
  requireEditable(trip);
  if (await isGroupTrip(tripId)) {
    if ((await openVoteTargets(tripId)).has(itemId)) throw new TripError("VOTE_PENDING");
    const item = await votableItem(tripId, itemId, expectedVersion);
    const change: TripProposal = { ...item, source_post_id: item.source_post?.id ?? null, action: "delete", target_item_id: item.id };
    await proposeChange(userId, tripId, change, planLock(trip), null);
    return { ...(await getTrip(userId, tripId)), proposed: true };
  }
  const title = await findTripItemTitle(tripId, itemId);
  const result = await deleteTripItemRow(tripId, itemId, expectedVersion);
  if (result === "not_found") throw new TripError("NOT_FOUND");
  if (result === "locked") throw new TripError("ITEM_LOCKED");
  if (result === "conflict") throw new TripError("CONFLICT");
  await notifyTripMembers(tripId, userId, "item_deleted", title);
  return { ...(await getTrip(userId, tripId)), proposed: false };
}

export async function addTripTask(userId: string, tripId: number, label: string) {
  await findTripFor(userId, tripId, "editor");
  await insertTripTask(tripId, label);
  return getTrip(userId, tripId);
}

export async function updateTripTask(userId: string, tripId: number, taskId: number, input: UpdateTripTaskInput) {
  await findTripFor(userId, tripId, "editor");
  if (!(await updateTripTaskRow(tripId, taskId, input))) throw new TripError("NOT_FOUND");
  return getTrip(userId, tripId);
}

export async function deleteTripTask(userId: string, tripId: number, taskId: number) {
  await findTripFor(userId, tripId, "editor");
  if (!(await deleteTripTaskRow(tripId, taskId))) throw new TripError("NOT_FOUND");
  return getTrip(userId, tripId);
}

// Météo des jours du voyage couverts par les prévisions (#26), dans la ville du jour (comme les trajets) ; lecteur compris.
export async function getTripWeather(userId: string, tripId: number): Promise<ForecastResult> {
  const { trip } = await findTripFor(userId, tripId, "viewer");
  return tripForecast(trip, await findTripItems(tripId));
}

// Voyage de groupe (#44, #45) : préférences du lecteur (null : pas encore données) et synthèse anonyme de celles des
// membres actuels. null : voyage à un seul membre.
async function tripGroup(tripId: number, userId: string) {
  const rows = await findGroupPreferences(tripId);
  if (rows.length < 2) return null;
  const answers = rows.flatMap((row) => (row.preferences ? [row.preferences] : []));
  const mine = rows.find((row) => row.user_id === userId)?.preferences ?? null;
  return {
    members: rows.length,
    mine,
    // Pas encore réglées : style de voyage choisi à l'accueil (/welcome), pour préremplir ; jamais compté sans enregistrer.
    suggested: mine ? null : ((await findTravelProfile(userId))?.style ?? null),
    synthesis: groupSynthesis(answers),
    // Votes en cours et résultats récents : le groupe décide de chaque proposition.
    votes: await groupVotes(tripId, userId),
  };
}

// Préférences du groupe pour Biirbou (#46) : synthèse anonyme dès que deux membres au moins ont répondu, sinon null
// (les préférences choisies à la création du voyage restent seules).
export async function groupForPrompt(tripId: number): Promise<GroupSynthesis | null> {
  const answers = (await findGroupPreferences(tripId)).flatMap((row) => (row.preferences ? [row.preferences] : []));
  return answers.length >= GROUP_MIN_ANSWERS ? groupSynthesis(answers) : null;
}

// tripId : appel sur un voyage existant (plafond du pass voyage s'il est actif).
export async function chargeAiCall(userId: string, tripId?: number) {
  try {
    const tripPass = tripId !== undefined && (await getTripPassStatus(tripId)).active;
    await consumeAiCall(userId, { tripPass });
  } catch (error) {
    if (error instanceof AiQuotaError) throw new TripError(error.code);
    throw error;
  }
}

export async function findTripFor(userId: string, tripId: number, minimum: TripAccessRole): Promise<{ trip: TripRow; role: TripAccessRole }> {
  const role = await requireTripRole(userId, tripId, minimum);
  const trip = await findTripById(tripId);
  if (!trip) throw new TripError("NOT_FOUND");
  return { trip, role };
}

// Sans le propriétaire (user_id) ; noms des lieux en français pour l'affichage.
function publicTrip(trip: TripRow) {
  const rest: Omit<TripRow, "user_id"> & { user_id?: string } = { ...trip };
  delete rest.user_id;
  return {
    ...withPlaceName(rest),
    destinations: trip.destinations.map((step) => {
      const name = stepPlace(step)?.name ?? countryName(step.country_code, serverLocale());
      return { ...step, name, label: stepPlace(step)?.label ?? name };
    }),
  };
}

// Budget prévu (saisi en euros) converti dans la devise du voyage au dernier taux BCE : c'est une prévision, pas un paiement.
export async function plannedBudgetMinor(trip: TripRow, currency: string) {
  const total = trip.budget_lodging + trip.budget_transit + trip.budget_dining + trip.budget_activities;
  const rate = currency === "EUR" ? 1 : await getEuroRates("latest").then((rates) => rates[currency]).catch(() => undefined);
  return rate ? Math.round(total * rate * 10 ** currencyDecimals(currency)) : null;
}

export function logAiError(error: unknown) {
  logError("trips.ai", error);
}
