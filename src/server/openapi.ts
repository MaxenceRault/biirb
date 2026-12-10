import { FEED_SORTS } from "@/lib/posts";
import "server-only";
import { z } from "zod";
import { changePasswordSchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "@/schemas/auth.schema";
import { createInviteLinkSchema, inviteMemberSchema, joinTripSchema, updateMemberSchema } from "@/schemas/trip-share.schema";
import {
  expenseSchema,
  participantSchema,
  paymentTaskSchema,
  settlementSchema,
  tripCurrencySchema,
  updatePaymentTaskSchema,
} from "@/schemas/trip-expense.schema";
import { createCollectionSchema } from "@/schemas/collection.schema";
import {
  answerTripSuggestionSchema,
  suggestionVoteSchema,
  tripPreferencesSchema,
  createTripItemSchema,
  createTripSchema,
  createTripTaskSchema,
  sendTripMessageSchema,
  TRIP_PDF_TEMPLATES,
  tripPassCheckoutSchema,
  walletPassCheckoutSchema,
  updateTripItemSchema,
  updateTripSchema,
  tripItemNoteSchema,
  tripJournalSchema,
  tripFeedbackSchema,
  tripStorySchema,
  tripLodgingSchema,
  tripFromPostSchema,
  updateTripTaskSchema,
} from "@/schemas/trip.schema";
import { createPostSchema, FEED_MAX_LIMIT, reportPostSchema, updatePostSchema } from "@/schemas/post.schema";
import {
  adminCloseReportsSchema,
  adminCreateBannedWordSchema,
  adminCreateCampaignSchema,
  adminCreatorDecisionSchema,
  adminGiftWalletPassesSchema,
  adminGrantTripPassSchema,
  adminUpdatePostSchema,
  adminUpdateSettingsSchema,
  adminUpdateUserSchema,
} from "@/schemas/admin.schema";
import { createArchetypeSchema, updateArchetypeSchema } from "@/schemas/archetype.schema";
import { createCommentSchema } from "@/schemas/comment.schema";
import { adminUpdateTicketSchema, createTicketSchema, TICKET_MAX_ASSIGNEES, TICKET_STATUSES } from "@/schemas/ticket.schema";
import { createDevTicketSchema, updateDevTicketSchema } from "@/schemas/dev-ticket.schema";
import { deleteAccountSchema, displayedBadgeSchema, profileImageSchema, updateProfileSchema, userLocaleSchema, userSettingsSchema } from "@/schemas/user.schema";
import { travelProfileSchema } from "@/schemas/travel-profile.schema";
import { USER_ROLES } from "@/lib/roles";
import {
  NOTIFICATION_KINDS,
  NOTIFICATION_LIST_LIMIT,
  pushSubscriptionSchema,
  pushUnsubscribeSchema,
  tripNotificationSettingsSchema,
} from "@/schemas/notification.schema";

// Générés depuis les schémas Zod des controllers : la doc suit la validation.
function requestBody(schema: z.ZodType) {
  // OpenAPI 3.0 : le moteur 3.1 de Swagger UI casse une fois compilé par Turbopack.
  const jsonSchema: Record<string, unknown> = z.toJSONSchema(schema, { io: "input", target: "openapi-3.0" });
  delete jsonSchema.$schema;
  return { required: true, content: { "application/json": { schema: jsonSchema } } };
}

function multipartBody(schema: z.ZodType) {
  const jsonSchema: Record<string, unknown> = z.toJSONSchema(schema, { io: "input", target: "openapi-3.0" });
  delete jsonSchema.$schema;
  return { required: true, content: { "multipart/form-data": { schema: jsonSchema } } };
}

const publicUser = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    username: { type: "string" },
    display_name: { type: "string" },
    avatar_url: { type: "string", nullable: true },
    avatar_seed: { type: "string", nullable: true },
    avatar_background_color: { type: "string", nullable: true, description: "Couleur de fond du blobatar (#rrggbb, palette fixe)" },
  },
  required: ["id", "username", "display_name", "avatar_url", "avatar_seed"],
};

const profileUser = {
  ...publicUser,
  properties: {
    ...publicUser.properties,
    location: { type: "string", nullable: true },
    created_at: { type: "string", format: "date-time" },
    is_private: { type: "boolean", description: "Profil privé : les visiteurs ne voient que l'identité" },
    show_saved: { type: "boolean", description: "Onglet « Enregistrés » visible des visiteurs" },
    ai_inspiration: { type: "boolean", description: "Récits utilisés par Biirbou pour les voyages des autres et « Reprendre ce voyage » (#114) ; false supprime les extractions gardées" },
  },
  required: [...publicUser.required, "location", "created_at", "is_private", "show_saved", "ai_inspiration"],
};

const postSummary = {
  type: "object",
  properties: {
    id: { type: "integer" },
    slug: { type: "string", description: "URL du récit : /post/{slug}" },
    title: { type: "string" },
    photo_url: { type: "string" },
    photo_alt: { type: "string" },
    destination_country_code: { type: "string", example: "JP" },
    destination_place_id: { type: "integer", description: "Numéro GeoNames du lieu" },
    start_date: { type: "string", format: "date" },
    created_at: { type: "string", format: "date-time" },
    is_hidden: { type: "boolean", description: "Masqué par l'auteur : absent du feed public" },
  },
};

const feedPost = {
  type: "object",
  properties: {
    id: { type: "integer" },
    slug: { type: "string", example: "okinawa-et-ile-zamami", description: "URL du récit : /post/{slug}" },
    title: { type: "string" },
    shortDescription: { type: "string" },
    location: { type: "string", nullable: true, description: "Ville, sinon région ; null pour un pays entier" },
    countryCode: { type: "string", example: "JP" },
    archetype: {
      type: "object",
      description: "Type de récit (géré depuis l'admin)",
      properties: { slug: { type: "string", example: "culinary_heritage" }, label: { type: "string", example: "Patrimoine culinaire" } },
    },
    photoUrl: { type: "string" },
    photoAlt: { type: "string" },
    createdAt: { type: "string", format: "date-time" },
    likeCount: { type: "integer", minimum: 0, description: "Nombre de likes (visible par tous)" },
    author: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        username: { type: "string" },
        displayName: { type: "string" },
        avatarUrl: { type: "string", nullable: true },
        avatarSeed: { type: "string", nullable: true },
      },
    },
  },
};

const authResult = {
  type: "object",
  properties: {
    token: {
      type: "string",
      description: "JWT HS256, durée JWT_EXPIRES_IN (1 h par défaut). À envoyer dans « Authorization: Bearer <token> ».",
    },
    user: publicUser,
  },
};

const REFRESH_COOKIE_DOC =
  "Le refresh token n'est jamais dans le corps : il est posé dans le cookie `brb_refresh` (HttpOnly, SameSite=Strict, " +
  "Secure en production, Path=/api/v1/auth), illisible par le JavaScript. JWT signé avec JWT_REFRESH_SECRET, à usage unique " +
  "(REFRESH_TOKEN_REMEMBER_DAYS avec remember, 30 jours par défaut ; REFRESH_TOKEN_SESSION_HOURS sinon, 24 h par défaut). " +
  "Sans remember (et à l'inscription), cookie de session sans Max-Age, effacé à la fermeture du navigateur.";

function error(description: string, codes: string[]) {
  return {
    description,
    content: {
      "application/json": {
        schema: { type: "object", properties: { error: { type: "string", enum: codes } } },
      },
    },
  };
}

function json(description: string, schema: object) {
  return { description, content: { "application/json": { schema } } };
}

const invalidInput = error("Champ manquant, mal typé ou inconnu (Zod .strict())", ["INVALID_INPUT"]);
const unauthorized = error("Token absent, invalide, falsifié ou expiré", ["UNAUTHORIZED"]);
const tooManyRequests = error("Trop de requêtes : limite atteinte (réglable par variables RATE_LIMIT_*, voir .env.example)", [
  "TOO_MANY_REQUESTS",
]);
const notFound = error("Post introuvable ou appartenant à un autre utilisateur", ["NOT_FOUND"]);
const internalError = error("Erreur serveur (détail uniquement dans les logs serveur)", ["INTERNAL_ERROR"]);

const adminForbidden = error("Token valide mais pas administrateur (rôle relu en base à chaque requête), ou compte banni", ["FORBIDDEN"]);
const adminConflict = error("Action refusée : son propre compte, un autre admin (à rétrograder d'abord) ou nom déjà pris", [
  "CANNOT_TARGET_SELF",
  "TARGET_IS_ADMIN",
  "ARCHETYPE_TAKEN",
]);

function adminRoute(
  summary: string,
  options: { body?: z.ZodType; ok?: object; params?: { name: string; schema: object }[]; query?: object[]; description?: string; conflict?: boolean },
) {
  return {
    tags: ["Administration"],
    summary,
    ...(options.description ? { description: options.description } : {}),
    security: [{ bearerAuth: [] }],
    parameters: [
      ...(options.params ?? []).map(({ name, schema }) => ({ name, in: "path", required: true, schema })),
      ...(options.query ?? []),
    ],
    ...(options.body ? { requestBody: requestBody(options.body) } : {}),
    responses: {
      ...(options.ok ?? { 200: json("OK", { type: "object" }) }),
      400: invalidInput,
      401: unauthorized,
      403: adminForbidden,
      404: error("Élément introuvable", ["NOT_FOUND"]),
      ...(options.conflict ? { 409: adminConflict } : {}),
      429: tooManyRequests,
      500: internalError,
    },
  };
}
const userIdParam = { name: "id", schema: { type: "string", format: "uuid" } };
const numericIdParam = (name: string) => ({ name, schema: { type: "integer", minimum: 1 } });
const searchQuery = [
  { name: "q", in: "query", schema: { type: "string", minLength: 1, maxLength: 60 } },
  { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 }, description: "50 lignes par page" },
];
const noContent = { 204: { description: "Fait" } };

