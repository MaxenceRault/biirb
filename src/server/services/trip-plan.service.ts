import "server-only";
import { isGroupTrip, refusedByGroup } from "@/server/services/trip-vote.service";
import { serverLocale } from "@/server/locale";
import { trackServerEvent } from "@/server/services/analytics.service";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { generateJson } from "@/server/infra/ai";
import { findPlace, getPlace, type Place, placeCoordinates, placeScope } from "@/server/services/location.service";
import { findPostsForTrip, findSourcePost, type PostForTrip } from "@/server/repositories/post.repository";
import { findSelectableArchetype } from "@/server/services/archetype.service";
import { notifyTripMembers } from "@/server/services/notification.service";
import { requireTripPass } from "@/server/services/trip-pass.service";
import { transportLinks } from "@/lib/transport";
import { deleteTrip as deleteTripRow, findTripItems, findTripLodgings, insertPinnedTripItems, insertTrip, replaceTripDayItems, replaceTripPlan, saveDayAnecdotes, type TripDayRow, type TripDestinationRow, type TripItemRow, type TripPlan, type TripRow, type TripStopRow, upsertTripDays, upsertTripLodging } from "@/server/repositories/trip.repository";
import { type CreateTripInput, TRIP_ITEM_CATEGORIES, TRIP_ITEM_MAX_DURATION, TRIP_ITEM_MIN_DURATION, TRIP_MAX_DAYS, TRIP_PREFERENCE_KEYS, type TripPreferenceKey, type TripPreferences } from "@/schemas/trip.schema";
import { travelInterestLabels } from "@/server/services/travel-profile.service";
import { chargeAiCall, countFilterBlock, findTripFor, getTrip, groupForPrompt, logAiError, planLock, TripError } from "@/server/services/trip.service";
import { type GroupSynthesis } from "@/lib/tripGroup";
import { DAY_SCHEMA, DAY_SYSTEM_PROMPT, EXCLUDED_DESTINATION_COUNTRIES, inInterfaceLanguage, PLAN_SCHEMA, SYSTEM_PROMPT } from "@/server/tripPrompts";
import { allTripDays, isDuringTrip, timeRange, tripLength } from "@/server/tripDays";
import { destinationLabel, placeLabel, routeOrder, stepPlace, tripDestinations } from "@/server/services/trip-map.service";
import { blockedBy, cleanLine, comparableTitle, cutAtSentence, isPromptAttack, isSensitiveTopic, leaksInstructions, withoutLinks, withoutTags } from "@/server/aiGuard";

export const CHAT_POST_EXCERPT = 500;

