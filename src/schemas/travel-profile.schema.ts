import { z } from "zod";
import { archetypeSlugSchema } from "@/schemas/archetype.schema";
import { tripPreferencesSchema } from "@/schemas/trip.schema";

// Mêmes limites que la table user_travel_profile (db/migrations).
export const TRAVEL_PROFILE_MAX_INTERESTS = 20;
export const TRAVEL_PROFILE_MAX_PLACES = 5;

// Parcours d'accueil (#91) : tout est facultatif (listes vides, aucun curseur = « Passer »).
export const travelProfileSchema = z.strictObject({
  // Types de récit qui intéressent le voyageur (actifs, vérifiés par le serveur).
  interests: z.array(archetypeSlugSchema).max(TRAVEL_PROFILE_MAX_INTERESTS),
  // Destinations préférées : lieux GeoNames (vérifiés par le serveur).
  placeIds: z.array(z.number().int().positive().max(2_147_483_647)).max(TRAVEL_PROFILE_MAX_PLACES),
  // Style de voyage : mêmes curseurs que la création d'un voyage.
  style: tripPreferencesSchema,
});
export type TravelProfileInput = z.infer<typeof travelProfileSchema>;