const tripDetail = {
  type: "object",
  properties: {
    trip: { type: "object", description: "Voyage (destination, dates, archetype, budget, source_post_count, generated_at, version : à renvoyer dans If-Match ; source_post : récit repris, null sinon)" },
    items: { type: "array", items: { type: "object" }, description: "Activités, triées par jour et heure (version : à renvoyer dans If-Match)" },
    tasks: { type: "array", items: { type: "object" }, description: "Checklist de préparation" },
    role: { type: "string", enum: ["owner", "editor", "viewer"] },
    pass: {
      type: "object",
      description: "Pass voyage : actif, en vente, prix ; wallet : pass du lecteur pas encore activés (nombre, date limite la plus proche)",
      properties: {
        active: { type: "boolean" },
        available: { type: "boolean" },
        priceEur: { type: "number", nullable: true },
        packAvailable: { type: "boolean", description: "Lot de pass en vente (page « Mes pass voyage »)" },
        wallet: {
          type: "object",
          properties: { count: { type: "integer" }, nextExpiry: { type: "string", format: "date-time", nullable: true } },
        },
      },
    },
    lock: {
      type: "object",
      description: "today : jour du voyage sur place (serveur) ; frozen : terminé depuis la veille, programme figé (409 TRIP_FROZEN sur toute modification) ; afterOpen : après-voyage (carnet) modifiable jusqu'à afterUntil inclus (fin + 30 jours), ensuite 409 AFTER_TRIP_CLOSED",
      properties: { today: { type: "string", format: "date" }, frozen: { type: "boolean" }, afterUntil: { type: "string", format: "date" }, afterOpen: { type: "boolean" } },
    },
    journal: { type: "object", nullable: true, description: "Carnet du lecteur : skipped, added, finalized_at, reopen_until" },
    undo: {
      type: "object",
      nullable: true,
      description: "Dernier changement de Biirbou annulable (POST /trips/{id}/undo) ; null : rien, délai de 24 h passé, planning modifié depuis, ou lecteur",
      properties: { kind: { type: "string", enum: ["suggestion", "regenerate", "regenerate_day"] }, created_at: { type: "string", format: "date-time" } },
    },
    live: {
      type: "object",
      nullable: true,
      description: "Voyage en cours (bouton « Que faire maintenant ? ») : jour local à la destination ; null avant, après, ou lecteur",
      properties: { day: { type: "string", format: "date" }, dayNumber: { type: "integer" } },
    },
    aiQuota: {
      type: "object",
      description: "Requêtes IA du jour de l'utilisateur sur ce voyage (limit null : illimité, admin ; plafond plus haut avec le pass)",
      properties: { used: { type: "integer" }, limit: { type: "integer", nullable: true } },
    },
    mapsUrls: { type: "object", nullable: true, description: "Pass voyage : lien Google Maps de l'itinéraire de chaque jour (clé AAAA-MM-JJ)" },
  },
};
const tripFull = error("Voyage complet : 10 voyageurs maximum (propriétaire, membres, participants sans compte)", ["TRIP_FULL"]);
const exportRateLimited = error("Trop d'exports ou de commandes (RATE_LIMIT_TRIP_EXPORT_*, par utilisateur)", ["TOO_MANY_REQUESTS"]);
const passRequired = error("Fonction du pass voyage : le voyage n'a pas de pass actif", ["PASS_REQUIRED"]);
const tripNotFound = error("Voyage (ou élément) introuvable, ou appartenant à un autre utilisateur", ["NOT_FOUND"]);
const tripMessages = {
  type: "object",
  properties: {
    messages: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "integer" },
          role: { type: "string", enum: ["user", "assistant"] },
          content: { type: "string" },
          off_topic: { type: "boolean" },
          created_at: { type: "string", format: "date-time" },
          suggestions: {
            type: "array",
            items: { type: "object", properties: { status: { type: "string", enum: ["pending", "accepted", "rejected"] } } },
          },
          disruption: {
            type: "object",
            nullable: true,
            description:
              "Réponse de Biirbou : imprévu repéré (null : aucun), revérifié par le serveur. impacted : activités touchées " +
              "telles qu'elles étaient (item_id null : supprimée depuis).",
            properties: {
              summary: { type: "string" },
              duration: { type: "string", nullable: true },
              days: { type: "array", items: { type: "string", format: "date" } },
              impacted: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    item_id: { type: "integer", nullable: true },
                    day: { type: "string", format: "date" },
                    start_time: { type: "string" },
                    title: { type: "string" },
                    reason: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    },
    hasMore: { type: "boolean", description: "Des messages plus anciens existent (GET ?before=<id du premier message>)" },
  },
};
const aiUnavailable = error("L'IA n'a pas répondu ou a renvoyé un format invalide", ["AI_UNAVAILABLE"]);
const aiRateLimited = error("Trop d'appels à l'IA : 20 maximum par utilisateur et par heure", ["TOO_MANY_REQUESTS"]);
const idParam = (name: string) => ({ name, in: "path", required: true, schema: { type: "integer", minimum: 1 } });
const tripIdParam = { name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" }, description: "Identifiant public du voyage" };
const uuidParam = (name: string) => ({ name, in: "path", required: true, schema: { type: "string", format: "uuid" } });
const tripSharing = json("Membres et invitations", { type: "object", properties: { role: { type: "string", enum: ["owner", "editor", "viewer"] }, members: { type: "array", items: { type: "object" } }, invitations: { type: "array", items: { type: "object" } } } });
const tripLedger = json("Registre des dépenses à jour", {
  type: "object",
  description:
    "role, currency, me, participants, expenses (montant d'origine, taux figé, montant converti, parts), total, " +
    "spentByCategory, budget, balances, settlements, paymentTasks",
});

// Ajoute des paramètres de requête (?…) à une route déjà décrite.
function withQuery<T extends { parameters: object[] }>(route: T, query: object[]): T {
  return { ...route, parameters: [...route.parameters, ...query] };
}

// Verrouillage optimiste : version lue (champ version du voyage ou de l'activité), entre guillemets.
const ifMatchHeader = {
  name: "If-Match",
  in: "header",
  required: false,
  schema: { type: "string", pattern: '^"[1-9][0-9]{0,8}"$', example: '"3"' },
  description: "Version lue par le client. Absente : la dernière écriture gagne. Périmée : 412 CONFLICT, rien n'est modifié.",
};
const tripNotificationSettings = json("Réglages du membre pour ce voyage", {
  type: "object",
  properties: {
    push: { type: "boolean" },
    email: { type: "boolean" },
    pushPublicKey: { type: "string", nullable: true },
    emailAvailable: { type: "boolean" },
  },
});
const versionConflict = error("Modifié par un autre membre depuis la version envoyée dans If-Match", ["CONFLICT"]);

function tripRoute(
  summary: string,
  options: { params?: string[]; body?: z.ZodType; ok?: object; ai?: boolean; description?: string; versioned?: boolean },
) {
  return {
    tags: ["Voyages"],
    summary,
    ...(options.description ? { description: options.description } : {}),
    security: [{ bearerAuth: [] }],
    // {id} d'un voyage : son identifiant public (UUID) ; les autres ids (activité, invitation…) sont des entiers.
    parameters: [
      ...(options.params ?? ["id"]).map((name) => (name === "id" ? tripIdParam : idParam(name))),
      ...(options.versioned ? [ifMatchHeader] : []),
    ],
    ...(options.body ? { requestBody: requestBody(options.body) } : {}),
    responses: {
      400: invalidInput,
      401: unauthorized,
      404: tripNotFound,
      ...(options.ai ? { 429: aiRateLimited, 503: aiUnavailable } : {}),
      ...(options.versioned ? { 412: versionConflict } : {}),
      500: internalError,
      // En dernier : peut remplacer une réponse par défaut.
      ...(options.ok ?? { 200: json("Voyage à jour", tripDetail) }),
    },
  };
}

function profileImagePaths(label: string, description: string) {
  const responses = {
    200: json("Profil à jour", { type: "object", properties: { user: profileUser } }),
    401: unauthorized,
    429: tooManyRequests,
    500: internalError,
  };
  return {
    put: {
      tags: ["Utilisateurs"],
      summary: `${label} : envoyer une image`,
      description: `${description} Type réel vérifié (JPEG, PNG, WebP), 3 Mo maximum. L'ancienne image est supprimée.`,
      security: [{ bearerAuth: [] }],
      requestBody: multipartBody(profileImageSchema),
      responses: {
        ...responses,
        400: invalidInput,
        411: error("En-tête Content-Length absent", ["LENGTH_REQUIRED"]),
        413: error("Image trop lourde", ["PAYLOAD_TOO_LARGE"]),
      },
    },
    delete: {
      tags: ["Utilisateurs"],
      summary: `${label} : retirer l'image`,
      security: [{ bearerAuth: [] }],
      responses,
    },
  };
}

const reactions = {
  type: "object",
  properties: {
    likeCount: { type: "integer", minimum: 0 },
    liked: { type: "boolean", description: "Le post est aimé par l'utilisateur connecté" },
    saved: { type: "boolean", description: "Le post est dans ses voyages enregistrés" },
  },
};
const postIdParameter = { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } };
const reactionNotFound = error("Post introuvable ou masqué", ["NOT_FOUND"]);

function reactionPaths(kind: "like" | "save", label: string) {
  const responses = {
    200: json("État des réactions après l'opération", reactions),
    400: invalidInput,
    401: unauthorized,
    404: reactionNotFound,
    429: tooManyRequests,
    500: internalError,
  };
  return {
    parameters: [postIdParameter],
    put: {
      tags: ["Réactions"],
      summary: `${label} un post`,
      description: "Idempotent : sans effet si c'est déjà fait.",
      security: [{ bearerAuth: [] }],
      responses,
    },
    delete: {
      tags: ["Réactions"],
      summary: `Retirer le ${kind === "like" ? "like" : "enregistrement"} d'un post`,
      description: "Idempotent : sans effet s'il n'y en avait pas.",
      security: [{ bearerAuth: [] }],
      responses,
    },
  };
}