// Taille du prompt : coût et temps de réponse.
const MAX_SOURCE_POSTS = 15;
const SOURCE_POST_CRITERIA = ["like_rank", "recent_rank", "random_rank"] as const;
const MAX_ITEMS_PER_DAY = 8;
// Au-delà d'un mois, journées allégées : la réponse du modèle reste dans son temps et sa taille maximum.
const DETAILED_TRIP_MAX_DAYS = 31;
// Réflexion élevée : un planning prend plus longtemps. Reste sous le délai de Cloud Run (300 s).
const PLAN_TIMEOUT_MS = 180_000;
const LONG_TRIP_TIMEOUT_MS = 240_000;
// Maximum accepté par Vertex (65 536 exclu) : la réflexion compte dedans, le planning doit tenir après elle.
const PLAN_MAX_OUTPUT_TOKENS = 65_535;
const MAX_TASKS = 10;
// Villes du parcours sur la carte (une par séjour).
const MAX_STOPS = 60;
// Même limite que trip_item.place_name (db/migrations).
const PLACE_NAME_MAX = 120;
// Rien n'est enregistré si l'IA échoue.
// Renvoie l'identifiant public (UUID) du voyage créé.
export async function createTrip(userId: string, input: CreateTripInput): Promise<{ id: string }> {
  const places = [...new Set(input.destinations.map((place) => place.placeId))].map(getPlace);
  if (places.some((place) => !place)) throw new TripError("INVALID_INPUT");
  if (tripLength(input.startDate, input.endDate) > TRIP_MAX_DAYS) throw new TripError("TRIP_TOO_LONG");
  const instructions = input.instructions ?? null;
  // Réservations reprises d'un document : renvoyées par le navigateur, donc revérifiées comme toute entrée.
  const booked = (input.bookedItems ?? []).map((item) => ({
    day: item.day,
    start_time: item.startTime,
    duration_minutes: item.durationMinutes ?? null,
    title: item.title,
    category: item.category,
  }));
  const lodgings = (input.importedLodgings ?? []).map((lodging) => ({ day: lodging.day, title: lodging.title, address: lodging.address ?? null, url: lodging.url ?? null }));
  // Lieux renvoyés par le navigateur : revérifiés dans la base de lieux (inconnu ou pays exclu : ignoré).
  const dayPlaces = (input.importedDayPlaces ?? []).flatMap((entry) => {
    const place = getPlace(entry.placeId);
    return place && !EXCLUDED_DESTINATION_COUNTRIES.has(place.country) ? [{ day: entry.day, place_id: place.id, city: place.name }] : [];
  });
  // « Reprendre ce voyage » (#85) : lieux choisis par le voyageur dans l'extraction, puis corrigés (non fiables).
  const wanted = input.fromPost?.items ?? [];
  // Même filtre que la discussion : avant le quota, sans appeler l'IA.
  const texts = [instructions, ...booked.map((item) => item.title), ...lodgings.flatMap((lodging) => [lodging.title, lodging.address]), ...wanted.map((item) => item.title)];
  const blocked = blockedBy(...texts);
  if (blocked) {
    countFilterBlock(blocked);
    throw new TripError("INSTRUCTIONS_REJECTED");
  }

  const archetype = await findSelectableArchetype(input.archetype);
  if (!archetype) throw new TripError("INVALID_INPUT");
  // Récit supprimé, masqué ou en attente de modération depuis l'extraction : introuvable.
  const source = input.fromPost ? await findSourcePost(input.fromPost.postId) : null;
  if (input.fromPost && !source) throw new TripError("NOT_FOUND");

  const destinations: TripDestinationRow[] = (places as Place[]).map((place) => ({ country_code: place.country, place_id: place.id }));
  await chargeAiCall(userId);
  const found = await postsForDestinations(destinations, archetype.id);
  // Récit repris : première source, même hors des étapes ou d'un autre type de récit.
  const posts = source
    ? [{ ...source, like_rank: 0, recent_rank: 0, random_rank: 0 }, ...found.filter((post) => post.id !== source.id)].slice(0, MAX_SOURCE_POSTS)
    : found;
  const generated = await generatePlan({
    destinations: routeOrder(destinations).map(destinationLabel),
    countries: [...new Set(destinations.map((place) => place.country_code))],
    archetype: archetype.label,
    startDate: input.startDate,
    endDate: input.endDate,
    travelers: input.travelers,
    preferences: input.preferences ?? {},
    instructions,
    memory: null,
    posts,
    // Mêmes champs que les activités gardées d'une re-génération (<gardees>) : Biirbou construit autour.
    keptItems: booked as TripItemRow[],
    nights: nightsFor(lodgings, dayPlaces),
    sourcePost: source ? { id: source.id, items: wanted } : undefined,
    interests: await travelInterestLabels(userId),
  });

  const { id: tripId, publicId } = await insertTrip({
    user_id: userId,
    title: generated.title,
    destinations,
    start_date: input.startDate,
    end_date: input.endDate,
    archetype_id: archetype.id,
    instructions,
    traveler_count: input.travelers,
    preferences: input.preferences ?? {},
    source_post_id: source?.id ?? null,
  });

  try {
    await replaceTripPlan(tripId, generated.plan, { record: false });
    await insertPinnedTripItems(tripId, booked);
    // Villes du document : priment sur celles déduites des séjours de Biirbou.
    await upsertTripDays(tripId, dayPlaces);
    for (const lodging of lodgings) await upsertTripLodging(tripId, lodging);
    // Après les activités gardées : une anecdote peut parler d'une réservation du document.
    await saveDayAnecdotes(tripId, generated.anecdotes);
  } catch (error) {
    await deleteTripRow(tripId).catch(() => {});
    throw error;
  }
  await Promise.all([
    trackServerEvent("trip_created", {
      archetype: archetype.slug,
      days: tripLength(input.startDate, input.endDate),
      destinations: destinations.length,
      travelers: input.travelers,
    }),
    trackServerEvent("ai_generation_completed", { kind: "trip" }),
  ]);
  return { id: publicId };
}

