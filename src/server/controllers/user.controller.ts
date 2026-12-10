import "server-only";
import { connection } from "next/server";
import { getConfig } from "@/server/config";
import { getUserIdFromRequest } from "@/server/jwt";
import { clientIp, isRateLimited } from "@/server/rateLimit";
import {
  changeMyPassword,
  deleteMyAccount,
  exportMyData,
  getAccountDeletionPreview,
  getMyBadges,
  getMyProfile,
  getPublicProfile,
  ProfileError,
  setMyAvatar,
  setMyBadge,
  setMyLocale,
  signOutEverywhere,
  updateMyProfile,
  updateMySettings,
} from "@/server/services/user.service";
import { changePasswordSchema } from "@/schemas/auth.schema";
import {
  deleteAccountSchema,
  displayedBadgeSchema,
  PROFILE_IMAGE_MAX_BYTES,
  profileImageSchema,
  updateProfileSchema,
  userLocaleSchema,
  usernameParamSchema,
  userSettingsSchema,
} from "@/schemas/user.schema";
import { travelProfileSchema } from "@/schemas/travel-profile.schema";
import { getForYouPosts, getTravelProfile, isOnboardingDone, saveTravelProfile, skipOnboarding, TravelProfileError } from "@/server/services/travel-profile.service";
import { logError } from "@/server/logger";

// GET /api/v1/users/me
export async function getMeController(request: Request) {
  // Jamais pré-calculé au build (cacheComponents).
  await connection();
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  try {
    return Response.json(await getMyProfile(userId));
  } catch (error) {
    return handleError(error);
  }
}

// GET /api/v1/users/me/badge : badges débloqués, badge affiché, progression.
export async function getMyBadgesController(request: Request) {
  await connection();
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  try {
    return Response.json(await getMyBadges(userId));
  } catch (error) {
    return handleError(error);
  }
}

