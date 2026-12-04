import "server-only";
import { findTripById, findTripItems } from "@/server/repositories/trip.repository";
import {
  findLatestTripFeedback,
  reopenTripJournal as reopenTripJournalRow,
  saveTripFeedback as saveTripFeedbackRow,
  saveTripStory as saveTripStoryRow,
  saveTripJournal as saveTripJournalRow,
} from "@/server/repositories/trip-journal.repository";
import { requireTripRole } from "@/server/services/trip-access.service";
import { cleanLine, isPromptAttack, leaksInstructions } from "@/server/aiGuard";
import { planLock, TripError } from "@/server/services/trip.service";
import { TRIP_PREFERENCE_KEYS, type TripFeedback, type TripJournalInput, type TripPreferences, type TripStoryInput } from "@/schemas/trip.schema";

// Carnet de voyage (après le voyage) : chaque membre, lecteur compris, note ce qu'il n'a pas fait et ce qu'il a fait en
// plus. Le programme commun ne change pas : il est figé dès le lendemain de la fin du voyage.
export async function saveTripJournal(userId: string, tripId: number, input: TripJournalInput) {
  await requireTripRole(userId, tripId, "viewer");
  const [trip, items] = await Promise.all([findTripById(tripId), findTripItems(tripId)]);
  if (!trip) throw new TripError("NOT_FOUND");
  const lock = planLock(trip, items);
  if (!lock.frozen) throw new TripError("TRIP_NOT_OVER");
  if (!lock.afterOpen) throw new TripError("AFTER_TRIP_CLOSED");

  // Activités de CE voyage seulement ; ajouts dans ses dates, textes relus plus tard par Biirbou (récit) : filtrés.
  const ids = new Set(items.map((item) => item.id));
  const skipped = [...new Set(input.skipped)].filter((id) => ids.has(id));
  const added = input.added.map((entry) => {
    const title = cleanLine(entry.title, 120);
    if (!title || isPromptAttack(title) || leaksInstructions(title)) throw new TripError("INSTRUCTIONS_REJECTED");
    if (entry.day < trip.start_date || entry.day > trip.end_date) throw new TripError("INVALID_INPUT");
    return { day: entry.day, time: entry.time, title, category: entry.category };
  });
  if (!(await saveTripJournalRow(tripId, userId, { skipped, added }, input.finalize))) throw new TripError("JOURNAL_LOCKED");
}

export async function reopenTripJournal(userId: string, tripId: number) {
  await requireTripRole(userId, tripId, "viewer");
  const trip = await findTripById(tripId);
  if (!trip) throw new TripError("NOT_FOUND");
  if (!planLock(trip).afterOpen) throw new TripError("AFTER_TRIP_CLOSED");
  if (!(await reopenTripJournalRow(tripId, userId))) throw new TripError("JOURNAL_LOCKED");
}

// Retour pour Biirbou : chaque membre, lecteur compris, pendant l'après-voyage (fin + 30 jours).
export async function saveTripFeedback(userId: string, tripId: number, answers: TripFeedback) {
  await requireTripRole(userId, tripId, "viewer");
  const trip = await findTripById(tripId);
  if (!trip) throw new TripError("NOT_FOUND");
  const lock = planLock(trip);
  if (!lock.frozen) throw new TripError("TRIP_NOT_OVER");
  if (!lock.afterOpen) throw new TripError("AFTER_TRIP_CLOSED");
  await saveTripFeedbackRow(tripId, userId, { pace: answers.pace, liked: [...new Set(answers.liked)], change: [...new Set(answers.change)] });
}

// Curseurs proposés pour le prochain voyage : ceux du voyage commenté, corrigés par le retour (un cran par réponse).
const FEEDBACK_SHIFTS: Record<string, Partial<Record<(typeof TRIP_PREFERENCE_KEYS)[number], number>>> = {
  tooSlow: { pace: 1 },
  tooBusy: { pace: -1 },
  culture: { focus: -1 },
  experiences: { focus: 1 },
  nature: { setting: -1 },
  city: { setting: 1 },
  offbeat: { offbeat: 1 },
  classics: { offbeat: -1 },
  lessWalking: { effort: -1 },
  moreActive: { effort: 1 },
  cheaper: { budget: -1 },
  comfier: { budget: 1 },
};

export async function suggestedPreferences(userId: string): Promise<{ preferences: TripPreferences; fromTrip: string } | null> {
  const latest = await findLatestTripFeedback(userId);
  if (!latest) return null;
  const preferences: TripPreferences = { ...latest.preferences };
  const answers = [latest.answers.pace, ...latest.answers.liked, ...latest.answers.change].filter((answer) => answer !== null);
  for (const answer of answers) {
    for (const [key, shift] of Object.entries(FEEDBACK_SHIFTS[answer] ?? {}) as [keyof TripPreferences, number][]) {
      preferences[key] = Math.max(-2, Math.min(2, (preferences[key] ?? 0) + shift));
    }
  }
  // 0 = « peu importe » : curseur laissé au milieu, comme s'il n'avait pas été touché.
  for (const key of TRIP_PREFERENCE_KEYS) if (preferences[key] === 0) delete preferences[key];
  return { preferences, fromTrip: latest.title };
}

// « Raconter mon voyage » : moments forts (activités de CE voyage, une fois chacune), avis et message filtrés comme les
// ajouts du carnet (relus par Biirbou pour le premier jet). Pendant l'après-voyage seulement.
export async function saveTripStory(userId: string, tripId: number, input: TripStoryInput) {
  await requireTripRole(userId, tripId, "viewer");
  const [trip, items] = await Promise.all([findTripById(tripId), findTripItems(tripId)]);
  if (!trip) throw new TripError("NOT_FOUND");
  const lock = planLock(trip, items);
  if (!lock.frozen) throw new TripError("TRIP_NOT_OVER");
  if (!lock.afterOpen) throw new TripError("AFTER_TRIP_CLOSED");

  const ids = new Set(items.map((item) => item.id));
  const seen = new Set<number>();
  const highlights = input.highlights
    .filter(({ itemId }) => ids.has(itemId) && !seen.has(itemId) && seen.add(itemId))
    .map(({ itemId, rating, opinion }) => ({ itemId, rating, opinion: safeText(opinion, 140) }));
  await saveTripStoryRow(tripId, userId, { highlights, message: safeText(input.message, 500) || null, layout: input.layout });
}

// Texte du voyageur sur une ligne, sans balise ; une tentative d'injection est refusée (jamais enregistrée).
function safeText(value: string, max: number) {
  if (!value.trim()) return "";
  const text = cleanLine(value, max);
  if (!text || isPromptAttack(text) || leaksInstructions(text)) throw new TripError("INSTRUCTIONS_REJECTED");
  return text;
}