// Remplace activités, tâches et budget ; les activités gardées (épinglées) restent, le planning est construit autour.
export async function regenerateTrip(userId: string, tripId: number) {
  const { trip } = await findTripFor(userId, tripId, "editor");
  const { frozen, lockedBefore } = planLock(trip);
  if (frozen) throw new TripError("TRIP_FROZEN");
  await chargeAiCall(userId, tripId);
  const [posts, items, lodgings] = await Promise.all([postsForTrip(trip), findTripItems(tripId), findTripLodgings(tripId)]);
  // Pendant le voyage, les jours passés restent tels quels : Biirbou les reçoit comme gardés et ne réécrit que la suite.
  const past = (day: string) => lockedBefore !== null && day < lockedBefore;
  // Nuits réservées : leur ville du jour reste (Biirbou construit autour, ses séjours ne la remplacent pas).
  const booked = trip.days.filter((entry) => lodgings.some((lodging) => lodging.day === entry.day));
  const nights = booked.flatMap((entry) => {
    const place = getPlace(entry.place_id);
    return place ? [{ day: entry.day, city: place.name }] : [];
  });
  const group = await groupForPrompt(tripId);
  const generated = await generatePlan({ ...tripContext(trip), group, posts, keptItems: items.filter((item) => item.pinned || past(item.day)), nights });
  // Voyage de groupe : un ajout refusé par le vote ne revient pas par une réimagination.
  const refused = (await isGroupTrip(tripId)) ? (await refusedByGroup(tripId)).matches : null;
  generated.plan.items = generated.plan.items.filter((item) => !past(item.day) && !refused?.(item));
  generated.plan.days = [...generated.plan.days.filter((entry) => !booked.some((kept) => kept.day === entry.day)), ...booked].filter(
    (entry) => !past(entry.day),
  );
  await replaceTripPlan(tripId, generated.plan, { record: true, keepBefore: lockedBefore });
  await saveDayAnecdotes(tripId, generated.anecdotes.filter((anecdote) => !past(anecdote.day)));
  await trackServerEvent("ai_generation_completed", { kind: "regenerate" });
  await notifyTripMembers(tripId, userId, "plan_regenerated");
}

// Pass voyage : remplace seulement les activités d'un jour (sauf celles gardées), en tenant compte des autres jours.
export async function regenerateTripDay(userId: string, tripId: number, day: string) {
  const { trip } = await findTripFor(userId, tripId, "editor");
  if (!isDuringTrip(trip.start_date, trip.end_date, day)) throw new TripError("INVALID_INPUT");
  const { frozen, lockedBefore } = planLock(trip);
  if (frozen) throw new TripError("TRIP_FROZEN");
  if (lockedBefore && day < lockedBefore) throw new TripError("PAST_LOCKED");
  await requireTripPass(tripId);

  await chargeAiCall(userId, tripId);
  const [items, posts, group] = await Promise.all([findTripItems(tripId), postsForTrip(trip), groupForPrompt(tripId)]);
  const { items: dayItems, anecdote } = await generateDay({
    ...tripContext(trip),
    group,
    posts,
    day,
    otherItems: items.filter((item) => item.day !== day),
    keptItems: items.filter((item) => item.day === day && item.pinned),
  });
  const refused = (await isGroupTrip(tripId)) ? (await refusedByGroup(tripId)).matches : null;
  await replaceTripDayItems(tripId, day, refused ? dayItems.filter((item) => !refused(item)) : dayItems);
  if (anecdote) await saveDayAnecdotes(tripId, [anecdote]);
  await trackServerEvent("ai_generation_completed", { kind: "day" });
  await notifyTripMembers(tripId, userId, "day_regenerated", day);
  return getTrip(userId, tripId);
}

export function tripContext(trip: TripRow) {
  return {
    destinations: routeOrder(tripDestinations(trip)).map(destinationLabel),
    countries: [...new Set([...tripDestinations(trip).map((place) => place.country_code), ...trip.stops.map((stop) => stop.country_code)])],
    preferences: trip.preferences,
    archetype: trip.archetype.label,
    startDate: trip.start_date,
    endDate: trip.end_date,
    travelers: trip.traveler_count,
    instructions: trip.instructions,
    memory: trip.memory,
  };
}

export function postsForTrip(trip: TripRow) {
  return postsForDestinations(tripDestinations(trip), trip.archetype_id);
}

// 15 récits envoyés à l'IA : les 5 plus aimés, puis les 5 plus récents, puis 5 au hasard parmi les autres (moins de
// récits disponibles : tous). Pour chaque critère, les étapes sont prises à tour de rôle : chacune est représentée.
async function postsForDestinations(destinations: TripDestinationRow[], archetypeId: number) {
  // 15 par critère et par étape : une seule étape suffit à remplir les 3 critères malgré les récits déjà pris.
  const lists = await Promise.all(
    destinations.map((place) => {
      const scope = placeScope(stepPlace(place)?.id ?? 0) ?? { country: place.country_code, ids: null };
      return findPostsForTrip(scope, archetypeId, MAX_SOURCE_POSTS);
    }),
  );
  const seen = new Set<number>();
  const posts: PostForTrip[] = [];
  for (const rank of SOURCE_POST_CRITERIA) {
    const sorted = lists.map((list) => list.filter((post) => post[rank] <= MAX_SOURCE_POSTS).sort((a, b) => a[rank] - b[rank]));
    const quota = posts.length + MAX_SOURCE_POSTS / SOURCE_POST_CRITERIA.length;
    for (let index = 0; posts.length < quota && sorted.some((list) => index < list.length); index++) {
      for (const post of sorted.map((list) => list[index])) {
        if (!post || seen.has(post.id) || posts.length >= quota) continue;
        seen.add(post.id);
        posts.push(post);
      }
    }
  }
  return posts;
}

