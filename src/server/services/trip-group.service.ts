import "server-only";
import { type TripPreferences } from "@/schemas/trip.schema";
import { deleteSuggestionVote, upsertMemberPreferences, upsertSuggestionVote } from "@/server/repositories/trip-group.repository";
import { findTripFor, getTrip, TripError } from "@/server/services/trip.service";
import { getTripMessages } from "@/server/services/trip-chat.service";

// Préférences du membre connecté (#44), lecteur compris : les curseurs seulement (valeurs fixes, jamais de texte ni de
// donnée de santé). Biirbou n'en reçoit qu'une synthèse anonyme (groupForPrompt).
export async function setMyTripPreferences(userId: string, tripId: number, preferences: TripPreferences) {
  await findTripFor(userId, tripId, "viewer");
  await upsertMemberPreferences(tripId, userId, preferences);
  return getTrip(userId, tripId);
}

// Voix consultative sur une proposition en attente (#47), lecteur compris ; null : voix retirée. Rien ne s'applique tout
// seul : un éditeur ou le propriétaire accepte ou refuse, comme sans vote.
export async function voteOnSuggestion(userId: string, tripId: number, suggestionId: number, vote: boolean | null) {
  await findTripFor(userId, tripId, "viewer");
  if (vote === null) await deleteSuggestionVote(tripId, suggestionId, userId);
  else if (!(await upsertSuggestionVote(tripId, suggestionId, userId, vote))) throw new TripError("NOT_FOUND");
  return getTripMessages(userId, tripId);
}
