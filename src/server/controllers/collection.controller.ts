import "server-only";
import { getConfig } from "@/server/config";
import { getUserIdFromRequest } from "@/server/jwt";
import { isRateLimited } from "@/server/rateLimit";
import { logError } from "@/server/logger";
import { collectionIdSchema, collectionsQuerySchema, createCollectionSchema } from "@/schemas/collection.schema";
import { postIdSchema } from "@/schemas/post.schema";
import {
  CollectionError,
  createCollection,
  deleteCollection,
  listCollections,
  setPostInCollection,
} from "@/server/services/collection.service";

type Context = { params: Promise<Record<string, string>> };

// GET /api/v1/users/me/collections?postId= : mes collections (privées), cochées si elles contiennent ce récit
export async function listCollectionsController(request: Request) {
  return withUser(request, false, async (userId) => {
    const query = collectionsQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!query.success) return errorResponse(400, "INVALID_INPUT");
    return Response.json(await listCollections(userId, query.data.postId ?? null));
  });
}

// POST /api/v1/users/me/collections?postId= : nouvelle collection
export async function createCollectionController(request: Request) {
  return withUser(request, true, async (userId) => {
    const query = collectionsQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    const body = createCollectionSchema.safeParse(await request.json().catch(() => null));
    if (!query.success || !body.success) return errorResponse(400, "INVALID_INPUT");
    return Response.json(await createCollection(userId, body.data.name, query.data.postId ?? null), { status: 201 });
  });
}

// DELETE /api/v1/users/me/collections/{id} : supprime la collection, les récits restent enregistrés
export async function deleteCollectionController(request: Request, { params }: Context) {
  return withUser(request, true, async (userId) => {
    const id = collectionIdSchema.safeParse((await params).id);
    if (!id.success) return errorResponse(400, "INVALID_INPUT");
    return Response.json(await deleteCollection(userId, id.data));
  });
}

// PUT / DELETE /api/v1/users/me/collections/{id}/posts/{postId} : ranger (et enregistrer) ou retirer un récit
export function collectionPostController(inside: boolean) {
  return async (request: Request, { params }: Context) =>
    withUser(request, true, async (userId) => {
      const routeParams = await params;
      const id = collectionIdSchema.safeParse(routeParams.id);
      const postId = postIdSchema.safeParse(routeParams.postId);
      if (!id.success || !postId.success) return errorResponse(400, "INVALID_INPUT");
      return Response.json(await setPostInCollection(userId, id.data, postId.data, inside));
    });
}

// write : modification, limitée comme les likes et enregistrements.
async function withUser(request: Request, write: boolean, handler: (userId: string) => Promise<Response>) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  if (write) {
    const { max, windowMs } = getConfig().rateLimits.postReact;
    if (isRateLimited(`collections:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");
  }
  try {
    return await handler(userId);
  } catch (error) {
    if (error instanceof CollectionError) {
      return errorResponse(error.code === "NOT_FOUND" ? 404 : 409, error.code);
    }
    logError("collections", error);
    return errorResponse(500, "INTERNAL_ERROR");
  }
}

function errorResponse(status: number, code: string) {
  return Response.json({ error: code }, { status });
}