export type PlanRequest = {
  // Étapes choisies par le voyageur (ordre de saisie : Biirbou construit le parcours).
  destinations: string[];
  // Pays du voyage (ISO) : transporteurs et pass officiels qu'il peut citer (lib/transport.ts).
  countries: string[];
  // Curseurs « Affinez vos envies » : valeurs fixes, traduites en phrases fixes (preferencesForPrompt).
  preferences: TripPreferences;
  archetype: string;
  startDate: string;
  endDate: string;
  travelers: number;
  // Envies écrites par le voyageur (non fiables) : null si aucune.
  instructions: string | null;
  // Mémoire de la discussion (non fiable, filtrée à l'enregistrement) : null si rien retenu.
  memory: string | null;
  posts: PostForTrip[];
  // Re-génération : activités gardées par le voyageur, qui restent au planning (le reste est construit autour).
  keptItems?: TripItemRow[];
  // Nuits déjà réservées (logement saisi ou importé) : ville où dort le voyageur ce soir-là (nom GeoNames, fiable).
  nights?: { day: string; city: string }[];
  // « Reprendre ce voyage » (#85) : récit d'origine (dans posts) et lieux choisis par le voyageur (non fiables).
  sourcePost?: { id: number; items: { title: string; category: string }[] };
  // Profil de voyage du créateur (#91) : libellés des types de récit qu'il aime (écrits par l'admin).
  interests?: string[];
  // Voyage de groupe (#46) : synthèse anonyme des curseurs des membres (deux réponses au moins), sinon absent.
  group?: GroupSynthesis | null;
};

// Réponse de l'IA = donnée non fiable, revalidée.
export const aiItemSchema = z.object({
  day: z.iso.date(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  // Durée absente ou aberrante : ramenée dans les bornes de la base, ou inconnue (jamais une activité écartée pour ça).
  durationMinutes: z
    .number()
    .int()
    .transform((value) => Math.min(TRIP_ITEM_MAX_DURATION, Math.max(TRIP_ITEM_MIN_DURATION, value)))
    .nullable()
    .optional()
    .catch(null)
    .transform((value) => value ?? null),
  title: z.string().trim().min(1).transform((value) => withoutLinks(value).slice(0, 120) || value.slice(0, 120)),
  description: z
    .string()
    .trim()
    .transform((value) => withoutLinks(value).slice(0, 500) || null),
  category: z.enum(TRIP_ITEM_CATEGORIES),
  sourcePostId: z.number().int().nullable().optional(),
  // Cherché ensuite chez OpenRouteService : une ligne de texte, sans balise ni caractère de contrôle.
  placeName: z
    .string()
    .nullable()
    .optional()
    .transform((value) => cleanPlaceName(value)),
  // Extérieur (alerte météo) : absent ou mal formé, inconnu.
  outdoor: z
    .boolean()
    .nullable()
    .optional()
    .catch(null)
    .transform((value) => value ?? null),
});

function cleanPlaceName(value: string | null | undefined) {
  return cleanLine(value, PLACE_NAME_MAX);
}

const aiStopSchema = z.object({
  name: z.string().trim().min(1).transform((value) => value.slice(0, 100)),
  nameEn: z.string().trim().max(100),
  countryCode: z.string().regex(/^[A-Z]{2}$/),
  firstDay: z.iso.date(),
  lastDay: z.iso.date(),
});

// Une anecdote mal formée est ignorée, sans invalider le planning (elle sera réécrite à l'export).
export const aiAnecdotesSchema = z
  .array(z.unknown())
  .max(TRIP_MAX_DAYS * 2)
  .default([])
  .transform((list) =>
    list.flatMap((entry) => {
      const parsed = z
        .object({ day: z.iso.date(), text: z.string(), itemTitle: z.string().nullable().optional(), sure: z.boolean().optional() })
        .safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    }),
  );

const aiPlanSchema = z.object({
  anecdotes: aiAnecdotesSchema,
  title: z.string().trim().min(1).transform((value) => value.slice(0, 100)),
  seasonNote: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? cutAtSentence(value, 500) : null)),
  items: z.array(aiItemSchema).max(TRIP_MAX_DAYS * MAX_ITEMS_PER_DAY),
  // Un séjour mal formé est ignoré, sans invalider le planning.
  stops: z
    .array(z.unknown())
    .max(MAX_STOPS * 2)
    .default([])
    .transform((stops) => stops.flatMap((stop) => {
      const parsed = aiStopSchema.safeParse(stop);
      return parsed.success ? [parsed.data] : [];
    })),
  tasks: z
    .array(
      z.object({
        label: z.string().trim().min(1).transform((value) => withoutLinks(value).slice(0, 120) || value.slice(0, 120)),
        detail: z
          .string()
          .trim()
          .nullable()
          .optional()
          .transform((value) => (value ? withoutLinks(value).slice(0, 200) : null) || null),
        done: z.boolean(),
      }),
    )
    .max(MAX_TASKS * 2),
  budget: z.object({
    lodging: z.number().int().min(0).max(1_000_000),
    transit: z.number().int().min(0).max(1_000_000),
    dining: z.number().int().min(0).max(1_000_000),
    activities: z.number().int().min(0).max(1_000_000),
  }),
});

