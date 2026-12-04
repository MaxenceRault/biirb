import "server-only";
import type { Archetype, FeedPost } from "@/lib/posts";
import type { TravelProfileInput } from "@/schemas/travel-profile.schema";
import type { TripPreferences } from "@/schemas/trip.schema";
import { findActiveArchetypes } from "@/server/repositories/archetype.repository";
import { findOnboardingDone, findTravelProfile, markOnboardingDone, upsertTravelProfile } from "@/server/repositories/travel-profile.repository";
import { getPlace, type Place } from "@/server/services/location.service";
import { getRecommendedPosts } from "@/server/services/post.service";

export class TravelProfileError extends Error {
  constructor(public readonly code: "INVALID_INPUT") {
    super(code);
  }
}

// Parcours d'accueil (#91) : ce que le voyageur aime, tout facultatif.
export type TravelProfile = { interests: Archetype[]; places: Place[]; style: TripPreferences };

// profile null : envies jamais enregistrées ; archetypes : choix possibles, dans la langue de la requête.
export async function getTravelProfile(userId: string): Promise<{ profile: TravelProfile | null; archetypes: Archetype[] }> {
  const [row, archetypes] = await Promise.all([findTravelProfile(userId), findActiveArchetypes()]);
  return {
    profile: row && {
      interests: row.interests.map(({ slug, label }) => ({ slug, label })),
      // Lieu retiré de la base de lieux depuis : ignoré.
      places: row.place_ids.flatMap((id) => getPlace(id) ?? []),
      style: row.style,
    },
    archetypes: archetypes.map(({ slug, label }) => ({ slug, label })),
  };
}

// Enregistrer ses envies termine le parcours d'accueil (users.onboarding_done).
export async function saveTravelProfile(userId: string, input: TravelProfileInput): Promise<TravelProfile> {
  const active = new Map((await findActiveArchetypes()).map((archetype) => [archetype.slug, archetype.id]));
  const slugs = [...new Set(input.interests)];
  const archetypeIds = slugs.flatMap((slug) => active.get(slug) ?? []);
  const placeIds = [...new Set(input.placeIds)].flatMap((id) => getPlace(id)?.id ?? []);
  if (archetypeIds.length !== slugs.length || placeIds.length !== new Set(input.placeIds).size) throw new TravelProfileError("INVALID_INPUT");

  await upsertTravelProfile(userId, { archetype_ids: archetypeIds, place_ids: placeIds, style: input.style });
  const { profile } = await getTravelProfile(userId);
  if (!profile) throw new Error("Profil de voyage introuvable après enregistrement");
  return profile;
}

// Parcours d'accueil fait ou passé : plus proposé après la connexion, toujours rejouable depuis le profil.
export async function isOnboardingDone(userId: string): Promise<boolean> {
  return (await findOnboardingDone(userId)) ?? false;
}

// « Passer » : le parcours n'est plus proposé, sans rien enregistrer (des envies déjà saisies restent).
export async function skipOnboarding(userId: string) {
  await markOnboardingDone(userId);
}

// « Pour vous » : rien sans envies, ou envies sans destination ni centre d'intérêt ; onboardingDone false : invitation au parcours.
export async function getForYouPosts(userId: string): Promise<{ posts: FeedPost[]; onboardingDone: boolean }> {
  const [row, onboardingDone] = await Promise.all([findTravelProfile(userId), isOnboardingDone(userId)]);
  if (!row) return { posts: [], onboardingDone };
  const posts = await getRecommendedPosts(userId, { placeIds: row.place_ids, archetypeIds: row.interests.map(({ id }) => id) });
  return { posts, onboardingDone };
}

// Génération d'un voyage : centres d'intérêt du voyageur (libellés des types de récit, écrits par l'admin).
export async function travelInterestLabels(userId: string): Promise<string[]> {
  return (await findTravelProfile(userId))?.interests.map(({ label }) => label) ?? [];
}
