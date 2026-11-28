import "server-only";
import { findTripById, findTripItems } from "@/server/repositories/trip.repository";
import { reopenTripJournal as reopenTripJournalRow, saveTripJournal as saveTripJournalRow } from "@/server/repositories/trip-journal.repository";
import { requireTripRole } from "@/server/services/trip-access.service";
import { cleanLine, isPromptAttack, leaksInstructions } from "@/server/aiGuard";
import { planLock, TripError } from "@/server/services/trip.service";
import type { TripJournalInput } from "@/schemas/trip.schema";

// Carnet de voyage (après le voyage) : chaque membre, lecteur compris, note ce qu'il n'a pas fait et ce qu'il a fait en
// plus. Le programme commun ne change pas : il est figé dès le lendemain de la fin du voyage.
export async function saveTripJournal(userId: string, tripId: number, input: TripJournalInput) {
  await requireTripRole(userId, tripId, "viewer");
  const [trip, items] = await Promise.all([findTripById(tripId), findTripItems(tripId)]);
  if (!trip) throw new TripError("NOT_FOUND");
  if (!planLock(trip, items).frozen) throw new TripError("TRIP_NOT_OVER");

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
  if (!(await reopenTripJournalRow(tripId, userId))) throw new TripError("JOURNAL_LOCKED");
}