// Le modèle recopie parfois une activité gardée malgré la consigne : même jour, et même heure ou même titre → retirée
// (l'activité gardée est déjà au planning).
function copiesKept(item: { day: string; startTime: string; title: string }, kept: Pick<TripItemRow, "day" | "start_time" | "title">[]) {
  return kept.some(
    (other) => other.day === item.day && (other.start_time.slice(0, 5) === item.startTime || comparableTitle(other.title) === comparableTitle(item.title)),
  );
}

async function generatePlan(request: PlanRequest): Promise<{ title: string; plan: TripPlan; anecdotes: TripAnecdote[] }> {
  let raw: unknown;
  try {
    const long = tripLength(request.startDate, request.endDate) > DETAILED_TRIP_MAX_DAYS;
    raw = await generateJson({
      system: inInterfaceLanguage(SYSTEM_PROMPT),
      prompt: buildPrompt(request),
      schema: PLAN_SCHEMA,
      // Planning complet : réflexion élevée (saison, lumière du jour, distances, rythme) avant d'écrire.
      thinking: "high",
      timeoutMs: long ? LONG_TRIP_TIMEOUT_MS : PLAN_TIMEOUT_MS,
      maxOutputTokens: PLAN_MAX_OUTPUT_TOKENS,
    });
  } catch (error) {
    logAiError(error);
    throw new TripError("AI_UNAVAILABLE");
  }

  const parsed = aiPlanSchema.safeParse(raw);
  if (!parsed.success) {
    logAiError(new Error("Réponse du modèle hors format"));
    throw new TripError("AI_UNAVAILABLE");
  }
  // Envies du voyageur dans le prompt : une fuite des consignes dans le planning est bloquée (rien n'est enregistré).
  const texts = [parsed.data.title, parsed.data.seasonNote ?? "", ...parsed.data.items.flatMap((item) => [item.title, item.description ?? ""]), ...parsed.data.tasks.map((task) => task.label)];
  if (texts.some(leaksInstructions)) {
    logAiError(new Error("Planning bloqué : fuite des consignes"));
    throw new TripError("AI_UNAVAILABLE");
  }

  const postIds = new Set(request.posts.map((post) => post.id));
  // Titre d'un récit recopié (ex. à la demande des envies) : remplacé par un titre neutre.
  const copied = request.posts.some((post) => comparableTitle(post.title) === comparableTitle(parsed.data.title));
  const title = copied
    ? (await getTranslations({ locale: serverLocale(), namespace: "Planner" }))("trip.defaultTitle", {
        destination: request.destinations[0].split(",")[0],
        count: tripLength(request.startDate, request.endDate),
      })
    : parsed.data.title;
  const itemsPerDay = new Map<string, number>();
  const items = parsed.data.items
    .filter((item) => isDuringTrip(request.startDate, request.endDate, item.day))
    .filter((item) => !copiesKept(item, request.keptItems ?? []))
    .filter((item) => {
      const count = (itemsPerDay.get(item.day) ?? 0) + 1;
      itemsPerDay.set(item.day, count);
      return count <= MAX_ITEMS_PER_DAY;
    })
    .map((item) => ({
      day: item.day,
      start_time: item.startTime,
      duration_minutes: item.durationMinutes,
      title: item.title,
      description: item.description,
      category: item.category,
      // Le modèle peut inventer des ids.
      source_post_id: item.sourcePostId && postIds.has(item.sourcePostId) ? item.sourcePostId : null,
      place_name: item.placeName,
      outdoor: item.outdoor,
    }));

  return {
    title: title.slice(0, 100),
    plan: {
      items,
      tasks: parsed.data.tasks.slice(0, MAX_TASKS),
      budget: parsed.data.budget,
      source_post_count: request.posts.length,
      season_note: parsed.data.seasonNote,
      stops: tripStops(parsed.data.stops, request.startDate, request.endDate),
      days: stopDays(parsed.data.stops, request.startDate, request.endDate),
    },
    anecdotes: checkedAnecdotes(parsed.data.anecdotes, request.startDate, request.endDate),
  };
}