export function buildOpenApiDocument() {
  return {
    openapi: "3.0.3",
    info: {
      title: "Biirb API",
      version: "1.0.0",
      description:
        "API de Biirb. Pour les routes protégées : se connecter via /auth/login, " +
        "copier le token, puis cliquer sur « Authorize ».",
    },
    servers: [{ url: "/api/v1" }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
    },
    tags: [
      { name: "Auth", description: "Inscription et connexion" },
      { name: "Utilisateurs", description: "Profil de l'utilisateur connecté" },
      { name: "Voyages", description: "Planificateur : voyages générés par l'IA (Gemini) à partir des posts, puis modifiables" },
      { name: "Posts", description: "Feed public, création, masquage et suppression de récits" },
      { name: "Lieux", description: "Recherche de lieux (GeoNames, CC BY 4.0) : pays, régions, îles, villes de 5 000 habitants ou plus" },
      { name: "Réactions", description: "Likes et voyages enregistrés" },
      { name: "Mécène", description: "Rôle mécène obtenu par un don sur Buy Me a Coffee" },
      { name: "Support", description: "Tickets de support : création et suivi par l'utilisateur" },
      { name: "Administration", description: "Réservé au rôle admin : modération, rôles, types de récit, réglages de l'IA, journal" },
    ],
    paths: {
      "/auth/register": {
        post: {
          tags: ["Auth"],
          summary: "Créer un compte",
          requestBody: requestBody(registerSchema),
          responses: {
            201: json("Compte créé, utilisateur connecté (refresh token dans le cookie brb_refresh)", authResult),
            400: invalidInput,
            409: error("Email déjà utilisé", ["EMAIL_TAKEN"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/auth/login": {
        post: {
          tags: ["Auth"],
          summary: "Se connecter",
          description:
            "`remember` fixe la durée du refresh token (30 jours, sinon 24 h) et le stockage côté navigateur. " +
            "L'access token dure toujours 1 h. Connexion réussie : cookie `brb_device` (HttpOnly, SameSite=Strict, " +
            "Path=/api/v1/auth/login, LOGIN_DEVICE_DAYS) ; avec lui, cet appareil a son propre compteur au lieu de la limite par email. " +
            "En-tête Origin obligatoire et identique au site (CSRF).",
          requestBody: requestBody(loginSchema),
          responses: {
            200: json("Connecté (refresh token dans le cookie brb_refresh)", authResult),
            400: invalidInput,
            401: error("Email ou mot de passe incorrect (message volontairement identique)", ["INVALID_CREDENTIALS"]),
            403: error("Compte banni (après un mot de passe correct), ou origine absente ou différente du site", ["ACCOUNT_BANNED", "FORBIDDEN"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/auth/refresh": {
        post: {
          tags: ["Auth"],
          summary: "Renouveler l'access token",
          description:
            "Sans corps : le refresh token est lu dans le cookie `brb_refresh`. Rotation : nouvel access token dans la réponse, " +
            "nouveau refresh token dans le cookie, l'ancien devient invalide (le réutiliser révoque toute la session). " +
            "En-tête Origin obligatoire et identique au site (CSRF). " + REFRESH_COOKIE_DOC,
          responses: {
            200: json("Nouvel access token (refresh token renouvelé dans le cookie)", authResult),
            401: error("Cookie absent, refresh token inconnu, expiré, révoqué ou déjà utilisé (cookie effacé)", ["INVALID_REFRESH_TOKEN"]),
            403: error("Origine absente ou différente du site", ["FORBIDDEN"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/auth/logout": {
        post: {
          tags: ["Auth"],
          summary: "Se déconnecter",
          description:
            "Sans corps : révoque toute la session liée au cookie `brb_refresh` et efface le cookie. " +
            "Répond 204 même sans cookie ou si le token est inconnu. En-tête Origin obligatoire et identique au site (CSRF).",
          responses: {
            204: { description: "Session révoquée, cookie effacé" },
            403: error("Origine absente ou différente du site", ["FORBIDDEN"]),
            500: internalError,
          },
        },
      },
      "/auth/forgot-password": {
        post: {
          tags: ["Auth"],
          summary: "Mot de passe oublié : envoyer un lien par email",
          description:
            "Répond 202 que le compte existe ou non, en au moins 2 s (ne révèle pas les comptes). Lien à usage unique, " +
            "valable PASSWORD_RESET_TTL_MINUTES, construit avec APP_URL (jamais l'en-tête Host) : /login?view=reset#token=…",
          requestBody: requestBody(forgotPasswordSchema),
          responses: {
            202: { description: "Demande prise en compte" },
            400: invalidInput,
            429: tooManyRequests,
            503: error("Envoi d'emails non configuré", ["MAIL_UNAVAILABLE"]),
            500: internalError,
          },
        },
      },
      "/auth/reset-password": {
        post: {
          tags: ["Auth"],
          summary: "Choisir un nouveau mot de passe avec le code du lien",
          description: "Code à usage unique (43 caractères base64url). Succès : mot de passe changé (bcrypt), toutes les sessions révoquées.",
          requestBody: requestBody(resetPasswordSchema),
          responses: {
            204: { description: "Mot de passe changé" },
            400: error("Champ invalide, ou lien expiré / déjà utilisé / inconnu", ["INVALID_INPUT", "INVALID_RESET_TOKEN"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/trips": {
        get: {
          tags: ["Voyages"],
          summary: "Mes voyages",
          security: [{ bearerAuth: [] }],
          responses: {
            200: json("Liste et quota IA du jour", {
              type: "object",
              properties: {
                trips: { type: "array", items: { type: "object" } },
                aiQuota: {
                  type: "object",
                  description: "Appels IA (génération, re-génération, discussion) du jour ; limit null = illimité (admin)",
                  properties: { used: { type: "integer" }, limit: { type: "integer", nullable: true } },
                },
                suggestedPreferences: {
                  type: "object",
                  nullable: true,
                  description: "Curseurs proposés d'après le dernier retour pour Biirbou (null : aucun retour) ; fromTrip : titre du voyage commenté",
                  properties: { preferences: { type: "object" }, fromTrip: { type: "string" } },
                },
              },
            }),
            401: unauthorized,
            500: internalError,
          },
        },
        post: {
          tags: ["Voyages"],
          summary: "Générer un voyage avec l'IA",
          description:
            "1 à 8 étapes (Biirbou en fait le parcours le plus logique), et envies facultatives du voyageur (1000 caractères, filtrées contre l'injection de prompt). " +
            "Posts filtrés par étape (destination ou tags) et par archetype, puis envoyés à Gemini (15 max). " +
            "Réponse de l'IA revalidée côté serveur. Rien n'est enregistré si l'IA échoue. " +
            "`fromPost` (« Reprendre ce voyage ») : récit d'origine (visible, sinon 404) en première source et lieux choisis " +
            "par le voyageur (filtrés comme les envies) ; le voyage garde le lien vers le récit (`source_post` de GET /trips/{id}).",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(createTripSchema),
          responses: {
            201: json("Voyage créé (identifiant public)", { type: "object", properties: { id: { type: "string", format: "uuid" } } }),
            400: error("Champ invalide, voyage de plus de 3 mois (92 jours), ou envies refusées (injection)", [
              "INVALID_INPUT",
              "TRIP_TOO_LONG",
              "INSTRUCTIONS_REJECTED",
            ]),
            401: unauthorized,
            429: aiRateLimited,
            503: aiUnavailable,
            500: internalError,
          },
        },
      },
      "/trips/from-post": {
        post: {
          tags: ["Voyages"],
          summary: "Lieux et activités d'un récit à reprendre en voyage (rien n'est créé)",
          description:
            "Récit visible seulement (ni masqué ni en attente de modération), sinon 404. Biirbou extrait les lieux et activités " +
            "du récit (catégorie, lieu, à vérifier, doublon) ; le récit est une donnée non fiable, la réponse de Gemini est " +
            "revalidée et filtrée. Extraction gardée par récit et par langue : seul le premier appel consomme un appel Biirbou (quota du jour), " +
            "les suivants la relisent. `post` préremplit le planificateur (destination, type de récit encore proposé, durée).",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(tripFromPostSchema),
          responses: {
            200: json("Récit et lieux extraits", {
              type: "object",
              properties: {
                post: {
                  type: "object",
                  properties: {
                    id: { type: "integer" },
                    slug: { type: "string" },
                    title: { type: "string" },
                    archetype: { type: "string", nullable: true },
                    destination: { type: "object", nullable: true },
                    days: { type: "integer" },
                  },
                },
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: { type: "string" },
                      category: { type: "string", enum: ["transport", "lodging", "activity", "food"] },
                      place_name: { type: "string", nullable: true },
                      uncertain: { type: "boolean", description: "Le récit hésite ou reste vague : à vérifier" },
                      duplicate: { type: "boolean", description: "Même lieu qu'un élément précédent" },
                    },
                  },
                },
              },
            }),
            400: error("Champ invalide", ["INVALID_INPUT"]),
            401: unauthorized,
            404: error("Récit introuvable", ["NOT_FOUND"]),
            429: aiRateLimited,
            503: aiUnavailable,
            500: internalError,
          },
        },
      },
      "/posts": {
        get: {
          tags: ["Posts"],
          summary: "Feed : posts triés (récents par défaut, tendance, plus aimés, plus anciens) (public)",
          description:
            "Pagination par curseur (chargement infini) : renvoyer `nextCursor` dans `cursor` pour la page suivante. " +
            "`nextCursor` vaut null quand il n'y a plus rien à charger. Tendance : likes reçus ces 14 derniers jours, puis likes au total.",
          parameters: [
            { name: "archetype", in: "query", schema: { type: "string", pattern: "^[a-z][a-z_]{0,39}$" }, description: "Slug d'un type de récit actif" },
            { name: "sort", in: "query", schema: { type: "string", enum: [...FEED_SORTS], default: "recent" } },
            {
              name: "cursor",
              in: "query",
              schema: { type: "integer", minimum: 1 },
              description: "`nextCursor` de la page précédente (id du dernier post pour recent / oldest, nombre de posts déjà lus pour likes / trending)",
            },
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: FEED_MAX_LIMIT, default: 10 } },
          ],
          responses: {
            200: json("Une page du feed", {
              type: "object",
              properties: {
                posts: { type: "array", items: feedPost },
                nextCursor: { type: "integer", nullable: true },
              },
            }),
            400: invalidInput,
            429: tooManyRequests,
            500: internalError,
          },
        },
        post: {
          tags: ["Posts"],
          summary: "Publier un récit",
          description:
            "L'auteur est toujours celui du token. Destination (`destinationPlaceId`) et tags : numéros GeoNames de lieux " +
            "existants (vérifiés par le serveur), type réel de la photo vérifié (JPEG, PNG, WebP, 5 Mo max). Un champ " +
            "`tags` par lieu (numéro GeoNames). `body` : récit mis en page, document JSON de l'éditeur " +
            "(paragraph, bulletList, image ; marques bold, italic, underline, textStyle.fontSize 14px / 20px / 24px), " +
            "tout autre nœud ou attribut est refusé. Une image a pour src `upload:N` : N-ième fichier `bodyPhotos` " +
            "(10 max, 1 Mo chacun, réduits par le navigateur), chacun placé une seule fois. Texte vérifié par la liste de mots bannis, photos par l'IA.",
          security: [{ bearerAuth: [] }],
          requestBody: multipartBody(createPostSchema),
          responses: {
            201: json("Récit publié", {
              type: "object",
              properties: {
                id: { type: "integer" },
                slug: { type: "string", example: "okinawa-et-ile-zamami", description: "URL du récit : /post/{slug}" },
              },
            }),
            400: invalidInput,
            401: unauthorized,
            411: error("En-tête Content-Length absent", ["LENGTH_REQUIRED"]),
            413: error("Corps de requête trop lourd", ["PAYLOAD_TOO_LARGE"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/trips/{id}": {
        get: tripRoute("Détail d'un voyage", {
          description: "impacts : activités touchées par le dernier imprévu repéré par Biirbou (moins de 24 h), avec la raison.",
        }),
        patch: tripRoute("Modifier le titre, le budget ou la mémoire de Biirbou", {
          body: updateTripSchema,
          versioned: true,
          description: "memory : ce que Biirbou a retenu de la discussion, corrigé ou effacé (chaîne vide) ; filtrée contre l'injection (400 INSTRUCTIONS_REJECTED). notes : bloc-notes des voyageurs (jamais lu par Biirbou), sans changer la version.",
        }),
        delete: tripRoute("Supprimer un voyage", { ok: { 204: { description: "Supprimé" } } }),
      },
      "/trips/{id}/regenerate": {
        post: tripRoute("Re-générer avec l'IA", {
          ai: true,
          description: "Remplace toutes les activités, la checklist et le budget.",
        }),
      },
      "/trips/{id}/undo": {
        post: tripRoute("Annuler le dernier changement de Biirbou", {
          ok: {
            200: json("Voyage à jour", tripDetail),
            404: error("Rien à annuler (aucun changement de Biirbou depuis 24 h)", ["NOTHING_TO_UNDO"]),
            409: error(
              "Planning modifié à la main depuis ce changement, activité verrouillée que l'annulation supprimerait ou changerait, " +
                "ou décision du groupe (proposition votée dans un voyage à plusieurs) : rien n'est restauré",
              ["PLAN_CHANGED", "ITEM_LOCKED", "VOTED_CHANGE"],
            ),
          },
          description:
            "Proposition acceptée, re-génération complète ou d'un jour : restaure le planning d'avant, le plus récent d'abord, " +
            "pendant 24 h (TRIP_UNDO_HOURS). Une proposition annulée redevient en attente. Éditeur ou propriétaire. " +
            "GET /trips/{id} renvoie undo : { kind, created_at } si une annulation est possible.",
        }),
      },
      "/trips/{id}/pass": {
        post: tripRoute("Commander le pass voyage (propriétaire)", {
          body: tripPassCheckoutSchema,
          description:
            "acceptSales et waiveWithdrawal doivent valoir true (CGV acceptées, renonciation au droit de rétractation), enregistrés avec la commande. " +
            "Enregistre le voyage choisi (24 h) puis renvoie le lien de l'article Buy Me a Coffee. Le pass est activé par le webhook " +
            "extra_purchase.created payé avec l'email du compte (renvoyé ici à son titulaire), d'au moins BMC_TRIP_PASS_PRICE_EUR en euros.",
          ok: {
            200: json("Lien de paiement", {
              type: "object",
              properties: { url: { type: "string", format: "uri" }, email: { type: "string", nullable: true } },
            }),
            403: error("Réservé au propriétaire du voyage", ["FORBIDDEN"]),
            429: exportRateLimited,
            409: error("Le voyage a déjà le pass", ["PASS_ALREADY_ACTIVE"]),
            503: error("Pass voyage pas en vente (non configuré)", ["PASS_UNAVAILABLE"]),
          },
        }),
      },
      "/trips/{id}/journal": {
        put: tripRoute("Enregistrer ou finaliser mon carnet de voyage (après le voyage)", {
          body: tripJournalSchema,
          description:
            "Écarts du membre connecté (lecteur compris) au programme commun, figé dès le lendemain de la fin du voyage : " +
            "skipped = activités pas faites (de ce voyage seulement), added = ajouts hors programme (dans les dates, textes filtrés). " +
            "finalize : fige le carnet (rouvrable 3 jours). Renvoie le voyage, avec journal.",
          ok: {
            200: json("Voyage à jour", tripDetail),
            409: error("Voyage pas terminé, carnet finalisé, ou plus d'un mois après la fin", ["TRIP_NOT_OVER", "JOURNAL_LOCKED", "AFTER_TRIP_CLOSED"]),
          },
        }),
      },
      "/trips/{id}/feedback": {
        put: tripRoute("Retour pour Biirbou sur ce voyage (après le voyage)", {
          body: tripFeedbackSchema,
          description:
            "Réponses fixes du membre connecté (lecteur compris), jamais de texte : rythme, ce qu'il a aimé, ce qu'il changerait. " +
            "Modifiable jusqu'à la fin de l'après-voyage (fin + 30 jours). Le dernier retour préremplit les curseurs du voyage suivant " +
            "(suggestedPreferences de GET /trips). Renvoie le voyage, avec feedback.",
          ok: {
            200: json("Voyage à jour", tripDetail),
            409: error("Voyage pas terminé, ou plus d'un mois après la fin", ["TRIP_NOT_OVER", "AFTER_TRIP_CLOSED"]),
          },
        }),
      },
      "/trips/{id}/story": {
        put: tripRoute("« Raconter mon voyage » : moments forts et mise en page (après le voyage)", {
          body: tripStorySchema,
          description:
            "Moments forts du membre connecté (5 au plus, activités de ce voyage, note de 1 à 5, avis d'une ligne), ce qu'il veut " +
            "mettre en avant et la mise en page du récit prérempli (/post/new?trip=). Textes filtrés (injection : 400 INSTRUCTIONS_REJECTED). " +
            "Modifiable jusqu'à la fin de l'après-voyage. Renvoie le voyage, avec story.",
          ok: {
            200: json("Voyage à jour", tripDetail),
            400: error("Texte refusé", ["INVALID_INPUT", "INSTRUCTIONS_REJECTED"]),
            409: error("Voyage pas terminé, ou plus d'un mois après la fin", ["TRIP_NOT_OVER", "AFTER_TRIP_CLOSED"]),
          },
        }),
      },
      "/trips/{id}/story/draft": {
        post: tripRoute("Premier jet du récit par Biirbou (après le voyage)", {
          description:
            "Un appel du quota Biirbou. Biirbou écrit, à partir du programme vécu (carnet), des moments forts et de ce que le voyageur " +
            "veut mettre en avant, une introduction, un paragraphe par jour, un par moment fort et une conclusion ; jamais les notes du voyage. " +
            "Rien n'est enregistré : le navigateur place les textes dans la mise en page choisie, le voyageur relit avant de publier.",
          ok: {
            200: json("Textes du premier jet", {
              type: "object",
              properties: {
                intro: { type: "string", nullable: true },
                days: { type: "object", description: "Jour (AAAA-MM-JJ) → paragraphe" },
                highlights: { type: "object", description: "Id de l'activité → paragraphe" },
                conclusion: { type: "string", nullable: true },
              },
            }),
            400: error("Aucune activité faite", ["INVALID_INPUT"]),
            409: error("Voyage pas terminé", ["TRIP_NOT_OVER"]),
            429: error("Trop d'appels ou quota du jour atteint", ["TOO_MANY_REQUESTS", "DAILY_LIMIT_REACHED"]),
            503: error("Biirbou indisponible", ["AI_UNAVAILABLE", "AI_DISABLED"]),
          },
        }),
      },
      "/trips/{id}/journal/reopen": {
        post: tripRoute("Rouvrir mon carnet finalisé (3 jours au plus après)", {
          ok: { 200: json("Voyage à jour", tripDetail), 409: error("Pas de carnet finalisé, ou délai passé", ["JOURNAL_LOCKED", "AFTER_TRIP_CLOSED"]) },
        }),
      },
      "/trips/{id}/pass/activate": {
        post: tripRoute("Activer un de mes pass sur ce voyage (éditeur)", {
          description:
            "Rattache au voyage le pass du compte (offert ou acheté sans voyage) le plus proche de sa date limite d'activation ; " +
            "tous les membres en profitent. Pass périmé (expires_at passé) : inutilisable.",
          ok: {
            204: { description: "Pass activé" },
            403: error("Lecteur du voyage", ["FORBIDDEN"]),
            409: error("Voyage déjà avec un pass, ou aucun pass à activer", ["PASS_ALREADY_ACTIVE", "NO_WALLET_PASS"]),
          },
        }),
      },
      "/trips/{id}/days/{day}/regenerate": {
        post: {
          ...tripRoute("Re-générer un seul jour avec l'IA (pass voyage)", {
            ai: true,
            description: "Remplace les activités de ce jour seulement, sans doublon avec les autres jours. Éditeur ou propriétaire.",
            ok: { 200: json("Voyage à jour", tripDetail), 402: passRequired, 403: error("Lecteur : action interdite", ["FORBIDDEN"]) },
          }),
          parameters: [tripIdParam, { name: "day", in: "path", required: true, schema: { type: "string", format: "date" } }],
        },
      },
      "/trips/{id}/days/{day}/travel": {
        get: {
          ...tripRoute("Temps de trajet entre les activités d'un jour (pass voyage)", {
            description:
              "OpenRouteService (OpenStreetMap) : à pied, et en voiture au-delà de 2 km ; pas de transports en commun. Chaque lieu est " +
              "cherché une fois (nom donné par Biirbou, sinon titre) puis gardé ; un transport coupe la journée. Lecteur compris. " +
              "unlocated : lieu introuvable ; pending : pas encore cherché (8 recherches par appel, la suite au prochain). " +
              "deferred : plafond du site atteint (ORS_*_MAX, réserve pour le jour en cours d'un voyage en cours) ou " +
              "OpenRouteService indisponible : les trajets en cache sont renvoyés, les autres attendent le prochain affichage.",
            ok: {
              200: json("Trajets du jour", {
                type: "object",
                properties: {
                  legs: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        fromItemId: { type: "integer" },
                        toItemId: { type: "integer" },
                        walk: { type: "object", nullable: true, properties: { minutes: { type: "integer" }, meters: { type: "integer" } } },
                        drive: { type: "object", nullable: true, properties: { minutes: { type: "integer" }, meters: { type: "integer" } } },
                      },
                    },
                  },
                  unlocated: { type: "array", items: { type: "integer" } },
                  pending: { type: "array", items: { type: "integer" } },
                  deferred: { type: "boolean" },
                },
              }),
              402: passRequired,
              429: tooManyRequests,
              503: error("Temps de trajet coupés (clé OpenRouteService absente)", ["TRAVEL_UNAVAILABLE"]),
            },
          }),
          parameters: [tripIdParam, { name: "day", in: "path", required: true, schema: { type: "string", format: "date" } }],
        },
      },
      "/trips/{id}/days/{day}/lodging": {
        put: {
          ...tripRoute("Enregistrer le logement d'une nuit", {
            body: tripLodgingSchema,
            description: "Titre (ville ou nom), adresse et lien de la réservation facultatifs ; lien en https uniquement. Éditeur ou propriétaire.",
            ok: { 200: json("Voyage à jour", tripDetail), 403: error("Lecteur : action interdite", ["FORBIDDEN"]) },
          }),
          parameters: [tripIdParam, { name: "day", in: "path", required: true, schema: { type: "string", format: "date" } }],
        },
        delete: {
          ...tripRoute("Retirer le logement d'une nuit", {
            ok: { 200: json("Voyage à jour", tripDetail), 403: error("Lecteur : action interdite", ["FORBIDDEN"]) },
          }),
          parameters: [tripIdParam, { name: "day", in: "path", required: true, schema: { type: "string", format: "date" } }],
        },
      },
      "/trips/{id}/weather": {
        get: {
          ...tripRoute("Prévisions météo des prochains jours du voyage", {
            description:
              "MET Norway (api.met.no, CC BY 4.0), dans la ville du jour du planning. Seulement les jours du voyage couverts par " +
              "les prévisions (environ 9 jours) : les autres sont absents, jamais estimés. Lecteur compris, gratuit (sans pass). " +
              "unavailable : une partie des prévisions n'a pas pu être lue (panne, délai) ; les jours trouvés restent renvoyés. " +
              "risks : activités marquées en extérieur (outdoor = true) dont le créneau (début + durée, 1 h si inconnue) tombe " +
              "sous l'orage, la neige ou une vraie pluie (1 mm/h ou plus) ; jamais pour un créneau déjà passé. " +
              "updatedAt : heure de calcul des prévisions par MET Norway (la plus ancienne des villes du voyage), null sans prévision.",
            ok: {
              200: json("Prévisions par jour", {
                type: "object",
                properties: {
                  days: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        day: { type: "string", format: "date" },
                        place: { type: "string", nullable: true },
                        kind: { type: "string", enum: ["clear", "partly", "cloudy", "fog", "rain", "snow", "storm"] },
                        min: { type: "integer" },
                        max: { type: "integer" },
                        precipitationMm: { type: "number" },
                      },
                    },
                  },
                  unavailable: { type: "boolean" },
                  risks: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: { itemId: { type: "integer" }, kind: { type: "string", enum: ["rain", "snow", "storm"] } },
                    },
                  },
                  updatedAt: { type: "string", format: "date-time", nullable: true },
                },
              }),
              429: tooManyRequests,
            },
          }),
        },
      },
      "/trips/import": {
        post: {
          tags: ["Voyages"],
          summary: "Lire un document de voyage (brouillon à vérifier, rien n'est enregistré)",
          description:
            "multipart, champ « file » : PDF (20 pages au plus), Excel .xlsx ou CSV, 5 Mo au plus. Type lu dans les octets ; .xlsx " +
            "décompressé en comptant les octets (20 Mo au plus, 3 feuilles, 400 lignes). Fichier gardé en mémoire le temps de la " +
            "requête seulement. Contenu traité comme une donnée non fiable : injection repérée dans un tableur ou un CSV → 400 " +
            "IMPORT_REJECTED sans appeler l'IA ; réponse de Gemini revalidée (pays et villes existants, dates futures, titres " +
            "nettoyés). Consomme un appel Biirbou (quota du jour, limite horaire).",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { "multipart/form-data": { schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary" } } } } },
          },
          responses: {
            200: json("Brouillon", {
              type: "object",
              properties: {
                draft: {
                  type: "object",
                  properties: {
                    destinations: { type: "array", items: { type: "object" } },
                    startDate: { type: "string", format: "date", nullable: true },
                    endDate: { type: "string", format: "date", nullable: true },
                    travelers: { type: "integer", nullable: true },
                    items: { type: "array", items: { type: "object" }, description: "Trajets, repas et activités prévus (jamais un logement)" },
                    lodgings: { type: "array", items: { type: "object" }, description: "Logements, une ligne par nuit (day, title, address, url https)" },
                    dayPlaces: { type: "array", items: { type: "object" }, description: "Ville où dort le voyageur chaque soir (day, placeId GeoNames, name)" },
                  },
                },
              },
            }),
            400: error("Fichier illisible ou injection repérée", ["INVALID_INPUT", "UNREADABLE_FILE", "IMPORT_REJECTED"]),
            401: unauthorized,
            411: error("Content-Length absent", ["LENGTH_REQUIRED"]),
            413: error("Trop volumineux (taille, pages ou décompression)", ["FILE_TOO_LARGE"]),
            415: error("Type de fichier non accepté", ["UNSUPPORTED_FILE"]),
            429: tooManyRequests,
            503: error("Biirbou indisponible", ["AI_UNAVAILABLE", "AI_DISABLED"]),
          },
        },
      },
      "/trips/current": {
        get: {
          tags: ["Voyages"],
          summary: "Voyage en cours (accueil)",
          description:
            "Le voyage dont les dates englobent day (jour de l'appareil), avec ses activités de ce jour ; sinon le prochain voyage (sans activités). " +
            "current null : aucun voyage en cours ni à venir.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "day", in: "query", required: true, schema: { type: "string", format: "date" } }],
          responses: {
            200: json("Voyage en cours ou à venir", {
              type: "object",
              properties: {
                current: {
                  type: "object",
                  nullable: true,
                  properties: {
                    status: { type: "string", enum: ["during", "upcoming"] },
                    trip: { type: "object" },
                    items: { type: "array", items: { type: "object" } },
                  },
                },
              },
            }),
            400: error("day absent ou invalide", ["INVALID_INPUT"]),
            401: unauthorized,
            500: internalError,
          },
        },
      },
      "/trips/{id}/export/pdf": {
        get: withQuery(tripRoute("Télécharger le planning en PDF (pass voyage)", {
          description: "template : classic (planning à la suite), table (A4 paysage, jours en colonnes, cases colorées) ou booklet (A5, une page par jour).",
          ok: {
            200: { description: "Fichier PDF", content: { "application/pdf": { schema: { type: "string", format: "binary" } } } },
            402: passRequired,
            429: exportRateLimited,
          },
        }), [{ name: "template", in: "query", schema: { type: "string", enum: [...TRIP_PDF_TEMPLATES], default: "classic" } }]),
      },
      "/trips/{id}/export/souvenir": {
        post: {
          ...tripRoute("Carnet souvenir PDF avec mes photos (pass voyage, après le voyage)", {
            description:
              "multipart : « photos » (20 au plus, JPEG ou PNG lus dans les octets, 750 Ko chacune, réduites par le navigateur) et " +
              "« photoDays » dans le même ordre (jour du voyage, ou vide pour la page Souvenirs). Modèle livret de ce que le " +
              "membre a vraiment fait (son carnet). Photos gardées en mémoire le temps du rendu : jamais stockées ni loggées.",
            ok: {
              200: { description: "Fichier PDF", content: { "application/pdf": { schema: { type: "string", format: "binary" } } } },
              402: passRequired,
              409: error("Voyage pas terminé", ["TRIP_NOT_OVER"]),
              411: error("Content-Length absent", ["LENGTH_REQUIRED"]),
              413: error("Trop lourd", ["FILE_TOO_LARGE"]),
              415: error("Pas une image JPEG ou PNG", ["UNSUPPORTED_FILE"]),
              429: exportRateLimited,
            },
          }),
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  properties: {
                    photos: { type: "array", items: { type: "string", format: "binary" } },
                    photoDays: { type: "array", items: { type: "string" } },
                  },
                },
              },
            },
          },
        },
      },
      "/trips/{id}/export/calendar": {
        get: tripRoute("Télécharger le calendrier .ics (pass voyage)", {
          ok: {
            200: { description: "Calendrier iCalendar", content: { "text/calendar": { schema: { type: "string" } } } },
            402: passRequired,
            429: exportRateLimited,
          },
        }),
      },
      "/trips/{id}/messages": {
        get: {
          ...tripRoute("Discussion avec l'IA", {
            ok: { 200: json("Messages et propositions", tripMessages) },
            description: "Les 50 derniers messages (sans plafond total) ; before : les 50 messages plus anciens que ce message.",
          }),
          parameters: [tripIdParam, { name: "before", in: "query", required: false, schema: { type: "integer", minimum: 1 } }],
        },
        post: tripRoute("Envoyer un message à l'IA", {
          body: sendTripMessageSchema,
          ai: true,
          ok: {
            201: json("Discussion à jour (50 derniers messages)", tripMessages),
            429: error("30 messages maximum par utilisateur et par heure, quota de Biirbou par jour atteint", ["TOO_MANY_REQUESTS", "DAILY_LIMIT_REACHED"]),
          },
          description:
            "Limitée au voyage et à sa destination (hors sujet : off_topic, aucune proposition). Message traité comme " +
            "une donnée non fiable. Les activités proposées restent en attente jusqu'à la réponse de l'utilisateur. " +
            "clientTime (heure de l'appareil avec décalage, ignorée si elle s'écarte de plus de 15 min de l'heure du serveur) : " +
            "Biirbou sait quel jour du voyage on est ; pendant le voyage, l'heure de la destination (fuseau de l'étape du jour) prime. " +
            "position (arrondie à 2 décimales par le serveur) ou place (« Je suis à… », l'un ou l'autre) : utilisés " +
            "seulement pendant le voyage, jamais enregistrés. energy (tired, motivated, relaxed) : adapte les propositions, " +
            "jamais enregistrée. disruption (reason : rain, closed, late, cancelled, budget, wish ; day : jour du voyage, sinon 400) : " +
            "imprévu choisi dans « Adapter ma journée », traduit par le serveur en libellé fixe, jamais enregistré. Le prompt contient aussi le budget, les dépenses et la mémoire du voyage, mise à jour après l'échange.",
        }),
      },
      "/trips/{id}/messages/{messageId}/accept": {
        post: tripRoute("Accepter toutes les propositions d'une réponse de Biirbou", {
          params: ["id", "messageId"],
          description:
            "Propositions en attente de cette réponse, appliquées en une transaction : un seul « Annuler » les défait toutes. " +
            "Une proposition périmée (activité disparue ou gardée depuis) est refusée, les autres sont appliquées. " +
            "404 si aucune n'est en attente, 409 SUGGESTION_OUTDATED si toutes sont périmées. Voyage de groupe (deux membres ou " +
            "plus) : « Voter pour tout », une voix pour chaque proposition en attente ; seul le vote décide.",
        }),
      },
      "/trips/{id}/suggestions/{suggestionId}": {
        patch: tripRoute("Accepter ou refuser une proposition de l'IA", {
          params: ["id", "suggestionId"],
          body: answerTripSuggestionSchema,
          description:
            "Acceptée : l'activité est ajoutée au planning. 404 si la proposition a déjà reçu une réponse. Voyage de groupe : " +
            "accepter ou refuser, c'est voter pour ou contre (voir /vote) ; un éditeur ne décide jamais seul.",
        }),
      },
      "/trips/{id}/suggestions/{suggestionId}/vote": {
        put: tripRoute("Voter sur une proposition (voyage de groupe)", {
          params: ["id", "suggestionId"],
          body: suggestionVoteSchema,
          description:
            "Voix d'un membre, lecteur compris (true : pour, false : contre) ; remplace sa voix précédente. Le vote décide : " +
            "décidé seulement quand tous les membres actuels ont voté (propriétaire compris, personne ne décide seul), ou à la " +
            "fin du vote (vote_deadline : 48 h au plus et avant le jour concerné, 30 min le jour même). Majorité des voix " +
            "exprimées ; égalité : camp du propriétaire (sans sa voix, ou sans aucune voix : refusée). Réponse : dernière page de la discussion, " +
            "chaque proposition avec votes { in_favor, against, mine }, vote_deadline et decided_at. 404 si la proposition " +
            "n'est pas de ce voyage, est déjà décidée ou si son vote est fini.",
        }),
        delete: tripRoute("Retirer sa voix sur une proposition", {
          params: ["id", "suggestionId"],
          description: "Sans effet si le membre n'avait pas voté. Réponse : dernière page de la discussion.",
        }),
      },
      "/trips/{id}/preferences": {
        put: tripRoute("Mes préférences dans un voyage de groupe", {
          body: tripPreferencesSchema,
          ok: { 200: json("Voyage à jour", tripDetail) },
          description:
            "Curseurs du membre connecté, lecteur compris (mêmes réglages qu'à la création : -2 à +2 ; absent : peu importe). " +
            "group de GET /trips/{id} : mine, suggested (style de voyage de l'accueil, pour préremplir tant que mine est null) et synthèse anonyme (nombres de voyageurs, jamais qui a choisi quoi) ; dès deux " +
            "réponses, Biirbou reçoit cette synthèse (phrases fixes) à la place des curseurs de la création et propose des " +
            "compromis sur les désaccords.",
        }),
      },
      "/trips/{id}/items": {
        post: tripRoute("Ajouter une activité", {
          body: createTripItemSchema,
          ok: {
            201: json("Voyage à jour (proposed: false)", tripDetail),
            202: json("Voyage de groupe : ajout mis au vote avec la voix « pour » de son auteur, rien n'est encore ajouté (proposed: true)", tripDetail),
            409: error("Activité refusée par le vote du groupe il y a moins de 7 jours", ["VOTE_REFUSED"]),
          },
        }),
      },
      "/trips/{id}/items/{itemId}": {
        patch: tripRoute("Modifier une activité", {
          params: ["id", "itemId"],
          body: updateTripItemSchema,
          versioned: true,
          description:
            "pinned : activité verrouillée (cadenas) ; Biirbou ne la modifie ni ne la supprime jamais (discussion, jour re-généré, voyage réimaginé). Verrouillée, seul { pinned: false } est accepté : tout autre champ (couleur comprise) → 409 ITEM_LOCKED. " +
            "outdoor : activité en extérieur (alerte météo), null : inconnu ; seul, il ne rend pas l'activité « manuel » et ne notifie pas. " +
            "Titre changé sans outdoor : l'indication de Biirbou est effacée (null). Voyage de groupe : un changement du contenu " +
            "(jour, heure, durée, titre, description, catégorie) est mis au vote (202, proposed: true) ; couleur, verrou et extérieur " +
            "s'appliquent tout de suite. Activité visée par un vote en cours : ni modifiée ni verrouillée (409 VOTE_PENDING) ; " +
            "titre refusé par le groupe depuis moins de 7 jours : 409 VOTE_REFUSED.",
        }),
        delete: tripRoute("Supprimer une activité", {
          params: ["id", "itemId"],
          versioned: true,
          description:
            "Activité verrouillée → 409 ITEM_LOCKED (la déverrouiller d'abord). Voyage de groupe : suppression mise au vote " +
            "(202, proposed: true), 409 VOTE_PENDING si un vote vise déjà cette activité.",
        }),
      },
      "/trips/{id}/items/{itemId}/note": {
        put: tripRoute("Note d'une activité (lien, rendez-vous, consignes)", {
          params: ["id", "itemId"],
          body: tripItemNoteSchema,
          description:
            "Éditeurs. Texte des voyageurs, jamais écrit ni lu par Biirbou ; vide : effacée. Permise sur une activité verrouillée et après le voyage (pas un changement du programme : ni version, ni notification, ni provenance « manuel »).",
        }),
      },
      "/trips/{id}/notification-settings": {
        get: tripRoute("Mes notifications hors de l'app pour ce voyage (navigateur, email)", {
          description: "Décochées par défaut. pushPublicKey : clé VAPID publique pour s'abonner (null : push non configuré).",
          ok: { 200: tripNotificationSettings },
        }),
        put: tripRoute("Choisir mes notifications hors de l'app pour ce voyage", {
          body: tripNotificationSettingsSchema,
          description: "Tout membre, lecteur compris. L'email n'affiche jamais de texte saisi par un membre (lien vers le voyage seulement).",
          ok: { 200: tripNotificationSettings },
        }),
      },
      "/trips/{id}/tasks": {
        post: tripRoute("Ajouter une tâche", { body: createTripTaskSchema, ok: { 201: json("Voyage à jour", tripDetail) } }),
      },
      "/trips/{id}/tasks/{taskId}": {
        patch: tripRoute("Modifier / cocher une tâche", { params: ["id", "taskId"], body: updateTripTaskSchema }),
        delete: tripRoute("Supprimer une tâche", { params: ["id", "taskId"] }),
      },
      "/trips/{id}/members": {
        get: tripRoute("Membres du voyage (et invitations en cours pour le propriétaire)", { ok: { 200: tripSharing } }),
        post: tripRoute("Inviter par pseudo (propriétaire)", {
          body: inviteMemberSchema,
          description: "L'invitation attend l'acceptation de l'invité (7 jours) ; il en est prévenu dans son centre de notifications (trip_invitation). 404 USER_NOT_FOUND, 409 ALREADY_MEMBER, 409 TRIP_FULL (invitations en attente comprises), 403 si pas propriétaire.",
          ok: { 201: tripSharing },
        }),
      },
      "/trips/{id}/members/{userId}": {
        patch: { ...tripRoute("Changer le rôle d'un membre (propriétaire)", { body: updateMemberSchema, ok: { 200: tripSharing } }), parameters: [tripIdParam, uuidParam("userId")] },
        delete: {
          ...tripRoute("Retirer un membre (propriétaire) ou quitter le voyage (son propre id)", { ok: { 204: { description: "Retiré" } } }),
          parameters: [tripIdParam, uuidParam("userId")],
        },
      },
      "/trips/{id}/invitations": {
        post: tripRoute("Créer un lien d'invitation (propriétaire)", {
          body: createInviteLinkSchema,
          description: "Code renvoyé une seule fois (seule son empreinte SHA-256 est stockée). Lien : /planner/join#<code>, réutilisable 7 jours.",
          ok: {
            201: json("Lien créé", { type: "object", properties: { id: { type: "integer" }, code: { type: "string" }, role: { type: "string" }, expiresAt: { type: "string" } } }),
            409: tripFull,
          },
        }),
      },
      "/trips/{id}/invitations/{invitationId}": {
        delete: tripRoute("Annuler une invitation (propriétaire)", { params: ["id", "invitationId"], ok: { 200: tripSharing } }),
      },
      "/trips/invitations": {
        get: tripRoute("Invitations reçues par pseudo", { params: [], ok: { 200: json("Invitations en attente", { type: "object" }) } }),
      },
      "/trips/invitations/{invitationId}": {
        patch: tripRoute("Accepter ou refuser une invitation reçue", {
          params: ["invitationId"],
          body: answerTripSuggestionSchema,
          ok: { 200: json("tripId du voyage rejoint (null si refusée)", { type: "object" }), 409: tripFull },
        }),
      },
      "/trips/join": {
        post: tripRoute("Rejoindre un voyage avec un lien d'invitation", {
          params: [],
          body: joinTripSchema,
          description: "404 INVITE_INVALID : lien expiré, annulé ou inventé. Limité par utilisateur (RATE_LIMIT_TRIP_SHARE_*).",
          ok: { 200: json("Voyage rejoint", { type: "object", properties: { tripId: { type: "integer" } } }), 409: tripFull },
        }),
      },
      "/trips/{id}/expenses": {
        get: withQuery(
          tripRoute("Dépenses partagées (registre complet)", {
            ok: { 200: tripLedger, 503: error("Taux de change indisponible", ["RATE_UNAVAILABLE"]) },
            description:
              "display : devise d'affichage, parmi displayCurrencies (celle du voyage et celles des dépenses). Chaque dépense est " +
              "convertie au taux BCE du jour où elle a été payée (montant exact si elle a été payée dans cette devise) ; totaux, " +
              "soldes, équilibrage et budget sont alors dans cette devise. Budget prévu (en euros) : dernier taux.",
          }),
          [{ name: "display", in: "query", schema: { type: "string", example: "JPY" } }],
        ),
        post: tripRoute("Ajouter une dépense", {
          body: expenseSchema,
          description:
            "Montants en unités mineures de leur devise (centimes ; 0 décimale pour JPY, KRW, ISK). Taux BCE du jour de la dépense, " +
            "figé. Lecteur : seulement une dépense qu'il a payée. paymentTaskId : coche la ligne « à payer » correspondante. " +
            "503 RATE_UNAVAILABLE si le taux de change est indisponible.",
          ok: { 201: tripLedger },
        }),
      },
      "/trips/{id}/expenses/{expenseId}": {
        put: tripRoute("Modifier une dépense", { params: ["id", "expenseId"], body: expenseSchema, ok: { 200: tripLedger } }),
        delete: tripRoute("Supprimer une dépense", { params: ["id", "expenseId"], ok: { 200: tripLedger } }),
      },
      "/trips/{id}/participants": {
        post: tripRoute("Ajouter un participant sans compte (éditeur)", { body: participantSchema, ok: { 201: tripLedger, 409: tripFull } }),
      },
      "/trips/{id}/participants/{participantId}": {
        patch: tripRoute("Renommer un participant sans compte", { params: ["id", "participantId"], body: participantSchema, ok: { 200: tripLedger } }),
        delete: tripRoute("Retirer un participant sans compte (409 s'il apparaît dans une dépense)", { params: ["id", "participantId"], ok: { 200: tripLedger } }),
      },
      "/trips/{id}/settlements": {
        post: tripRoute("Marquer un remboursement entre participants", { body: settlementSchema, ok: { 201: tripLedger } }),
      },
      "/trips/{id}/currency": {
        put: tripRoute("Changer la devise du voyage (409 CURRENCY_LOCKED dès qu'une dépense existe)", { body: tripCurrencySchema, ok: { 200: tripLedger } }),
      },
      "/trips/{id}/payment-tasks": {
        post: tripRoute("Ajouter une chose à payer (éditeur)", { body: paymentTaskSchema, ok: { 201: tripLedger } }),
      },
      "/trips/{id}/payment-tasks/{taskId}": {
        patch: tripRoute("Modifier une chose à payer", { params: ["id", "taskId"], body: updatePaymentTaskSchema, ok: { 200: tripLedger } }),
        delete: tripRoute("Retirer une chose à payer", { params: ["id", "taskId"], ok: { 200: tripLedger } }),
      },
      "/posts/{id}": {
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
        patch: {
          tags: ["Posts"],
          summary: "Masquer ou réafficher mon post",
          description: "Un post masqué disparaît du feed public mais reste visible par son auteur dans son profil.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(updatePostSchema),
          responses: {
            200: json("Visibilité mise à jour", {
              type: "object",
              properties: { id: { type: "integer" }, hidden: { type: "boolean" } },
            }),
            400: invalidInput,
            401: unauthorized,
            404: notFound,
            429: tooManyRequests,
            500: internalError,
          },
        },
        delete: {
          tags: ["Posts"],
          summary: "Supprimer définitivement mon post",
          description: "Supprime le post, ses liens vers les tags et sa photo du bucket.",
          security: [{ bearerAuth: [] }],
          responses: {
            204: { description: "Post supprimé (pas de contenu)" },
            400: invalidInput,
            401: unauthorized,
            404: notFound,
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/locations": {
        get: {
          tags: ["Lieux"],
          summary: "Rechercher un lieu (8 suggestions max) : nom français, local ou anglais, début du nom ou d'un mot",
          parameters: [
            { name: "q", in: "query", required: true, schema: { type: "string", minLength: 2, maxLength: 60 } },
          ],
          responses: {
            200: json("Suggestions", {
              type: "object",
              properties: {
                places: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "integer", description: "Numéro GeoNames (à enregistrer)", example: 256637 },
                      kind: { type: "string", enum: ["country", "admin1", "region", "island", "city"] },
                      country: { type: "string", example: "GR" },
                      name: { type: "string", example: "Nauplie" },
                      label: { type: "string", example: "Nauplie, Péloponnèse, Grèce" },
                    },
                  },
                },
              },
            }),
            400: invalidInput,
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/posts/{id}/like": reactionPaths("like", "Aimer"),
      "/posts/{id}/save": reactionPaths("save", "Enregistrer"),
      "/posts/{id}/view": {
        post: {
          tags: ["Réactions"],
          summary: "Compter une vue (statistiques du créateur)",
          description:
            "Public, token facultatif : la vue de l'auteur connecté ne compte pas. Une vue par appareil et par récit sur 24 h " +
            "(adresse IP gardée en mémoire seulement, jamais enregistrée). Toujours 204, même pour un récit masqué ou inconnu.",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
          responses: { 204: { description: "Vue reçue" }, 400: invalidInput, 429: tooManyRequests, 500: internalError },
        },
      },
      "/posts/{id}/reactions": {
        parameters: [postIdParameter],
        get: {
          tags: ["Réactions"],
          summary: "Mes réactions sur un post (et son nombre de likes)",
          security: [{ bearerAuth: [] }],
          responses: {
            200: json("État des réactions", reactions),
            400: invalidInput,
            401: unauthorized,
            404: reactionNotFound,
            500: internalError,
          },
        },
      },
      "/users/me/patron": {
        get: {
          tags: ["Mécène"],
          summary: "État du rôle mécène",
          description:
            "`enabled` : paiement configuré. `pageUrl` : page Buy Me a Coffee. `email` : adresse du compte, à utiliser " +
            "sur Buy Me a Coffee (elle relie le don au compte).",
          security: [{ bearerAuth: [] }],
          responses: {
            200: json("État", {
              type: "object",
              properties: {
                enabled: { type: "boolean" },
                minEur: { type: "number", nullable: true, description: "Don minimum (EUR) qui donne le rôle" },
                isPatron: { type: "boolean" },
                email: { type: "string", nullable: true },
                pageUrl: { type: "string", nullable: true },
              },
            }),
            401: unauthorized,
            500: internalError,
          },
        },
      },
      "/payments/buymeacoffee": {
        post: {
          tags: ["Mécène"],
          summary: "Webhook Buy Me a Coffee (appelé par Buy Me a Coffee uniquement)",
          description:
            "Signature HMAC-SHA256 du corps brut vérifiée (en-tête x-signature-sha256, BMC_WEBHOOK_SECRET). " +
            "donation.created d'au moins BMC_PATRON_MIN_EUR en euros : rôle mécène au compte non banni de même email. donation.refunded : rôle précédent rendu. " +
            "extra_purchase.created de l'article BMC_TRIP_PASS_EXTRA_ID : pass voyage du dernier voyage commandé (24 h) par ce compte ; " +
            "de l'article BMC_TRIP_PASS_PACK_EXTRA_ID : BMC_TRIP_PASS_PACK_SIZE pass dans « mes pass » du compte ; extra_purchase.refunded : tous les pass du paiement retirés. " +
            "Idempotent ; événements de test ignorés en production.",
          responses: {
            200: json("Événement reçu", { type: "object", properties: { received: { type: "boolean" } } }),
            400: invalidInput,
            401: error("Signature absente ou invalide", ["INVALID_SIGNATURE"]),
            413: error("Corps trop volumineux", ["PAYLOAD_TOO_LARGE"]),
            503: error("Paiement non configuré", ["PAYMENT_UNAVAILABLE"]),
            500: internalError,
          },
        },
      },
      "/users/me/locale": {
        put: {
          tags: ["Utilisateurs"],
          summary: "Langue de l'interface du compte",
          description: "Envoyée par le sélecteur de langue (et à la connexion). Sert à ce que le serveur envoie sans page ouverte : email du mot de passe oublié, notifications (push, email), email aux admins. Même limite que la modification du profil.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(userLocaleSchema),
          responses: { ...noContent, 400: invalidInput, 401: unauthorized, 404: error("Compte introuvable", ["NOT_FOUND"]), 429: tooManyRequests, 500: internalError },
        },
      },
      "/users/me/settings": {
        patch: {
          tags: ["Utilisateurs"],
          summary: "Mes réglages (onglet Paramètres)",
          description:
            "Confidentialité du profil public (is_private, show_saved) et inspiration de Biirbou (ai_inspiration : false efface aussi " +
            "les extractions déjà gardées de ses récits). Absents = inchangés, au moins un. Même limite que la modification du profil.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(userSettingsSchema),
          responses: {
            200: json("Réglages enregistrés", { type: "object", properties: { user: profileUser } }),
            400: invalidInput,
            401: unauthorized,
            404: error("Compte introuvable", ["NOT_FOUND"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/users/me/password": {
        put: {
          tags: ["Utilisateurs"],
          summary: "Changer de mot de passe",
          description:
            "Mot de passe actuel exigé (un token volé ne suffit pas), nouveau de 8 caractères au moins (72 octets au plus). Toutes les " +
            "sessions sont révoquées, celle-ci comprise, et les liens « mot de passe oublié » encore ouverts deviennent inutilisables. " +
            "Même limite que la connexion.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(changePasswordSchema),
          responses: {
            ...noContent,
            400: invalidInput,
            401: unauthorized,
            403: error("Mot de passe actuel incorrect (ou compte sans mot de passe)", ["INVALID_CREDENTIALS"]),
            404: error("Compte introuvable", ["NOT_FOUND"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/users/me/sessions": {
        delete: {
          tags: ["Utilisateurs"],
          summary: "Me déconnecter partout",
          description: "Révoque toutes les sessions (refresh tokens) du compte, celle-ci comprise. Un access token déjà émis reste valide 1 h au plus.",
          security: [{ bearerAuth: [] }],
          responses: { ...noContent, 401: unauthorized, 500: internalError },
        },
      },
      "/users/me/export": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Télécharger mes données",
          description:
            "Fichier JSON (portabilité) : compte (sans empreinte du mot de passe), profil voyageur, récits, commentaires, likes, " +
            "enregistrés, collections, voyages (propriétaire ou membre : programme commun et son carnet), dépenses payées, pass, dons, " +
            "tickets de support. Jamais d'identifiant interne ni d'empreinte d'un email de paiement. RATE_LIMIT_DATA_EXPORT_*.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: { description: "Fichier JSON (Content-Disposition: attachment)", content: { "application/json": { schema: { type: "object" } } } },
            401: unauthorized,
            404: error("Compte introuvable", ["NOT_FOUND"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/users/me/travel-profile": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Mes envies de voyage (parcours d'accueil)",
          description: "profile null : parcours jamais vu (proposé après l'inscription). archetypes : types de récit actifs, dans la langue de la requête.",
          security: [{ bearerAuth: [] }],
          responses: { 200: json("Envies de voyage", {
            type: "object",
            properties: {
              profile: {
                type: "object",
                nullable: true,
                properties: {
                  interests: { type: "array", items: { type: "object", properties: { slug: { type: "string" }, label: { type: "string" } } } },
                  places: { type: "array", items: { type: "object" } },
                  style: { type: "object", additionalProperties: { type: "integer", minimum: -2, maximum: 2 } },
                },
              },
              archetypes: { type: "array", items: { type: "object", properties: { slug: { type: "string" }, label: { type: "string" } } } },
            },
          }), 401: unauthorized, 500: internalError },
        },
        put: {
          tags: ["Utilisateurs"],
          summary: "Enregistrer mes envies de voyage",
          description: "Tout facultatif ; marque le parcours d'accueil comme fait. Types de récit actifs et lieux de la base GeoNames uniquement, sinon 400. Alimentent « Pour vous » (Explorer), les curseurs de création d'un voyage et les centres d'intérêt envoyés à Biirbou. Même limite que la modification du profil.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(travelProfileSchema),
          responses: { 200: json("Envies enregistrées", { type: "object", properties: { profile: { type: "object" } } }), 400: invalidInput, 401: unauthorized, 429: tooManyRequests, 500: internalError },
        },
      },
      "/users/me/onboarding": {
        get: {
          tags: ["Utilisateurs"],
          summary: "État du parcours d'accueil",
          description: "done false : parcours ni fait ni passé, proposé après la connexion et l'inscription. Rejouable depuis le profil sans changer cet état.",
          security: [{ bearerAuth: [] }],
          responses: { 200: json("État du parcours", { type: "object", properties: { done: { type: "boolean" } } }), 401: unauthorized, 500: internalError },
        },
        post: {
          tags: ["Utilisateurs"],
          summary: "Passer le parcours d'accueil",
          description: "Le parcours n'est plus proposé ; aucune envie n'est enregistrée ni effacée.",
          security: [{ bearerAuth: [] }],
          responses: { ...noContent, 401: unauthorized, 500: internalError },
        },
      },
      "/users/me/for-you": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Récits « Pour vous »",
          description: "Récits visibles des autres voyageurs, classés par destinations préférées (régions et villes comprises) puis centres d'intérêt. onboardingDone false : parcours d'accueil ni fait ni passé (invitation).",
          security: [{ bearerAuth: [] }],
          responses: { 200: json("Récits recommandés", { type: "object", properties: { posts: { type: "array", items: { type: "object" } }, onboardingDone: { type: "boolean" } } }), 401: unauthorized, 500: internalError },
        },
      },
      "/users/me/badge": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Mes badges : débloqués, affiché, progression",
          description: "Voyageur toujours ; globe-trotteur dès BADGE_THRESHOLDS.globetrotter récits publiés, rêveur dès BADGE_THRESHOLDS.dreamer récits aimés (ou attribués par un admin) ; mécène et admin selon le rôle.",
          security: [{ bearerAuth: [] }],
          responses: { 200: json("Badges", {
            type: "object",
            properties: {
              badges: { type: "array", items: { type: "object", properties: { badge: { type: "string", enum: [...USER_ROLES] }, unlocked: { type: "boolean" } } } },
              displayed: { type: "string", enum: [...USER_ROLES] },
              progress: { type: "object", properties: { posts: { type: "integer" }, likes: { type: "integer" } } },
              thresholds: { type: "object", properties: { globetrotter: { type: "integer" }, dreamer: { type: "integer" } } },
            },
          }), 401: unauthorized, 500: internalError },
        },
        put: {
          tags: ["Utilisateurs"],
          summary: "Choisir le badge affiché",
          description: "badge null : badge du rôle. Affiché sur le profil, les récits et les commentaires ; le rôle (droits) ne change pas.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(displayedBadgeSchema),
          responses: {
            200: json("Badges à jour", {
            type: "object",
            properties: {
              badges: { type: "array", items: { type: "object", properties: { badge: { type: "string", enum: [...USER_ROLES] }, unlocked: { type: "boolean" } } } },
              displayed: { type: "string", enum: [...USER_ROLES] },
              progress: { type: "object", properties: { posts: { type: "integer" }, likes: { type: "integer" } } },
              thresholds: { type: "object", properties: { globetrotter: { type: "integer" }, dreamer: { type: "integer" } } },
            },
          }),
            400: invalidInput,
            401: unauthorized,
            403: error("Badge pas encore débloqué", ["BADGE_LOCKED"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/users/me/avatar": profileImagePaths("Photo de profil", "Remplace le blobatar partout (navbar, cartes, récits)."),
      "/users/me/notifications": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Centre de notifications : changements faits par les autres membres de mes voyages",
          description: `Les ${NOTIFICATION_LIST_LIMIT} plus récentes (30 jours au plus), seulement pour les voyages dont l'utilisateur est encore membre.`,
          security: [{ bearerAuth: [] }],
          responses: {
            200: json("Notifications et nombre de non lues", {
              type: "object",
              properties: {
                unread: { type: "integer" },
                notifications: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "integer" },
                      kind: { type: "string", enum: [...NOTIFICATION_KINDS] },
                      detail: { type: "string", nullable: true, description: "Titre de l'activité ou jour (AAAA-MM-JJ)" },
                      created_at: { type: "string", format: "date-time" },
                      read: { type: "boolean" },
                      trip: { type: "object", properties: { id: { type: "string", format: "uuid" }, title: { type: "string" } } },
                      actor_name: { type: "string", nullable: true },
                    },
                  },
                },
              },
            }),
            401: unauthorized,
            500: internalError,
          },
        },
        delete: {
          tags: ["Utilisateurs"],
          summary: "Effacer toutes mes notifications",
          security: [{ bearerAuth: [] }],
          responses: { 204: { description: "Effacées" }, 401: unauthorized, 500: internalError },
        },
      },
      "/users/me/trip-passes": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Mes pass voyage (portefeuille) et les offres (pass seul, lot)",
          description:
            "wallet : pass du compte pas encore activés (offerts ou achetés sans voyage), nextExpiry = date limite d'activation la plus proche. " +
            "single / pack : pass seul et lot en vente (BMC_TRIP_PASS_*, BMC_TRIP_PASS_PACK_*), null s'ils ne sont pas configurés.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: json("Mes pass", {
              type: "object",
              properties: {
                wallet: {
                  type: "object",
                  properties: { count: { type: "integer" }, nextExpiry: { type: "string", format: "date-time", nullable: true } },
                },
                single: { type: "object", nullable: true, properties: { priceEur: { type: "number" } } },
                pack: {
                  type: "object",
                  nullable: true,
                  properties: { priceEur: { type: "number" }, size: { type: "integer" }, singlePriceEur: { type: "number" } },
                },
              },
            }),
            401: unauthorized,
            500: internalError,
          },
        },
      },
      "/users/me/trip-passes/checkout": {
        post: {
          tags: ["Utilisateurs"],
          summary: "Commander un pass seul ou un lot de pass, rangés dans « mes pass »",
          description:
            "acceptSales et waiveWithdrawal doivent valoir true (CGV acceptées, renonciation au droit de rétractation), enregistrés avec la commande (24 h) ; " +
            "une commande de voyage en cours est annulée. Renvoie le lien Buy Me a Coffee (BMC_TRIP_PASS_URL ou BMC_TRIP_PASS_PACK_URL). Les pass arrivent " +
            "dans « mes pass » du compte dont l'email a payé (webhook extra_purchase.created, au moins le prix en euros), puis s'activent un par un sur des voyages.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(walletPassCheckoutSchema),
          responses: {
            200: json("Lien de paiement", {
              type: "object",
              properties: { url: { type: "string", format: "uri" }, email: { type: "string", nullable: true } },
            }),
            400: invalidInput,
            401: unauthorized,
            429: exportRateLimited,
            503: error("Pas en vente (non configuré)", ["PASS_UNAVAILABLE"]),
            500: internalError,
          },
        },
      },
      "/users/me/push-subscriptions": {
        post: {
          tags: ["Utilisateurs"],
          summary: "Abonner cet appareil aux notifications du navigateur (push web)",
          description: "endpoint limité aux services de push des navigateurs (Google, Mozilla, Apple, Microsoft). Un même navigateur passe au compte connecté.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(pushSubscriptionSchema),
          responses: { 204: { description: "Abonné" }, 400: invalidInput, 401: unauthorized, 429: tooManyRequests, 500: internalError },
        },
        delete: {
          tags: ["Utilisateurs"],
          summary: "Désabonner cet appareil (déconnexion)",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(pushUnsubscribeSchema),
          responses: { 204: { description: "Désabonné" }, 400: invalidInput, 401: unauthorized, 500: internalError },
        },
      },
      "/users/me/notifications/read": {
        post: {
          tags: ["Utilisateurs"],
          summary: "Marquer toutes mes notifications comme lues",
          security: [{ bearerAuth: [] }],
          responses: { 204: { description: "Marquées comme lues" }, 401: unauthorized, 500: internalError },
        },
      },
      "/users/me/notifications/{id}": {
        delete: {
          tags: ["Utilisateurs"],
          summary: "Effacer une de mes notifications",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
          security: [{ bearerAuth: [] }],
          responses: {
            204: { description: "Effacée" },
            400: invalidInput,
            401: unauthorized,
            404: error("Notification inconnue ou à un autre compte", ["NOT_FOUND"]),
            500: internalError,
          },
        },
      },
      "/users/me/reactions": {
        get: {
          tags: ["Réactions"],
          summary: "Mes réactions sur plusieurs posts (une page du feed)",
          description: "Un seul appel pour toute une page du feed, au lieu d'un appel par post.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "postIds",
              in: "query",
              required: true,
              description: "Ids séparés par des virgules (1 à 50), ex. 12,11,10",
              schema: { type: "string", pattern: "^[1-9][0-9]{0,9}(,[1-9][0-9]{0,9})*$" },
            },
          ],
          responses: {
            200: json("Réactions de l'utilisateur", {
              type: "object",
              properties: {
                reactions: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      postId: { type: "integer" },
                      likeCount: { type: "integer", minimum: 0 },
                      liked: { type: "boolean" },
                      saved: { type: "boolean" },
                    },
                  },
                },
              },
            }),
            400: invalidInput,
            401: unauthorized,
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/users/me/collections": {
        get: {
          tags: ["Réactions"],
          summary: "Mes collections de récits enregistrés",
          description: "Collections privées (jamais montrées sur le profil public), dans l'ordre de création.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "postId", in: "query", required: false, description: "Récit dont on veut savoir s'il est dans chaque collection", schema: { type: "integer", minimum: 1 } }],
          responses: { 200: json("Collections", {
                type: "object",
                properties: {
                  collections: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "integer" },
                        name: { type: "string" },
                        count: { type: "integer", description: "Récits encore visibles" },
                        contains: { type: "boolean", description: "Contient le récit postId (false sans postId)" },
                      },
                    },
                  },
                },
              }), 400: invalidInput, 401: unauthorized, 500: internalError },
        },
        post: {
          tags: ["Réactions"],
          summary: "Créer une collection",
          description: "Nom unique pour l'utilisateur (409 COLLECTION_EXISTS), 20 collections au plus (409 COLLECTION_LIMIT).",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "postId", in: "query", required: false, description: "Récit dont on veut savoir s'il est dans chaque collection", schema: { type: "integer", minimum: 1 } }],
          requestBody: requestBody(createCollectionSchema),
          responses: {
            201: json("Collections à jour", {
                type: "object",
                properties: {
                  collections: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "integer" },
                        name: { type: "string" },
                        count: { type: "integer", description: "Récits encore visibles" },
                        contains: { type: "boolean", description: "Contient le récit postId (false sans postId)" },
                      },
                    },
                  },
                },
              }),
            400: invalidInput,
            401: unauthorized,
            409: error("Nom déjà pris ou limite atteinte", ["COLLECTION_EXISTS", "COLLECTION_LIMIT"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/users/me/collections/{id}": {
        delete: {
          tags: ["Réactions"],
          summary: "Supprimer une collection",
          description: "Ses récits restent enregistrés. Collection d'un autre utilisateur : 404.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
          responses: { 200: json("Collections à jour", {
                type: "object",
                properties: {
                  collections: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "integer" },
                        name: { type: "string" },
                        count: { type: "integer", description: "Récits encore visibles" },
                        contains: { type: "boolean", description: "Contient le récit postId (false sans postId)" },
                      },
                    },
                  },
                },
              }), 401: unauthorized, 404: error("Collection introuvable", ["NOT_FOUND"]), 429: tooManyRequests, 500: internalError },
        },
      },
      "/users/me/collections/{id}/posts/{postId}": {
        put: {
          tags: ["Réactions"],
          summary: "Ranger un récit dans une collection",
          description: "Enregistre aussi le récit (post_save). Récit masqué ou collection d'un autre utilisateur : 404.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }, { name: "postId", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
          responses: { 200: json("Collections à jour (contains pour ce récit)", {
                type: "object",
                properties: {
                  collections: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "integer" },
                        name: { type: "string" },
                        count: { type: "integer", description: "Récits encore visibles" },
                        contains: { type: "boolean", description: "Contient le récit postId (false sans postId)" },
                      },
                    },
                  },
                },
              }), 401: unauthorized, 404: error("Récit ou collection introuvable", ["NOT_FOUND"]), 429: tooManyRequests, 500: internalError },
        },
        delete: {
          tags: ["Réactions"],
          summary: "Retirer un récit d'une collection",
          description: "Le récit reste enregistré ; retirer l'enregistrement (DELETE /posts/{id}/save) le retire de toutes les collections.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }, { name: "postId", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
          responses: { 200: json("Collections à jour", {
                type: "object",
                properties: {
                  collections: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "integer" },
                        name: { type: "string" },
                        count: { type: "integer", description: "Récits encore visibles" },
                        contains: { type: "boolean", description: "Contient le récit postId (false sans postId)" },
                      },
                    },
                  },
                },
              }), 401: unauthorized, 404: error("Récit absent de la collection", ["NOT_FOUND"]), 429: tooManyRequests, 500: internalError },
        },
      },
      "/users/me/creator-request": {
        post: {
          tags: ["Utilisateurs"],
          summary: "Demander le statut de créateur",
          description:
            "Dès 5 récits visibles (sinon 403 NOT_ELIGIBLE) ; une seule demande en attente (409 REQUEST_PENDING), jamais pour " +
            "un créateur (409 ALREADY_CREATOR). Un admin accepte ou refuse ; accordé, le statut est gardé même sous 5 récits.",
          security: [{ bearerAuth: [] }],
          responses: {
            201: json("Statut à jour (request : pending)", {
              type: "object",
              properties: {
                creator: { type: "boolean" },
                stories: { type: "integer" },
                eligible: { type: "boolean" },
                request: { type: "string", enum: ["pending", "approved", "rejected"], nullable: true },
                min: { type: "integer" },
              },
            }),
            401: unauthorized,
            403: error("Moins de 5 récits visibles", ["NOT_ELIGIBLE"]),
            409: error("Demande déjà en attente, ou déjà créateur", ["REQUEST_PENDING", "ALREADY_CREATOR"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/users/me/stats": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Vues de mes récits (profil créateur)",
          description:
            "Réservé aux créateurs (statut accordé par un admin, sinon 403 CREATOR_REQUIRED). Compteurs anonymes par jour : " +
            "jamais qui a lu ; les vues de l'auteur ne comptent pas. stories : 10 récits les plus vus sur 30 jours.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: json("Statistiques", {
              type: "object",
              properties: {
                views30d: { type: "integer" },
                viewsTotal: { type: "integer" },
                stories: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: { id: { type: "integer" }, title: { type: "string" }, slug: { type: "string" }, views_30d: { type: "integer" }, views_total: { type: "integer" } },
                  },
                },
              },
            }),
            401: unauthorized,
            403: error("Pas encore créateur", ["CREATOR_REQUIRED"]),
            500: internalError,
          },
        },
      },
      "/users/{username}": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Profil public d'un utilisateur (sans compte)",
          description:
            "Profil privé : `isPrivate: true` et l'identité seule (nom, pseudo, avatar). Sinon : récits visibles " +
            "(jamais masqués ni en attente de modération), et enregistrés uniquement si l'utilisateur les montre " +
            "(`saved: null` sinon). Jamais les itinéraires IA, l'email ni les réglages.",
          parameters: [
            { name: "username", in: "path", required: true, schema: { type: "string", pattern: "^[a-z0-9_]{3,30}$" } },
          ],
          responses: {
            200: json("Profil public", {
              type: "object",
              properties: {
                isPrivate: { type: "boolean" },
                user: publicUser,
                stories: { type: "array", items: postSummary, description: "Absent si profil privé" },
                storyCount: { type: "integer", description: "Absent si profil privé" },
                saved: { type: "array", nullable: true, items: postSummary, description: "null si non partagés" },
                countries: { type: "array", items: { type: "string" }, description: "Pays des voyages terminés (codes ISO) ; absent si profil privé. Jamais les villes ni les dates" },
              },
            }),
            400: invalidInput,
            404: error("Pseudo inconnu ou compte banni (réponse identique)", ["NOT_FOUND"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/users/me": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Mon profil et mes récits publiés",
          security: [{ bearerAuth: [] }],
          responses: {
            200: json("Profil", {
              type: "object",
              properties: {
                user: profileUser,
                stories: { type: "array", items: postSummary, description: "12 plus récents" },
                storyCount: { type: "integer" },
                saved: { type: "array", items: postSummary, description: "Voyages enregistrés (48 plus récents), avec leur auteur" },
                world: {
                  type: "object",
                  description: "Ma carte du monde : pays et villes des voyages terminés (créés ou rejoints), sans dates",
                  properties: {
                    countries: { type: "array", items: { type: "string" } },
                    cities: {
                      type: "array",
                      items: { type: "object", properties: { name: { type: "string" }, latitude: { type: "number" }, longitude: { type: "number" } } },
                    },
                  },
                },
              },
            }),
            401: unauthorized,
            500: internalError,
          },
        },
        patch: {
          tags: ["Utilisateurs"],
          summary: "Modifier mon profil",
          description:
            "L'utilisateur modifié est toujours celui du token : impossible de modifier un autre compte. bio et links (profil " +
            "créateur, publics) : réservés aux créateurs (statut accordé par un admin, sinon 403 CREATOR_REQUIRED ; les effacer reste " +
            "possible) ; bio passée au filtre de mots bannis (422 CONTENT_REJECTED) ; links : https, 4 au plus, réseaux connus " +
            "(src/lib/creator.ts) et un seul autre site, sinon 400.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(updateProfileSchema),
          responses: {
            200: json("Profil mis à jour", { type: "object", properties: { user: profileUser } }),
            400: invalidInput,
            401: unauthorized,
            403: error("Biographie ou liens sans être créateur", ["CREATOR_REQUIRED"]),
            409: error("Pseudo déjà pris", ["USERNAME_TAKEN"]),
            422: error("Biographie refusée par la modération (motif non communiqué)", ["CONTENT_REJECTED"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
        delete: {
          tags: ["Utilisateurs"],
          summary: "Supprimer mon compte",
          description:
            "Mot de passe actuel exigé (rate limit du login). Récits, photos, likes, sessions et voyages non partagés supprimés ; " +
            "chaque voyage partagé passe au plus ancien éditeur (sinon lecteur) non banni. Nom gardé sur les dépenses des " +
            "voyages des autres, pass voyage et dons gardés sans lien avec le compte ni email du paiement (obligations comptables), " +
            "pass non activés retirés. Trace sans donnée personnelle (account_deletion). Un admin doit d'abord être rétrogradé.",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(deleteAccountSchema),
          responses: {
            204: { description: "Compte supprimé" },
            400: invalidInput,
            401: unauthorized,
            403: error("Mot de passe incorrect, ou compte admin", ["INVALID_CREDENTIALS", "ADMIN_ACCOUNT"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/users/me/deletion": {
        get: {
          tags: ["Utilisateurs"],
          summary: "Conséquences de la suppression de mon compte",
          description:
            "Nombre de voyages transmis à un membre (ownedShared), supprimés (ownedAlone), de voyages des autres quittés (memberOf) " +
            "et de pass non activés perdus (walletPasses).",
          security: [{ bearerAuth: [] }],
          responses: {
            200: json("Conséquences", {
              type: "object",
              properties: {
                ownedShared: { type: "integer" },
                ownedAlone: { type: "integer" },
                memberOf: { type: "integer" },
                walletPasses: { type: "integer" },
              },
            }),
            401: unauthorized,
            500: internalError,
          },
        },
      },
      "/posts/{id}/report": {
        post: {
          tags: ["Posts"],
          summary: "Signaler un récit à la modération",
          description: "Motif facultatif (500 caractères). Signaler deux fois le même récit n'a pas d'effet de plus.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
          requestBody: requestBody(reportPostSchema),
          responses: {
            204: { description: "Signalement enregistré" },
            400: error("Champ invalide, ou signalement de son propre récit", ["INVALID_INPUT", "OWN_POST"]),
            401: unauthorized,
            403: error("Compte banni", ["FORBIDDEN"]),
            404: error("Récit introuvable", ["NOT_FOUND"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/tickets": {
        get: {
          tags: ["Support"],
          summary: "Mes tickets (50 plus récents)",
          security: [{ bearerAuth: [] }],
          responses: {
            200: json("Tickets", { type: "object", properties: { tickets: { type: "array", items: { type: "object" } } } }),
            401: unauthorized,
            500: internalError,
          },
        },
        post: {
          tags: ["Support"],
          summary: "Ouvrir un ticket",
          description:
            "État initial « open ». L'avancement (open → in_progress → resolved) est changé par un admin. category : trip_pass, bug, report, " +
            "account ou other ; trip_pass prévient tous les admins par email (texte fixe : numéro du ticket et pseudo, jamais le message).",
          security: [{ bearerAuth: [] }],
          requestBody: requestBody(createTicketSchema),
          responses: {
            201: json("Ticket créé", { type: "object" }),
            400: invalidInput,
            401: unauthorized,
            403: error("Compte banni", ["FORBIDDEN"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/posts/{id}/comments": {
        get: {
          tags: ["Posts"],
          summary: "Commentaires d'un récit (public)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
          responses: {
            200: json("Du plus ancien au plus récent (200 max)", { type: "object", properties: { comments: { type: "array", items: { type: "object" } } } }),
            400: invalidInput,
            404: error("Récit introuvable ou masqué", ["NOT_FOUND"]),
            500: internalError,
          },
        },
        post: {
          tags: ["Posts"],
          summary: "Commenter un récit",
          description: "Connecté et non banni. Texte vérifié par la modération IA (refus → 422 avec les motifs).",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
          requestBody: requestBody(createCommentSchema),
          responses: {
            201: json("Commentaire créé", { type: "object", properties: { comment: { type: "object" } } }),
            400: invalidInput,
            401: unauthorized,
            403: error("Compte banni", ["FORBIDDEN"]),
            404: error("Récit introuvable ou masqué", ["NOT_FOUND"]),
            422: error("Refusé par la modération (motif non communiqué)", ["CONTENT_REJECTED"]),
            429: tooManyRequests,
            500: internalError,
          },
        },
      },
      "/posts/{id}/comments/{commentId}": {
        delete: {
          tags: ["Posts"],
          summary: "Supprimer un commentaire",
          description: "Par son auteur, ou par un admin (action inscrite au journal).",
          security: [{ bearerAuth: [] }],
          parameters: ["id", "commentId"].map((name) => ({ name, in: "path", required: true, schema: { type: "integer", minimum: 1 } })),
          responses: { 204: { description: "Supprimé" }, 400: invalidInput, 401: unauthorized, 404: error("Introuvable ou pas à vous", ["NOT_FOUND"]), 500: internalError },
        },
      },
      "/admin/dashboard": {
        get: adminRoute("Tableau de bord", { description: "Compteurs, signalements en attente, requêtes IA des 7 derniers jours, dernières inscriptions." }),
      },
      "/admin/users": {
        get: adminRoute("Utilisateurs", { query: searchQuery, description: "Recherche par pseudo ou nom. Jamais d'email ni de hash." }),
      },
      "/admin/users/{id}": {
        patch: adminRoute("Changer le rôle / bannir", {
          params: [userIdParam],
          body: adminUpdateUserSchema,
          conflict: true,
          description: "Bannir coupe toutes les sessions (refresh tokens révoqués, connexion refusée).",
        }),
        delete: adminRoute("Supprimer un compte", {
          params: [userIdParam],
          ok: noContent,
          conflict: true,
          description:
            "Récits, photos et voyages non partagés supprimés avec lui ; chaque voyage partagé passe au plus ancien éditeur (sinon " +
            "lecteur) non banni. Pass voyage et dons gardés sans lien avec lui. Inscrit au journal.",
        }),
      },
      "/admin/posts": {
        get: adminRoute("Récits (masqués compris)", {
          query: [...searchQuery, { name: "visibility", in: "query", schema: { type: "string", enum: ["all", "visible", "hidden"], default: "all" } }],
        }),
      },
      "/admin/posts/{id}": {
        patch: adminRoute("Masquer / réafficher un récit", { params: [numericIdParam("id")], body: adminUpdatePostSchema, description: "Masquer règle aussi ses signalements ouverts." }),
        delete: adminRoute("Supprimer un récit", { params: [numericIdParam("id")], ok: noContent }),
      },
      "/admin/reports": {
        get: adminRoute("Signalements en attente", { description: "Regroupés par récit, du plus signalé au moins signalé." }),
      },
      "/admin/reports/{postId}": {
        patch: adminRoute("Classer sans suite", { params: [numericIdParam("postId")], body: adminCloseReportsSchema, ok: noContent }),
      },
      "/admin/tickets": {
        get: adminRoute("Tickets de support", {
          description: "Ouverts d'abord, les plus anciens en premier. 50 par page. Jamais l'email de l'auteur.",
          query: [
            { name: "status", in: "query", schema: { type: "string", enum: ["all", ...TICKET_STATUSES], default: "all" } },
            { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 } },
          ],
        }),
      },
      "/admin/tickets/{id}": {
        patch: adminRoute("Changer l'état, la priorité ou les assignés d'un ticket", {
          params: [numericIdParam("id")],
          body: adminUpdateTicketSchema,
          ok: noContent,
          description:
            "L'état est vu par l'auteur du ticket, la priorité et les assignés restent internes à l'administration. " +
            `assigneeIds : liste complète (remplace la précédente, ${TICKET_MAX_ASSIGNEES} au plus), admins actifs uniquement (GET /admin/assignees), sinon 400. ` +
            "Inscrit au journal (avant / après ; ajoutés / retirés).",
        }),
      },
      "/admin/tickets/board": {
        get: adminRoute("Kanban du support", {
          description:
            "Tous les tickets non clôturés (300 au plus, plus anciens d'abord) et les 30 derniers clôturés. Colonnes : open → À faire, " +
            "in_progress → En cours, resolved → Fait, closed → Clôturé ; déplacer un ticket = PATCH /admin/tickets/{id} (état vu par l'utilisateur).",
        }),
      },
      "/admin/assignees": {
        get: adminRoute("Admins assignables à un ticket", {
          description: "Admins actifs (non bannis) : id, pseudo, nom affiché, avatar. Jamais d'email.",
        }),
      },
      "/admin/dev-tickets": {
        get: adminRoute("Kanban du développement", {
          description: "Tickets internes de l'équipe : tous les non clôturés (priorité haute d'abord) et les 30 derniers clôturés. Visibles des admins seulement.",
        }),
        post: adminRoute("Créer un ticket de développement", {
          body: createDevTicketSchema,
          ok: { 201: json("Créé", { type: "object", properties: { id: { type: "integer" } } }) },
          description: "Créé dans la colonne « À faire ». Inscrit au journal.",
        }),
      },
      "/admin/dev-tickets/{id}": {
        patch: adminRoute("Modifier ou déplacer un ticket de développement", {
          params: [numericIdParam("id")],
          body: updateDevTicketSchema,
          ok: noContent,
          description:
            "status : todo, in_progress, done ou closed. " +
            `assigneeIds : liste complète (remplace la précédente, ${TICKET_MAX_ASSIGNEES} au plus), admins actifs uniquement. Inscrit au journal.`,
        }),
        delete: adminRoute("Supprimer un ticket de développement", { params: [numericIdParam("id")], ok: noContent, description: "Inscrit au journal." }),
      },
      "/admin/trip-passes": {
        get: adminRoute("Pass voyage : achats à rattacher, pass actifs et pass des comptes", {
          description:
            "Achat à rattacher : payé avec un email sans compte Biirb (avec un compte, il va dans ses pass). wallet : pass possédés par un " +
            "compte, pas encore activés (expires_at : date limite). Email jamais renvoyé, seulement un aperçu masqué.",
        }),
        post: adminRoute("Rattacher un achat à un voyage, ou offrir un pass", {
          body: adminGrantTripPassSchema,
          ok: noContent,
          description:
            "passId : rattache l'achat si payerEmail (déclaré par l'acheteur) correspond à l'empreinte de l'email du paiement, sinon 409 EMAIL_MISMATCH. " +
            "Sans passId : pass offert. 404 TRIP_NOT_FOUND, 409 PASS_ALREADY_ACTIVE. Inscrit au journal.",
          conflict: true,
        }),
      },
      "/admin/trip-passes/wallet": {
        post: adminRoute("Offrir des pass à un compte", {
          body: adminGiftWalletPassesSchema,
          ok: noContent,
          description:
            "Pass rangés dans « mes pass » du compte (non banni), qu'il active lui-même sur un voyage dont il est éditeur. " +
            "expiresOn : dernier jour d'activation (heure de Paris), sinon aucune limite. 404 USER_NOT_FOUND. Inscrit au journal.",
        }),
      },
      "/admin/campaigns": {
        get: adminRoute("Campagnes d'inscription", {
          description: "status : upcoming, active ou ended (calculé). accounts, passes, activated : comptes crédités, pass donnés, pass activés.",
        }),
        post: adminRoute("Créer une campagne d'inscription", {
          body: adminCreateCampaignSchema,
          ok: noContent,
          description:
            "Jours de Paris inclus. Pendant la période, chaque nouveau compte reçoit passCount pass dans « mes pass », à activer avant passExpiresOn (inclus) s'il est donné. " +
            "Commence aujourd'hui : à partir de maintenant. 409 CAMPAIGN_OVERLAP : une seule campagne à la fois. Inscrit au journal.",
          conflict: true,
        }),
      },
      "/admin/creators": {
        get: adminRoute("Statut créateur : demandes en attente et créateurs", {
          description: "requests : demandes en attente (les plus anciennes d'abord, comptes bannis exclus) ; creators : comptes créateurs. stories : récits visibles.",
        }),
      },
      "/admin/creators/requests/{id}": {
        patch: adminRoute("Accepter ou refuser une demande de statut créateur", {
          params: [numericIdParam("id")],
          body: adminCreatorDecisionSchema,
          ok: noContent,
          description: "Acceptée : le compte devient créateur. Demande déjà traitée ou inconnue : 404. Inscrit au journal.",
        }),
      },
      "/admin/creators/{userId}": {
        delete: adminRoute("Retirer le statut créateur", {
          params: [{ name: "userId", schema: { type: "string", format: "uuid" } }],
          ok: noContent,
          description: "Biographie et liens restent enregistrés mais ne sont plus montrés ; le compte peut redemander. Pas créateur : 404. Inscrit au journal.",
        }),
      },
      "/admin/campaigns/{id}": {
        delete: adminRoute("Terminer (en cours) ou supprimer (à venir) une campagne", {
          params: [numericIdParam("id")],
          ok: noContent,
          description: "Les pass déjà donnés restent à leurs comptes. Campagne terminée : 404. Inscrit au journal.",
        }),
      },
      "/admin/sales": {
        get: adminRoute("Ventes d'une période (pass voyage et dons)", {
          query: [
            { name: "from", in: "query", required: false, schema: { type: "string", format: "date" } },
            { name: "to", in: "query", required: false, schema: { type: "string", format: "date" } },
          ],
          description:
            "Jours de Paris, 30 derniers jours par défaut, un an au plus. Par devise : nombre, brut, remboursements (comptés à part). " +
            "gifts : pass offerts. pending : achats à rattacher et commandes ouvertes (24 h). conversion : voyages créés dans la " +
            "période et part avec un pass payé. Pas de paiements échoués : Buy Me a Coffee n'envoie que les paiements réussis.",
        }),
      },
      "/admin/users/{id}/transactions": {
        get: adminRoute("Transactions d'un compte (support)", {
          params: [userIdParam],
          description: "Pass voyage (état, voyage concerné) et dons, 100 au plus, références Buy Me a Coffee (transaction_url : lien vers la " +
            "transaction si BMC_TRANSACTION_URL est configurée). Aucun email ni donnée bancaire. Remboursement fait chez Buy Me a Coffee, jamais par l'API.",
        }),
      },
      "/admin/trip-passes/{id}": {
        delete: adminRoute("Retirer un pass voyage", { params: [numericIdParam("id")], ok: noContent, description: "Inscrit au journal." }),
      },
      "/admin/archetypes": {
        get: adminRoute("Types de récit (actifs ou non)", {}),
        post: adminRoute("Créer un type de récit", { body: createArchetypeSchema, ok: { 201: json("Créé", { type: "object" }) }, conflict: true }),
      },
      "/admin/archetypes/{id}": {
        patch: adminRoute("Modifier / (dés)activer un type de récit", { params: [numericIdParam("id")], body: updateArchetypeSchema, conflict: true }),
      },
      "/admin/settings": {
        get: adminRoute("Réglages de l'IA", {}),
        patch: adminRoute("Couper l'IA / changer le plafond global", { body: adminUpdateSettingsSchema }),
      },
      "/admin/banned-words": {
        get: adminRoute("Mots bannis (modération du texte)", {}),
        post: adminRoute("Bannir un terme", { body: adminCreateBannedWordSchema, ok: { 201: json("Ajouté", { type: "object" }) }, conflict: true }),
      },
      "/admin/banned-words/{id}": {
        delete: adminRoute("Retirer un terme", { params: [numericIdParam("id")], ok: noContent }),
      },
      "/admin/actions": {
        get: adminRoute("Journal des actions admin", {
          description: "200 dernières actions. Remboursements reçus par le webhook : admin null, target_type payment (trip_pass.refund, donation.refund).",
        }),
      },
    },
  };
}
