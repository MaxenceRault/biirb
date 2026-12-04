import "server-only";
import { CREATOR_MIN_STORIES } from "@/lib/creator";
import { countVisiblePostsByAuthor, findTopCountriesByAuthor } from "@/server/repositories/post.repository";
import { findAuthorViews, recordPostView } from "@/server/repositories/post-view.repository";

// Statut créateur : calculé à chaque lecture (5 récits visibles ou plus), jamais accordé à la main ; un créateur qui
// repasse sous le seuil garde sa biographie et ses liens, mais ils ne sont plus montrés.
export async function creatorStatus(userId: string) {
  const stories = await countVisiblePostsByAuthor(userId);
  return { creator: stories >= CREATOR_MIN_STORIES, stories };
}

// Destinations favorites affichées sur le profil public d'un créateur : ses 3 pays les plus racontés.
export async function favoriteCountries(userId: string) {
  return (await findTopCountriesByAuthor(userId, 3)).map((row) => row.country_code);
}

// Vue d'un récit (un compteur par jour, sans IP ni identifiant). viewerId : la vue de l'auteur ne compte pas.
export async function countPostView(postId: number, viewerId: string | null) {
  await recordPostView(postId, viewerId);
}

export class CreatorError extends Error {
  constructor(public readonly code: "CREATOR_REQUIRED") {
    super(code);
  }
}

// Statistiques de consultation, réservées au créateur lui-même.
export async function getMyCreatorStats(userId: string) {
  const { creator } = await creatorStatus(userId);
  if (!creator) throw new CreatorError("CREATOR_REQUIRED");
  const stories = await findAuthorViews(userId, 100);
  return {
    views30d: stories.reduce((sum, story) => sum + story.views_30d, 0),
    viewsTotal: stories.reduce((sum, story) => sum + story.views_total, 0),
    stories: stories.slice(0, 10),
  };
}
