import "server-only";
import { connection } from "next/server";
import { getConfig } from "@/server/config";
import { getUserIdFromRequest } from "@/server/jwt";
import { logError } from "@/server/logger";
import { isRateLimited } from "@/server/rateLimit";
import { getMyTripPasses, startWalletPassCheckout, TripPassError } from "@/server/services/trip-pass.service";
import { walletPassCheckoutSchema } from "@/schemas/trip.schema";

// GET /api/v1/users/me/trip-passes (Bearer) → { wallet, single, pack } : « mes pass » et les offres.
export async function getMyTripPassesController(request: Request) {
  await connection();
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  try {
    return Response.json(await getMyTripPasses(userId), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return internalError(error);
  }
}

// POST /api/v1/users/me/trip-passes/checkout (Bearer) : commande d'un pass seul ou d'un lot, avant le paiement sur Buy Me a Coffee.
export async function startWalletPassCheckoutController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  // Sans les deux cases cochées : pas de lien de paiement.
  const body = walletPassCheckoutSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return errorResponse(400, "INVALID_INPUT");
  const { max, windowMs } = getConfig().rateLimits.tripExport;
  if (isRateLimited(`users:pass-checkout:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

  try {
    return Response.json(await startWalletPassCheckout(userId, body.data.product));
  } catch (error) {
    if (error instanceof TripPassError && error.code === "PASS_UNAVAILABLE") return errorResponse(503, "PASS_UNAVAILABLE");
    return internalError(error);
  }
}

function errorResponse(status: number, code: string) {
  return Response.json({ error: code }, { status });
}

function internalError(error: unknown) {
  logError("trip-pass", error);
  return errorResponse(500, "INTERNAL_ERROR");
}