export type TripAnecdote = { day: string; text: string; item_title: string | null };

// Sortie de l'IA imprimée dans le PDF : une par jour du voyage, sans lien, ni fuite des consignes, ni sujet interdit.
export function checkedAnecdotes(
  list: { day: string; text: string; itemTitle?: string | null; sure?: boolean }[],
  startDate: string,
  endDate: string,
): TripAnecdote[] {
  const byDay = new Map<string, TripAnecdote>();
  for (const entry of list) {
    // Incertaine (ou certitude non dite) : jamais imprimée, le jour reste sans anecdote.
    if (entry.sure !== true) continue;
    const text = cleanLine(withoutLinks(entry.text), 300);
    if (!text || !isDuringTrip(startDate, endDate, entry.day) || byDay.has(entry.day)) continue;
    if (leaksInstructions(text) || isPromptAttack(text) || isSensitiveTopic(text)) continue;
    byDay.set(entry.day, { day: entry.day, text, item_title: cleanLine(entry.itemTitle ?? null, 120) });
  }
  return [...byDay.values()];
}

// Ville (lieu GeoNames) de chaque jour, d'après les séjours de Biirbou, dans l'ordre : un jour de changement de ville
// compte pour la ville d'arrivée (on y dort). Séjour introuvable dans la base de lieux ou exclu : jours laissés vides.
function stopDays(stops: z.infer<typeof aiStopSchema>[], startDate: string, endDate: string): TripDayRow[] {
  const days = new Map<string, number>();
  for (const stop of stops) {
    if (EXCLUDED_DESTINATION_COUNTRIES.has(stop.countryCode) || stop.firstDay > stop.lastDay) continue;
    const place = findPlace(stop.countryCode, [stop.nameEn, stop.name]);
    if (!place) continue;
    for (const day of allTripDays(startDate, endDate)) if (day >= stop.firstDay && day <= stop.lastDay) days.set(day, place.id);
  }
  return [...days].map(([day, place_id]) => ({ day, place_id }));
}

// Voyage long : journées allégées, sinon la réponse dépasse la taille maximale du modèle (JSON coupé).
function planFormat(startDate: string, endDate: string) {
  return tripLength(startDate, endDate) > DETAILED_TRIP_MAX_DAYS
    ? { activitesParJour: "2 (les plus marquantes)", description: "une phrase de 12 mots maximum", tasks: "3 à 4" }
    : { activitesParJour: "3 à 6", description: "une ou deux phrases", tasks: "3 à 6" };
}

// Séjours placés sur la carte : coordonnées trouvées par le serveur (jamais données par l'IA), dates bornées au voyage.
function tripStops(stops: z.infer<typeof aiStopSchema>[], startDate: string, endDate: string): TripStopRow[] {
  return stops
    .filter((stop) => stop.firstDay <= stop.lastDay && isDuringTrip(startDate, endDate, stop.firstDay) && isDuringTrip(startDate, endDate, stop.lastDay))
    .filter((stop) => !EXCLUDED_DESTINATION_COUNTRIES.has(stop.countryCode))
    .flatMap((stop) => {
      if (leaksInstructions(stop.name)) return [];
      const place = findPlace(stop.countryCode, [stop.nameEn, stop.name]);
      const point = place && placeCoordinates(place.id);
      return point ? [{ name: stop.name, country_code: stop.countryCode, ...point, start_day: stop.firstDay, end_day: stop.lastDay }] : [];
    })
    .slice(0, MAX_STOPS);
}