// PUT /api/v1/users/me/badge { badge } : choisir le badge affiché (même limite que la modification du profil).
export async function setMyBadgeController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  const { max, windowMs } = getConfig().rateLimits.profileUpdate;
  if (isRateLimited(`users:update:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

  const body = displayedBadgeSchema.safeParse(await readJson(request));
  if (!body.success) return errorResponse(400, "INVALID_INPUT");

  try {
    return Response.json(await setMyBadge(userId, body.data.badge));
  } catch (error) {
    return handleError(error);
  }
}

// PUT /api/v1/users/me/locale { locale } : langue de l'interface, gardée pour ce que le serveur envoie sans page ouverte.
export async function setMyLocaleController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  const { max, windowMs } = getConfig().rateLimits.profileUpdate;
  if (isRateLimited(`users:update:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

  const body = userLocaleSchema.safeParse(await readJson(request));
  if (!body.success) return errorResponse(400, "INVALID_INPUT");

  try {
    await setMyLocale(userId, body.data.locale);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}

// GET /api/v1/users/{pseudo} : profil public (sans compte). Profil privé → identité seule.
export async function getPublicProfileController(request: Request, { params }: RouteContext<"/api/v1/users/[username]">) {
  // Jamais pré-calculé au build : les réglages de confidentialité peuvent changer à tout moment.
  await connection();
  const { max, windowMs } = getConfig().rateLimits.profileView;
  if (isRateLimited(`users:view:${clientIp(request)}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

  const username = usernameParamSchema.safeParse((await params).username);
  if (!username.success) return errorResponse(400, "INVALID_INPUT");

  try {
    return Response.json(await getPublicProfile(username.data));
  } catch (error) {
    // Pseudo inconnu ou compte banni : 404, sans distinguer les deux cas.
    if (error instanceof ProfileError && error.code === "NOT_FOUND") return errorResponse(404, "NOT_FOUND");
    return handleError(error);
  }
}

// PATCH /api/v1/users/me
export async function updateMeController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  const { max, windowMs } = getConfig().rateLimits.profileUpdate;
  if (isRateLimited(`users:update:${userId}`, max, windowMs)) {
    return errorResponse(429, "TOO_MANY_REQUESTS");
  }

  const body = updateProfileSchema.safeParse(await readJson(request));
  if (!body.success) return errorResponse(400, "INVALID_INPUT");

  try {
    return Response.json({ user: await updateMyProfile(userId, body.data) });
  } catch (error) {
    return handleError(error);
  }
}

// PATCH /api/v1/users/me/settings : onglet Paramètres (confidentialité, inspiration de Biirbou)
export async function updateSettingsController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  const { max, windowMs } = getConfig().rateLimits.profileUpdate;
  if (isRateLimited(`users:settings:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

  const body = userSettingsSchema.safeParse(await readJson(request));
  if (!body.success) return errorResponse(400, "INVALID_INPUT");

  try {
    return Response.json({ user: await updateMySettings(userId, body.data) });
  } catch (error) {
    return handleError(error);
  }
}

// PUT /api/v1/users/me/password : nouveau mot de passe, toutes les sessions révoquées (204)
export async function changePasswordController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  // Comme le login : un mot de passe ne se teste pas en boucle.
  const { max, windowMs } = getConfig().rateLimits.login;
  if (isRateLimited(`users:password:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

  const body = changePasswordSchema.safeParse(await readJson(request));
  if (!body.success) return errorResponse(400, "INVALID_INPUT");

  try {
    await changeMyPassword(userId, body.data.currentPassword, body.data.newPassword);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}

// DELETE /api/v1/users/me/sessions : « Me déconnecter partout » (204)
export async function signOutEverywhereController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  try {
    await signOutEverywhere(userId);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}

// GET /api/v1/users/me/export : « Télécharger mes données » (fichier JSON)
export async function exportMyDataController(request: Request) {
  // Jamais pré-calculé au build (cacheComponents).
  await connection();
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  const { max, windowMs } = getConfig().rateLimits.dataExport;
  if (isRateLimited(`users:export:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

  try {
    const data = await exportMyData(userId);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="biirb-${data.exportedAt.slice(0, 10)}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return handleError(error);
  }
}

// GET /api/v1/users/me/deletion : ce que la suppression du compte ferait aux voyages (#112)
export async function accountDeletionPreviewController(request: Request) {
  await connection();
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  try {
    return Response.json(await getAccountDeletionPreview(userId));
  } catch (error) {
    return handleError(error);
  }
}

// DELETE /api/v1/users/me { password } (#112). Sessions supprimées avec le compte : le cookie de refresh ne sert plus.
export async function deleteMeController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  // Comme le login : un mot de passe ne se teste pas en boucle.
  const { max, windowMs } = getConfig().rateLimits.login;
  if (isRateLimited(`users:delete:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

  const body = deleteAccountSchema.safeParse(await readJson(request));
  if (!body.success) return errorResponse(400, "INVALID_INPUT");

  try {
    await deleteMyAccount(userId, body.data.password);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}

// Marge pour l'enveloppe multipart.
const MAX_IMAGE_BODY_BYTES = PROFILE_IMAGE_MAX_BYTES + 64 * 1024;

// PUT (multipart, champ « image ») / DELETE /api/v1/users/me/avatar
export function avatarController(upload: boolean) {
  return async (request: Request) => {
    const userId = await getUserIdFromRequest(request);
    if (!userId) return errorResponse(401, "UNAUTHORIZED");

    const { max, windowMs } = getConfig().rateLimits.profileUpdate;
    if (isRateLimited(`profile:image:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

    let image: File | null = null;
    if (upload) {
      const contentLength = Number(request.headers.get("content-length"));
      if (!contentLength) return errorResponse(411, "LENGTH_REQUIRED");
      if (contentLength > MAX_IMAGE_BODY_BYTES) return errorResponse(413, "PAYLOAD_TOO_LARGE");

      const form = await request.formData().catch(() => null);
      const body = profileImageSchema.safeParse(form ? Object.fromEntries(form) : null);
      if (!body.success) return errorResponse(400, "INVALID_INPUT");
      image = body.data.image;
    }

    try {
      return Response.json({ user: await setMyAvatar(userId, image) });
    } catch (error) {
      return handleError(error);
    }
  };
}

// GET /api/v1/users/me/travel-profile : envies de voyage (null : jamais enregistrées) et types de récit proposés.
export async function getTravelProfileController(request: Request) {
  await connection();
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  try {
    return Response.json(await getTravelProfile(userId));
  } catch (error) {
    return handleError(error);
  }
}

// PUT /api/v1/users/me/travel-profile { interests, placeIds, style } : tout facultatif ; termine le parcours d'accueil.
export async function saveTravelProfileController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");

  const { max, windowMs } = getConfig().rateLimits.profileUpdate;
  if (isRateLimited(`users:update:${userId}`, max, windowMs)) return errorResponse(429, "TOO_MANY_REQUESTS");

  const body = travelProfileSchema.safeParse(await readJson(request));
  if (!body.success) return errorResponse(400, "INVALID_INPUT");

  try {
    return Response.json({ profile: await saveTravelProfile(userId, body.data) });
  } catch (error) {
    return handleError(error);
  }
}

// GET /api/v1/users/me/onboarding → { done } : parcours d'accueil fait ou passé (proposé après la connexion sinon).
export async function getOnboardingController(request: Request) {
  await connection();
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  try {
    return Response.json({ done: await isOnboardingDone(userId) });
  } catch (error) {
    return handleError(error);
  }
}

// POST /api/v1/users/me/onboarding → 204 : « Passer » le parcours d'accueil.
export async function skipOnboardingController(request: Request) {
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  try {
    await skipOnboarding(userId);
    return new Response(null, { status: 204 });
  } catch (error) {
    return handleError(error);
  }
}

// GET /api/v1/users/me/for-you : récits choisis d'après le profil de voyage.
export async function getForYouController(request: Request) {
  await connection();
  const userId = await getUserIdFromRequest(request);
  if (!userId) return errorResponse(401, "UNAUTHORIZED");
  try {
    return Response.json(await getForYouPosts(userId));
  } catch (error) {
    return handleError(error);
  }
}

function readJson(request: Request) {
  return request.json().catch(() => null);
}

function errorResponse(status: number, code: string) {
  return Response.json({ error: code }, { status });
}

function handleError(error: unknown) {
  if (error instanceof TravelProfileError) return errorResponse(400, error.code);
  if (error instanceof ProfileError) {
    if (error.code === "USERNAME_TAKEN") return errorResponse(409, "USERNAME_TAKEN");
    if (error.code === "INVALID_INPUT") return errorResponse(400, "INVALID_INPUT");
    if (error.code === "BADGE_LOCKED") return errorResponse(403, "BADGE_LOCKED");
    if (error.code === "INVALID_CREDENTIALS") return errorResponse(403, "INVALID_CREDENTIALS");
    if (error.code === "ADMIN_ACCOUNT") return errorResponse(403, "ADMIN_ACCOUNT");
    if (error.code === "CREATOR_REQUIRED") return errorResponse(403, "CREATOR_REQUIRED");
    if (error.code === "CONTENT_REJECTED") return errorResponse(422, "CONTENT_REJECTED");
    return errorResponse(401, "UNAUTHORIZED");
  }

  logError("users", error);
  return errorResponse(500, "INTERNAL_ERROR");
}
