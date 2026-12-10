import "server-only";
import { getConfig } from "@/server/config";
import { getUserIdFromRequest } from "@/server/jwt";
import { clientIp, isRateLimited } from "@/server/rateLimit";
import { logError } from "@/server/logger";
import { postIdSchema } from "@/schemas/post.schema";
import { countPostView, CreatorError, getMyCreatorStats, requestCreatorStatus } from "@/server/services/creator.service";

// Une vue par appareil (IP, jamais enregistrée) et par récit sur 24 h : recharger la page ne gonfle pas le compteur.
const VIEW_DEDUPE_MS = 24 * 60 * 60 * 1000;

// POST /api/v1/posts/{id}/view : public (sans compte). Toujours 204 : rien n'est dit du récit (masqué, inconnu).
export async function recordPostViewController(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const postId = postIdSchema.safeParse((await params).id);
  if (!postId.success) return errorResponse(400, "INVALID_INPUT");
  const ip = clientIp(request);
  const { max, windowMs } = getConfig().rateLimits.postView;
  if (isRateLimited(`posts:views:${ip}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");
  if (isRateLimited(`posts:view:${ip}:${postId.data}`, 1, VIEW_DEDUPE_MS)) return new Response(null, { status: 204 });
  try {
    // Lecteur connecté : sa propre vue (auteur) n'est pas comptée ; token absent ou invalide : visiteur.
    await countPostView(postId.data, await getUserIdFromRequest(request));
    return new Response(null, { status: 204 });
  } catch (error) {
    logError("post-views", error);
    return errorResponse(500, "INTERNAL_ERROR");
  }
}

// GET /api/v1/users/me/stats : vues de mes récits (créateur seulement)
export async function getMyStatsController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  try {
    return Response.json(await getMyCreatorStats(userId));
  } catch (error) {
    if (error instanceof CreatorError) return errorResponse(403, error.code);
    logError("creator-stats", error);
    return errorResponse(500, "INTERNAL_ERROR");
  }
}

// POST /api/v1/users/me/creator-request : demande du statut créateur (dès 5 récits visibles), validée par un admin
export async function requestCreatorController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  const { max, windowMs } = getConfig().rateLimits.profileUpdate;
  if (isRateLimited(`users:creator:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");
  try {
    return Response.json(await requestCreatorStatus(userId), { status: 201 });
  } catch (error) {
    if (error instanceof CreatorError) return errorResponse(error.code === "NOT_ELIGIBLE" ? 403 : 409, error.code);
    logError("creator-request", error);
    return errorResponse(500, "INTERNAL_ERROR");
  }
}

function errorResponse(status: number, code: string) {
  return Response.json({ error: code }, { status });
}