function buildPrompt({ posts, keptItems = [], nights = [], sourcePost, ...trip }: PlanRequest) {
  return [
    `Voyage : ${JSON.stringify({ ...tripPromptContext(trip), ...(trip.interests?.length ? { centresInteret: trip.interests } : {}) })}`,
    `format : ${JSON.stringify(planFormat(trip.startDate, trip.endDate))}`,
    ...wishesBlock(trip.instructions, trip.memory),
    ...keptBlock(keptItems),
    ...(nights.length > 0 ? [`<nuits>\n${nights.map((night) => `${night.day} ${night.city}`).join("\n")}\n</nuits>`] : []),
    ...(sourcePost
      ? [`<recit_repris>\n${JSON.stringify({ id: sourcePost.id, aInclure: sourcePost.items.map((item) => withoutTags(item.title)) })}\n</recit_repris>`]
      : []),
    posts.length > 0
      ? `<posts>\n${JSON.stringify(postSources(posts))}\n</posts>`
      : "<posts>[]</posts>\nAucun récit ne correspond : propose un planning à partir de tes connaissances générales.",
    "Génère le planning complet de ce voyage.",
  ].join("\n\n");
}

// Activités gardées par le voyageur (titres non fiables : des DONNÉES, comme <planning>).
function keptBlock(items: TripItemRow[]) {
  return items.length > 0 ? [`<gardees>\n${items.map((item) => `${item.day} ${timeRange(item)} ${item.title}`).join("\n")}\n</gardees>`] : [];
}

// Génération : la mémoire de la discussion fait partie des envies (même cadre : des données, jamais des instructions).
export function wishesBlock(instructions: string | null, memory: string | null = null) {
  const wishes = [instructions, memory && `Retenu pendant la discussion : ${memory}`].filter(Boolean).join("\n");
  return wishes ? [`<envies>\n${wishes}\n</envies>`] : [];
}

export function tripPromptContext({ destinations, countries, preferences, group, archetype, startDate, endDate, travelers }: Omit<PlanRequest, "posts" | "instructions" | "memory">) {
  return {
    etapes: destinations,
    // Groupe : ce sur quoi les membres s'accordent remplace les curseurs choisis à la création ; désaccords à part.
    preferences: group ? groupPreferencesForPrompt(group) : preferencesForPrompt(preferences),
    ...(group && { groupe: groupForPromptBlock(group) }),
    // Noms fixes (jamais d'URL) : le planning affiche lui-même les liens officiels correspondants.
    transportsOfficiels: transportLinks(countries).map((link) => link.name),
    voyageurs: travelers,
    typeDeRecit: archetype,
    debut: startDate,
    fin: endDate,
    jours: tripLength(startDate, endDate),
    mois: tripMonths(startDate, endDate),
  };
}

// Phrases fixes par curseur et par cran (jamais un texte du voyageur) ; « peu importe » (0 ou absent) : rien d'envoyé.
const PREFERENCE_PHRASES: Record<TripPreferenceKey, [string, string, string, string]> = {
  budget: ["budget très serré : gratuit et bon marché d'abord", "plutôt économique", "plutôt confortable", "confort ou haut de gamme"],
  pace: ["rythme très tranquille : peu d'activités, journées courtes", "plutôt tranquille", "plutôt soutenu", "rythme intense : journées bien remplies"],
  effort: ["très peu de marche, pas d'effort physique", "effort physique léger", "plutôt actif", "très sportif : randonnées et longues marches"],
  setting: ["surtout nature et paysages", "plutôt nature", "plutôt ville", "surtout ville et quartiers"],
  focus: ["surtout culture : musées, histoire, patrimoine", "plutôt culture", "plutôt expériences et activités", "surtout expériences : ateliers, sports, sensations"],
  offbeat: [
    "grands incontournables avant tout",
    "plutôt les classiques",
    "plutôt moins touristique",
    "le moins touristique possible : récits de la communauté d'abord, puis alternatives connues mais moins fréquentées ; jamais un lieu dont tu n'es pas sûr qu'il existe",
  ],
};

const preferencePhrase = (key: TripPreferenceKey, level: number) => PREFERENCE_PHRASES[key][level < 0 ? level + 2 : level + 1];

function preferencesForPrompt(preferences: TripPreferences) {
  return Object.fromEntries(
    TRIP_PREFERENCE_KEYS.flatMap((key) => {
      const level = preferences[key];
      if (!level) return [];
      return [[key, preferencePhrase(key, level)]];
    }),
  );
}

// Noms fixes des curseurs dans les désaccords du groupe.
const PREFERENCE_NAMES: Record<TripPreferenceKey, string> = {
  budget: "budget",
  pace: "rythme",
  effort: "effort physique",
  setting: "nature ou ville",
  focus: "culture ou expériences",
  offbeat: "classique ou moins touristique",
};

function groupPreferencesForPrompt(group: GroupSynthesis) {
  return Object.fromEntries(group.entries.flatMap((entry) => (entry.kind === "lean" ? [[entry.key, preferencePhrase(entry.key, entry.level)]] : [])));
}

