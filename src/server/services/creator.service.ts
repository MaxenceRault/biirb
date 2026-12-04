import "server-only";
import { CREATOR_MIN_STORIES } from "@/lib/creator";
import { countVisiblePostsByAuthor, findTopCountriesByAuthor } from "@/server/repositories/post.repository";
import { findAuthorViews, recordPostView } from "@/server/repositories/post-view.repository";
import { CreatorRequestPendingError, findCreatorState, insertCreatorRequest } from "@/server/repositories/creator.repository";

export class CreatorError extends Error {
  constructor(public readonly code: "CREATOR_REQUIRED" | "NOT_ELIGIBLE" | "REQUEST_PENDING" | "ALREADY_CREATOR") {
    super(code);
  }
}

// Statut créateur : demandé par le contributeur dès 5 récits visibles (eligible), accordé par un admin, puis gardé même
// sous 5 récits (un admin peut le retirer). request : dernière demande (pending, approved, rejected) ou null.
export async function creatorStatus(userId: string) {
  const [stories, state] = await Promise.all([countVisiblePostsByAuthor(userId), findCreatorState(userId)]);
  return { creator: state.creator, stories, eligible: stories >= CREATOR_MIN_STORIES, request: state.request };
}

// Demande du statut : jamais pour un créateur, avant 5 récits visibles, ni en double.
export async function requestCreatorStatus(userId: string) {
  const status = await creatorStatus(userId);
  if (status.creator) throw new CreatorError("ALREADY_CREATOR");
  if (!status.eligible) throw new CreatorError("NOT_ELIGIBLE");
  try {
    await insertCreatorRequest(userId);
  } catch (error) {
    if (error instanceof CreatorRequestPendingError) throw new CreatorError("REQUEST_PENDING");
    throw error;
  }
  return { ...status, request: "pending" as const, min: CREATOR_MIN_STORIES };
}

// Destinations favorites affichées sur le profil public d'un créateur : ses 3 pays les plus racontés.
export async function favoriteCountries(userId: string) {
  return (await findTopCountriesByAuthor(userId, 3)).map((row) => row.country_code);
}

// Vue d'un récit (un compteur par jour, sans IP ni identifiant). viewerId : la vue de l'auteur ne compte pas.
export async function countPostView(postId: number, viewerId: string | null) {
  await recordPostView(postId, viewerId);
}

// Statistiques de consultation, réservées au créateur lui-même.
export async function getMyCreatorStats(userId: string) {
  if (!(await findCreatorState(userId)).creator) throw new CreatorError("CREATOR_REQUIRED");
  const stories = await findAuthorViews(userId, 100);
  return {
    views30d: stories.reduce((sum, story) => sum + story.views_30d, 0),
    viewsTotal: stories.reduce((sum, story) => sum + story.views_total, 0),
    stories: stories.slice(0, 10),
  };
}
