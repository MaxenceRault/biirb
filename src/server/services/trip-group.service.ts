import "server-only";
import { type TripPreferences } from "@/schemas/trip.schema";
import { deleteSuggestionVote, upsertMemberPreferences } from "@/server/repositories/trip-group.repository";
import { findTripFor, getTrip, TripError } from "@/server/services/trip.service";
import { getTripMessages, voteFor } from "@/server/services/trip-chat.service";

// Préférences du membre connecté (#44), lecteur compris : les curseurs seulement (valeurs fixes, jamais de texte ni de
// donnée de santé). Biirbou n'en reçoit qu'une synthèse anonyme (groupForPrompt).
export async function setMyTripPreferences(userId: string, tripId: number, preferences: TripPreferences) {
  await findTripFor(userId, tripId, "viewer");
  await upsertMemberPreferences(tripId, userId, preferences);
  return getTrip(userId, tripId);
}

// Voix d'un membre sur une proposition en attente, lecteur compris ; null : voix retirée. Dans un voyage de groupe, le
// vote décide : la proposition s'applique (ou est refusée) dès qu'un camp ne peut plus perdre, sinon à la fin du vote.
export async function voteOnSuggestion(userId: string, tripId: number, suggestionId: number, vote: boolean | null) {
  const { trip } = await findTripFor(userId, tripId, "viewer");
  if (vote === null) await deleteSuggestionVote(tripId, suggestionId, userId);
  else if (!(await voteFor(userId, tripId, trip, suggestionId, vote))) throw new TripError("NOT_FOUND");
  return getTripMessages(userId, tripId);
}