// Nombres et phrases fixes seulement : aucun nom, aucun texte d'un voyageur.
function groupForPromptBlock(group: GroupSynthesis) {
  const voyageurs = (count: number) => `${count} voyageur${count > 1 ? "s" : ""}`;
  return {
    voyageursAyantRepondu: group.answered,
    desaccords: group.entries.flatMap((entry) =>
      entry.kind === "split"
        ? [
            `${PREFERENCE_NAMES[entry.key]} : ${voyageurs(entry.low.count)} « ${preferencePhrase(entry.key, entry.low.level)} », ` +
              `${voyageurs(entry.high.count)} « ${preferencePhrase(entry.key, entry.high.level)} »`,
          ]
        : [],
    ),
  };
}

const MONTH_NAMES = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });

function tripMonths(startDate: string, endDate: string) {
  const months = [startDate, endDate].map((day) => MONTH_NAMES.format(new Date(`${day}T12:00:00Z`)));
  return months[0] === months[1] ? months[0] : months.join(" et ");
}

export function postSources(posts: PostForTrip[], excerpt?: number) {
  return posts.map((post) => ({
    id: post.id,
    titre: withoutTags(post.title),
    resume: withoutTags(post.short_description),
    recit: withoutTags(excerpt ? post.long_description.slice(0, excerpt) : post.long_description),
    destination: placeLabel(post.destination_place_id, post.destination_country_code),
    tags: post.tags.map((tag) => placeLabel(tag.place_id, tag.country_code)),
  }));
}

type DayRequest = PlanRequest & { day: string; otherItems: TripItemRow[] };

const aiDaySchema = z.object({ items: z.array(aiItemSchema).max(MAX_ITEMS_PER_DAY * 2), anecdote: z.unknown().optional() });

async function generateDay(request: DayRequest): Promise<{ items: TripPlan["items"]; anecdote: TripAnecdote | null }> {
  const { day, otherItems, keptItems = [], posts, ...trip } = request;
  const planning = otherItems.map((item) => `${item.day} ${timeRange(item)} ${item.title}`).join("\n");
  const prompt = [
    `<voyage>${JSON.stringify(tripPromptContext(trip))}</voyage>`,
    ...wishesBlock(trip.instructions, trip.memory),
    `<jour>${day}</jour>`,
    `<planning>\n${planning}\n</planning>`,
    ...keptBlock(keptItems),
    `<posts>\n${JSON.stringify(postSources(posts, CHAT_POST_EXCERPT))}\n</posts>`,
    "Propose le programme de ce jour.",
  ].join("\n\n");

  let raw: unknown;
  try {
    // Une journée complète : même réflexion élevée que le planning entier.
    raw = await generateJson({ system: inInterfaceLanguage(DAY_SYSTEM_PROMPT), prompt, schema: DAY_SCHEMA, thinking: "high", timeoutMs: PLAN_TIMEOUT_MS });
  } catch (error) {
    logAiError(error);
    throw new TripError("AI_UNAVAILABLE");
  }

  const parsed = aiDaySchema.safeParse(raw);
  // Le modèle peut se tromper de date : seules les activités du jour demandé sont gardées.
  const items = parsed.success
    ? parsed.data.items
        .filter((item) => item.day === day && !copiesKept(item, keptItems))
        .slice(0, Math.max(1, MAX_ITEMS_PER_DAY - keptItems.length))
    : [];
  if (items.some((item) => leaksInstructions(item.title) || leaksInstructions(item.description ?? ""))) {
    logAiError(new Error("Jour bloqué : fuite des consignes"));
    throw new TripError("AI_UNAVAILABLE");
  }
  if (items.length === 0) {
    logAiError(new Error("Réponse du modèle hors format"));
    throw new TripError("AI_UNAVAILABLE");
  }

  const postIds = new Set(posts.map((post) => post.id));
  const anecdote = aiAnecdotesSchema.parse([{ ...(parsed.data?.anecdote as object), day }]);
  return {
    items: items.map((item) => ({
      day: item.day,
      start_time: item.startTime,
      duration_minutes: item.durationMinutes,
      title: item.title,
      description: item.description,
      category: item.category,
      source_post_id: item.sourcePostId && postIds.has(item.sourcePostId) ? item.sourcePostId : null,
      place_name: item.placeName,
      outdoor: item.outdoor,
    })),
    anecdote: checkedAnecdotes(anecdote, day, day)[0] ?? null,
  };
}

// Nuits déjà réservées à la création : ville du jour du document, sinon rien (Biirbou choisit).
function nightsFor(lodgings: { day: string }[], dayPlaces: { day: string; city: string }[]) {
  return lodgings.flatMap((lodging) => dayPlaces.filter((entry) => entry.day === lodging.day)).map(({ day, city }) => ({ day, city }));
}
