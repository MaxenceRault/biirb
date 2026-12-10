import "server-only";
import { z } from "zod";
import { logError } from "@/server/logger";

// Variables d'environnement validées au premier appel (lecture paresseuse : le build n'en a pas besoin).
// L'erreur nomme la variable, jamais sa valeur.

// Format de jose, ex. « 1h ».
const duration = z.string().regex(/^\d+[smhd]$/);
const count = z.coerce.number().int().positive();
const seconds = z.coerce.number().int().positive();

const envSchema = z.object({
  // Obligatoires, sauf en mode test de bout en bout (E2E_DATABASE_URL).
  CLOUD_SQL_INSTANCE: z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+:[a-z0-9-]+$/).optional(),
  DB_USER: z.string().min(1).optional(),
  DB_NAME: z.string().min(1).optional(),
  // Tests de bout en bout (Playwright, CI) : Postgres local jetable, services externes simulés (Gemini, bucket,
  // taux de change, météo). Refusé sur Cloud Run et hors de localhost (voir e2eDatabaseUrl).
  E2E_DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }).optional(),
  JWT_SECRET: z.string().min(32),
  // Distincte de JWT_SECRET : un access token ne peut pas servir de refresh token.
  JWT_REFRESH_SECRET: z.string().min(32),

  JWT_EXPIRES_IN: duration.default("1h"),
  REFRESH_TOKEN_REMEMBER_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  REFRESH_TOKEN_SESSION_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  // Réponse du refresh perdue (coupure réseau) : l'ancien token reste accepté ce temps-là. 0 : jamais.
  REFRESH_TOKEN_GRACE_SECONDS: z.coerce.number().int().min(0).max(300).default(60),
  LOGIN_DEVICE_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  // ≥ 10 (règle du projet) ; au-delà de 14, chaque connexion devient très lente.
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),

  // Proxys de confiance (Cloud Run : 1) : seules leurs entrées de X-Forwarded-For sont fiables.
  TRUSTED_PROXY_HOPS: z.coerce.number().int().min(1).max(5).default(1),

  // Gemini sur Vertex AI (auth IAM, aucune clé). Optionnelles : sans elles, seules les fonctions IA échouent.
  GCP_PROJECT_ID: z.string().regex(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/).optional(),
  VERTEX_LOCATION: z.string().regex(/^[a-z0-9-]+$/).optional(),

  RATE_LIMIT_LOGIN_MAX: count.default(5),
  RATE_LIMIT_LOGIN_WINDOW_SECONDS: seconds.default(15 * 60),
  // Par email, quelle que soit l'IP : contre le bruteforce réparti.
  RATE_LIMIT_LOGIN_EMAIL_MAX: count.default(10),
  RATE_LIMIT_LOGIN_EMAIL_WINDOW_SECONDS: seconds.default(15 * 60),
  RATE_LIMIT_REFRESH_MAX: count.default(300),
  RATE_LIMIT_REFRESH_WINDOW_SECONDS: seconds.default(15 * 60),
  RATE_LIMIT_REGISTER_MAX: count.default(5),
  RATE_LIMIT_REGISTER_WINDOW_SECONDS: seconds.default(15 * 60),
  // Mot de passe oublié : par IP, et par email visé (une boîte mail ne peut pas être inondée de liens).
  RATE_LIMIT_FORGOT_PASSWORD_MAX: count.default(5),
  RATE_LIMIT_FORGOT_PASSWORD_WINDOW_SECONDS: seconds.default(15 * 60),
  RATE_LIMIT_FORGOT_PASSWORD_EMAIL_MAX: count.default(3),
  RATE_LIMIT_FORGOT_PASSWORD_EMAIL_WINDOW_SECONDS: seconds.default(60 * 60),
  RATE_LIMIT_RESET_PASSWORD_MAX: count.default(10),
  RATE_LIMIT_RESET_PASSWORD_WINDOW_SECONDS: seconds.default(15 * 60),
  // Durée de validité du lien de réinitialisation.
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  RATE_LIMIT_LOCATIONS_MAX: count.default(60),
  RATE_LIMIT_LOCATIONS_WINDOW_SECONDS: seconds.default(60),
  RATE_LIMIT_POST_CREATE_MAX: count.default(10),
  RATE_LIMIT_POST_CREATE_WINDOW_SECONDS: seconds.default(60 * 60),
  RATE_LIMIT_FEED_MAX: count.default(120),
  RATE_LIMIT_FEED_WINDOW_SECONDS: seconds.default(60),
  RATE_LIMIT_POST_EDIT_MAX: count.default(30),
  RATE_LIMIT_POST_EDIT_WINDOW_SECONDS: seconds.default(15 * 60),
  RATE_LIMIT_POST_REACT_MAX: count.default(60),
  RATE_LIMIT_POST_REACT_WINDOW_SECONDS: seconds.default(60),
  RATE_LIMIT_POST_VIEW_MAX: count.default(300),
  RATE_LIMIT_POST_VIEW_WINDOW_SECONDS: seconds.default(60 * 60),
  RATE_LIMIT_PROFILE_VIEW_MAX: count.default(120),
  RATE_LIMIT_PROFILE_VIEW_WINDOW_SECONDS: seconds.default(60),
  RATE_LIMIT_PROFILE_UPDATE_MAX: count.default(10),
  RATE_LIMIT_PROFILE_UPDATE_WINDOW_SECONDS: seconds.default(15 * 60),
  RATE_LIMIT_DATA_EXPORT_MAX: count.default(3),
  RATE_LIMIT_DATA_EXPORT_WINDOW_SECONDS: seconds.default(60 * 60),
  RATE_LIMIT_REPORT_MAX: count.default(10),
  RATE_LIMIT_REPORT_WINDOW_SECONDS: seconds.default(60 * 60),
  RATE_LIMIT_TICKET_MAX: count.default(5),
  RATE_LIMIT_TICKET_WINDOW_SECONDS: seconds.default(60 * 60),
  RATE_LIMIT_COMMENT_MAX: count.default(20),
  RATE_LIMIT_COMMENT_WINDOW_SECONDS: seconds.default(15 * 60),
  RATE_LIMIT_ADMIN_MAX: count.default(120),
  RATE_LIMIT_ADMIN_WINDOW_SECONDS: seconds.default(60),
  // Quota IA par utilisateur et par jour (heure de Paris), admins exclus ; compteur en base (ai_usage).
  AI_DAILY_LIMIT_PER_USER: count.default(15),
  // Appels IA sur un voyage qui a le pass voyage (même compteur journalier, plafond plus haut).
  AI_DAILY_LIMIT_TRIP_PASS: count.default(100),
  // IA du planificateur, par utilisateur : génération d'un côté, discussion de l'autre.
  RATE_LIMIT_TRIP_AI_MAX: count.default(20),
  RATE_LIMIT_TRIP_AI_WINDOW_SECONDS: seconds.default(60 * 60),
  RATE_LIMIT_TRIP_CHAT_MAX: count.default(30),
  RATE_LIMIT_TRIP_CHAT_WINDOW_SECONDS: seconds.default(60 * 60),
  // Partage d'un voyage, par utilisateur : invitations (un pseudo inconnu est signalé : limite l'énumération) et liens rejoints.
  RATE_LIMIT_TRIP_SHARE_MAX: count.default(30),
  RATE_LIMIT_TRIP_SHARE_WINDOW_SECONDS: seconds.default(15 * 60),
  // Écritures sur les dépenses d'un voyage, par utilisateur (une devise étrangère appelle l'API de taux de change).
  RATE_LIMIT_TRIP_EXPENSE_MAX: count.default(120),
  RATE_LIMIT_TRIP_EXPENSE_WINDOW_SECONDS: seconds.default(15 * 60),
  // Exports PDF / .ics et commandes du pass voyage, par utilisateur : un PDF se calcule sur l'unique instance.
  RATE_LIMIT_TRIP_EXPORT_MAX: count.default(20),
  RATE_LIMIT_TRIP_EXPORT_WINDOW_SECONDS: seconds.default(15 * 60),
  // Temps de trajet d'un jour, par utilisateur : chaque affichage peut appeler OpenRouteService (quota journalier).
  RATE_LIMIT_TRIP_TRAVEL_MAX: count.default(60),
  RATE_LIMIT_TRIP_TRAVEL_WINDOW_SECONDS: seconds.default(15 * 60),
  RATE_LIMIT_TRIP_WEATHER_MAX: count.default(60),
  RATE_LIMIT_TRIP_WEATHER_WINDOW_SECONDS: seconds.default(15 * 60),
}).superRefine((env, context) => {
  if (env.E2E_DATABASE_URL) return;
  for (const name of ["CLOUD_SQL_INSTANCE", "DB_USER", "DB_NAME"] as const) {
    if (!env[name]) context.addIssue({ code: "custom", path: [name], message: "obligatoire" });
  }
}).refine((env) => env.JWT_REFRESH_SECRET !== env.JWT_SECRET, {
  path: ["JWT_REFRESH_SECRET"],
  message: "doit être différente de JWT_SECRET",
});

export type RateLimit = { max: number; windowMs: number };

export type ServerConfig = {
  // url : mode test de bout en bout seulement (Postgres local).
  db: { kind: "cloudsql"; instanceConnectionName: string; user: string; database: string } | { kind: "url"; url: string };
  // Mode test de bout en bout : services externes simulés.
  e2e: boolean;
  jwtSecret: string;
  jwtRefreshSecret: string;
  jwtExpiresIn: string;
  refreshTokenTtlMs: { remember: number; session: number };
  refreshTokenGraceSeconds: number;
  loginDeviceTtlSeconds: number;
  bcryptSaltRounds: number;
  passwordResetTtlMs: number;
  trustedProxyHops: number;
  // null : IA non configurée.
  vertex: { project: string; location: string } | null;
  aiDailyLimitPerUser: number;
  aiDailyLimitTripPass: number;
  rateLimits: Record<
    "login" | "loginEmail" | "refresh" | "register" | "forgotPassword" | "forgotPasswordEmail" | "resetPassword" | "locations" | "feed" | "postCreate" | "postEdit" | "postReact" | "postView" | "profileView" | "profileUpdate" | "dataExport" | "report" | "ticket" | "admin" | "comment" | "tripAi" | "tripChat" | "tripShare" | "tripExpense" | "tripExport" | "tripTravel" | "tripWeather",
    RateLimit
  >;
};

let config: ServerConfig | null = null;

// Garde-fou : le mode test (services simulés, base sans IAM) ne démarre jamais sur Cloud Run (K_SERVICE y est
// toujours défini) ni vers une base qui n'est pas sur cette machine.
function e2eDatabaseUrl(url: string) {
  const host = new URL(url).hostname;
  if (process.env.K_SERVICE || !["localhost", "127.0.0.1"].includes(host)) {
    logError("config", "E2E_DATABASE_URL refusée : hors de localhost ou sur Cloud Run");
    throw new Error("Configuration invalide : E2E_DATABASE_URL");
  }
  return url;
}

// Mode test : emails, mesure d'audience, trajets et notifications push coupés, même si .env.local les configure
// (aucun vrai email ni événement envoyé par un test). Lu sans valider le reste : ces lectures servent aussi au build.
function inE2eMode() {
  return Boolean(process.env.E2E_DATABASE_URL);
}

// Mode test de bout en bout (services externes simulés) : jamais en production (voir e2eDatabaseUrl).
export function isE2eMode() {
  return getConfig().e2e;
}

export function getConfig(): ServerConfig {
  if (config) return config;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    // Log ici : l'erreur peut être masquée plus haut (ex. simple 401).
    logError("config", `invalid env: ${names}`);
    throw new Error(`Configuration invalide ou manquante : ${names}`);
  }

  const env = parsed.data;
  const rateLimit = (max: number, windowSeconds: number) => ({ max, windowMs: windowSeconds * 1000 });

  config = {
    db: env.E2E_DATABASE_URL
      ? { kind: "url", url: e2eDatabaseUrl(env.E2E_DATABASE_URL) }
      : { kind: "cloudsql", instanceConnectionName: env.CLOUD_SQL_INSTANCE!, user: env.DB_USER!, database: env.DB_NAME! },
    e2e: Boolean(env.E2E_DATABASE_URL),
    jwtSecret: env.JWT_SECRET,
    jwtRefreshSecret: env.JWT_REFRESH_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    refreshTokenTtlMs: {
      remember: env.REFRESH_TOKEN_REMEMBER_DAYS * 24 * 60 * 60 * 1000,
      session: env.REFRESH_TOKEN_SESSION_HOURS * 60 * 60 * 1000,
    },
    refreshTokenGraceSeconds: env.REFRESH_TOKEN_GRACE_SECONDS,
    loginDeviceTtlSeconds: env.LOGIN_DEVICE_DAYS * 24 * 60 * 60,
    bcryptSaltRounds: env.BCRYPT_SALT_ROUNDS,
    passwordResetTtlMs: env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
    trustedProxyHops: env.TRUSTED_PROXY_HOPS,
    vertex:
      env.GCP_PROJECT_ID && env.VERTEX_LOCATION ? { project: env.GCP_PROJECT_ID, location: env.VERTEX_LOCATION } : null,
    aiDailyLimitPerUser: env.AI_DAILY_LIMIT_PER_USER,
    aiDailyLimitTripPass: env.AI_DAILY_LIMIT_TRIP_PASS,
    rateLimits: {
      login: rateLimit(env.RATE_LIMIT_LOGIN_MAX, env.RATE_LIMIT_LOGIN_WINDOW_SECONDS),
      loginEmail: rateLimit(env.RATE_LIMIT_LOGIN_EMAIL_MAX, env.RATE_LIMIT_LOGIN_EMAIL_WINDOW_SECONDS),
      refresh: rateLimit(env.RATE_LIMIT_REFRESH_MAX, env.RATE_LIMIT_REFRESH_WINDOW_SECONDS),
      register: rateLimit(env.RATE_LIMIT_REGISTER_MAX, env.RATE_LIMIT_REGISTER_WINDOW_SECONDS),
      forgotPassword: rateLimit(env.RATE_LIMIT_FORGOT_PASSWORD_MAX, env.RATE_LIMIT_FORGOT_PASSWORD_WINDOW_SECONDS),
      forgotPasswordEmail: rateLimit(env.RATE_LIMIT_FORGOT_PASSWORD_EMAIL_MAX, env.RATE_LIMIT_FORGOT_PASSWORD_EMAIL_WINDOW_SECONDS),
      resetPassword: rateLimit(env.RATE_LIMIT_RESET_PASSWORD_MAX, env.RATE_LIMIT_RESET_PASSWORD_WINDOW_SECONDS),
      locations: rateLimit(env.RATE_LIMIT_LOCATIONS_MAX, env.RATE_LIMIT_LOCATIONS_WINDOW_SECONDS),
      feed: rateLimit(env.RATE_LIMIT_FEED_MAX, env.RATE_LIMIT_FEED_WINDOW_SECONDS),
      postCreate: rateLimit(env.RATE_LIMIT_POST_CREATE_MAX, env.RATE_LIMIT_POST_CREATE_WINDOW_SECONDS),
      postEdit: rateLimit(env.RATE_LIMIT_POST_EDIT_MAX, env.RATE_LIMIT_POST_EDIT_WINDOW_SECONDS),
      postReact: rateLimit(env.RATE_LIMIT_POST_REACT_MAX, env.RATE_LIMIT_POST_REACT_WINDOW_SECONDS),
      postView: rateLimit(env.RATE_LIMIT_POST_VIEW_MAX, env.RATE_LIMIT_POST_VIEW_WINDOW_SECONDS),
      profileView: rateLimit(env.RATE_LIMIT_PROFILE_VIEW_MAX, env.RATE_LIMIT_PROFILE_VIEW_WINDOW_SECONDS),
      profileUpdate: rateLimit(env.RATE_LIMIT_PROFILE_UPDATE_MAX, env.RATE_LIMIT_PROFILE_UPDATE_WINDOW_SECONDS),
      dataExport: rateLimit(env.RATE_LIMIT_DATA_EXPORT_MAX, env.RATE_LIMIT_DATA_EXPORT_WINDOW_SECONDS),
      report: rateLimit(env.RATE_LIMIT_REPORT_MAX, env.RATE_LIMIT_REPORT_WINDOW_SECONDS),
      ticket: rateLimit(env.RATE_LIMIT_TICKET_MAX, env.RATE_LIMIT_TICKET_WINDOW_SECONDS),
      comment: rateLimit(env.RATE_LIMIT_COMMENT_MAX, env.RATE_LIMIT_COMMENT_WINDOW_SECONDS),
      admin: rateLimit(env.RATE_LIMIT_ADMIN_MAX, env.RATE_LIMIT_ADMIN_WINDOW_SECONDS),
      tripAi: rateLimit(env.RATE_LIMIT_TRIP_AI_MAX, env.RATE_LIMIT_TRIP_AI_WINDOW_SECONDS),
      tripChat: rateLimit(env.RATE_LIMIT_TRIP_CHAT_MAX, env.RATE_LIMIT_TRIP_CHAT_WINDOW_SECONDS),
      tripShare: rateLimit(env.RATE_LIMIT_TRIP_SHARE_MAX, env.RATE_LIMIT_TRIP_SHARE_WINDOW_SECONDS),
      tripExpense: rateLimit(env.RATE_LIMIT_TRIP_EXPENSE_MAX, env.RATE_LIMIT_TRIP_EXPENSE_WINDOW_SECONDS),
      tripExport: rateLimit(env.RATE_LIMIT_TRIP_EXPORT_MAX, env.RATE_LIMIT_TRIP_EXPORT_WINDOW_SECONDS),
      tripTravel: rateLimit(env.RATE_LIMIT_TRIP_TRAVEL_MAX, env.RATE_LIMIT_TRIP_TRAVEL_WINDOW_SECONDS),
      tripWeather: rateLimit(env.RATE_LIMIT_TRIP_WEATHER_MAX, env.RATE_LIMIT_TRIP_WEATHER_WINDOW_SECONDS),
    },
  };
  return config;
}

// Buy Me a Coffee (rôle mécène, pass voyage) : validé à part, une valeur invalide coupe seulement le paiement, jamais toute l'API.
const buyMeACoffeeSchema = z.object({
  BMC_WEBHOOK_SECRET: z.string().regex(/^\S{16,200}$/),
  BMC_PAGE_URL: z.url({ protocol: /^https$/, hostname: /^(www\.)?buymeacoffee\.com$/ }),
  // Don minimum (en euros) qui donne le rôle : le prix d'un café sur la page Buy Me a Coffee.
  BMC_PATRON_MIN_EUR: z.coerce.number().positive().max(1000).default(5),
});

// Pass voyage : article « Extra » de la boutique Buy Me a Coffee. Absent ou invalide : seul le pass est coupé.
const tripPassSchema = z.object({
  BMC_TRIP_PASS_URL: z.url({ protocol: /^https$/, hostname: /^(www\.)?buymeacoffee\.com$/ }),
  BMC_TRIP_PASS_EXTRA_ID: z.coerce.number().int().positive(),
  BMC_TRIP_PASS_PRICE_EUR: z.coerce.number().positive().max(1000).default(9.99),
});

// Lot de pass : autre article « Extra », acheté depuis le profil. Absent ou invalide : seul le lot est coupé.
const tripPassPackSchema = z.object({
  BMC_TRIP_PASS_PACK_URL: z.url({ protocol: /^https$/, hostname: /^(www\.)?buymeacoffee\.com$/ }),
  BMC_TRIP_PASS_PACK_EXTRA_ID: z.coerce.number().int().positive(),
  BMC_TRIP_PASS_PACK_PRICE_EUR: z.coerce.number().positive().max(1000).default(24.99),
  // Nombre de pass du lot : celui annoncé sur Buy Me a Coffee (10 au plus, contrainte sur trip_pass.pack_unit).
  BMC_TRIP_PASS_PACK_SIZE: z.coerce.number().int().min(2).max(10).default(3),
});

export type TripPassPackConfig = { url: string; extraId: number; priceEur: number; size: number };

// pack null : lot non configuré.
export type TripPassConfig = { url: string; extraId: number; priceEur: number; pack: TripPassPackConfig | null };

export type BuyMeACoffeeConfig = {
  webhookSecret: string;
  pageUrl: string;
  patronMinEur: number;
  // null : pass voyage non configuré.
  tripPass: TripPassConfig | null;
};

let buyMeACoffee: BuyMeACoffeeConfig | null | undefined;

// null : paiement non configuré (variables absentes) ou invalide (signalé dans les logs).
export function getBuyMeACoffeeConfig(): BuyMeACoffeeConfig | null {
  if (buyMeACoffee !== undefined) return buyMeACoffee;

  const { BMC_WEBHOOK_SECRET, BMC_PAGE_URL, BMC_PATRON_MIN_EUR } = process.env;
  if (!BMC_WEBHOOK_SECRET && !BMC_PAGE_URL) return (buyMeACoffee = null);

  const parsed = buyMeACoffeeSchema.safeParse({ BMC_WEBHOOK_SECRET, BMC_PAGE_URL, BMC_PATRON_MIN_EUR });
  if (!parsed.success) {
    logInvalid("Buy Me a Coffee", parsed.error);
    return (buyMeACoffee = null);
  }
  return (buyMeACoffee = {
    webhookSecret: parsed.data.BMC_WEBHOOK_SECRET,
    pageUrl: parsed.data.BMC_PAGE_URL,
    patronMinEur: parsed.data.BMC_PATRON_MIN_EUR,
    tripPass: readTripPassConfig(),
  });
}

// Lien vers une transaction dans le tableau de bord Buy Me a Coffee (#110), modèle avec {id}. Facultatif : absent ou
// invalide, l'admin n'a que la référence à copier. Domaine imposé : jamais un lien vers un autre site.
const bmcTransactionUrlSchema = z
  .url({ protocol: /^https$/, hostname: /^(www\.|studio\.)?buymeacoffee\.com$/ })
  .refine((url) => url.includes("{id}"));

let bmcTransactionUrl: string | null | undefined;

export function getBmcTransactionUrl(paymentId: number): string | null {
  if (bmcTransactionUrl === undefined) {
    const value = process.env.BMC_TRANSACTION_URL;
    const parsed = value ? bmcTransactionUrlSchema.safeParse(value) : null;
    if (parsed && !parsed.success) logError("config", "invalid BMC_TRANSACTION_URL env (transaction link disabled)");
    bmcTransactionUrl = parsed?.success ? parsed.data : null;
  }
  return bmcTransactionUrl ? bmcTransactionUrl.replace("{id}", String(paymentId)) : null;
}

function readTripPassConfig(): TripPassConfig | null {
  const { BMC_TRIP_PASS_URL, BMC_TRIP_PASS_EXTRA_ID, BMC_TRIP_PASS_PRICE_EUR } = process.env;
  if (!BMC_TRIP_PASS_URL && !BMC_TRIP_PASS_EXTRA_ID) return null;

  const parsed = tripPassSchema.safeParse({ BMC_TRIP_PASS_URL, BMC_TRIP_PASS_EXTRA_ID, BMC_TRIP_PASS_PRICE_EUR });
  if (!parsed.success) {
    logInvalid("trip pass", parsed.error);
    return null;
  }
  return {
    url: parsed.data.BMC_TRIP_PASS_URL,
    extraId: parsed.data.BMC_TRIP_PASS_EXTRA_ID,
    priceEur: parsed.data.BMC_TRIP_PASS_PRICE_EUR,
    pack: readTripPassPackConfig(parsed.data.BMC_TRIP_PASS_EXTRA_ID),
  };
}

function readTripPassPackConfig(singleExtraId: number): TripPassPackConfig | null {
  const { BMC_TRIP_PASS_PACK_URL, BMC_TRIP_PASS_PACK_EXTRA_ID, BMC_TRIP_PASS_PACK_PRICE_EUR, BMC_TRIP_PASS_PACK_SIZE } = process.env;
  if (!BMC_TRIP_PASS_PACK_URL && !BMC_TRIP_PASS_PACK_EXTRA_ID) return null;

  const parsed = tripPassPackSchema.safeParse({ BMC_TRIP_PASS_PACK_URL, BMC_TRIP_PASS_PACK_EXTRA_ID, BMC_TRIP_PASS_PACK_PRICE_EUR, BMC_TRIP_PASS_PACK_SIZE });
  if (!parsed.success) {
    logInvalid("trip pass pack", parsed.error);
    return null;
  }
  // Même article que le pass seul : un achat ne saurait plus combien de pass il donne.
  if (parsed.data.BMC_TRIP_PASS_PACK_EXTRA_ID === singleExtraId) {
    logError("config", "invalid trip pass pack env (payment disabled): same extra as the single pass");
    return null;
  }
  return {
    url: parsed.data.BMC_TRIP_PASS_PACK_URL,
    extraId: parsed.data.BMC_TRIP_PASS_PACK_EXTRA_ID,
    priceEur: parsed.data.BMC_TRIP_PASS_PACK_PRICE_EUR,
    size: parsed.data.BMC_TRIP_PASS_PACK_SIZE,
  };
}

function logInvalid(label: string, error: z.ZodError) {
  const names = error.issues.map((issue) => issue.path.join(".")).join(", ");
  logError("config", `invalid ${label} env (payment disabled): ${names}`);
}

// Envoi d'emails (Gmail en SMTP) : validé à part, une valeur invalide coupe seulement les emails, jamais toute l'API.
const mailSchema = z.object({
  SMTP_USER: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  // Mot de passe d'application Google : 16 lettres (affichées par groupes de 4, espaces retirés).
  SMTP_PASSWORD: z
    .string()
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^[a-z]{16}$/i)),
  // URL publique du site : seule base des liens envoyés (jamais l'en-tête Host de la requête).
  APP_URL: z.url({ protocol: /^https?$/ }).optional(),
});

export type MailConfig = { user: string; password: string; appUrl: string | null };

let mail: MailConfig | null | undefined;

// null : emails non configurés (variables absentes) ou invalides (signalé dans les logs).
export function getMailConfig(): MailConfig | null {
  if (mail !== undefined) return mail;
  if (inE2eMode()) return (mail = null);

  const { SMTP_USER, SMTP_PASSWORD, APP_URL } = process.env;
  if (!SMTP_USER && !SMTP_PASSWORD) return (mail = null);

  const parsed = mailSchema.safeParse({ SMTP_USER, SMTP_PASSWORD, APP_URL });
  // En production, un lien ne se construit jamais depuis la requête : APP_URL obligatoire.
  const missingAppUrl = parsed.success && !parsed.data.APP_URL && process.env.NODE_ENV === "production";
  if (!parsed.success || missingAppUrl) {
    const names = parsed.success ? "APP_URL" : parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    logError("config", `invalid mail env (emails disabled): ${names}`);
    return (mail = null);
  }
  return (mail = {
    user: parsed.data.SMTP_USER,
    password: parsed.data.SMTP_PASSWORD,
    appUrl: parsed.data.APP_URL?.replace(/\/+$/, "") ?? null,
  });
}

// Mesure d'audience (Umami Cloud, sans cookie) : absente ou invalide, seule la mesure est coupée.
// Lue aussi au build : la balise est figée dans la page statique (build Docker ET variable Cloud Run).
const analyticsSchema = z.object({
  UMAMI_WEBSITE_ID: z.uuid(),
  APP_URL: z.url({ protocol: /^https?$/ }).optional(),
});

// domain : seul domaine compté (APP_URL), pour ignorer un build lancé en local.
export type AnalyticsConfig = { websiteId: string; domain: string | null };

let analytics: AnalyticsConfig | null | undefined;

export function getAnalyticsConfig(): AnalyticsConfig | null {
  if (analytics !== undefined) return analytics;
  if (inE2eMode()) return (analytics = null);

  const { UMAMI_WEBSITE_ID, APP_URL } = process.env;
  if (!UMAMI_WEBSITE_ID) return (analytics = null);

  const parsed = analyticsSchema.safeParse({ UMAMI_WEBSITE_ID, APP_URL });
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    logError("config", `invalid analytics env (analytics disabled): ${names}`);
    return (analytics = null);
  }
  return (analytics = {
    websiteId: parsed.data.UMAMI_WEBSITE_ID,
    domain: parsed.data.APP_URL ? new URL(parsed.data.APP_URL).hostname : null,
  });
}

// Temps de trajet (OpenRouteService, pass voyage) : clé absente ou invalide, seuls les trajets sont coupés.
// Plafonds de tout le site, sous le quota du plan gratuit (3 000 recherches et 500 calculs par jour ; 100 et 40 par
// minute) : 10 % de marge, les compteurs étant en mémoire (remis à zéro au redémarrage, pas chez OpenRouteService).
const routingSchema = z.object({
  ORS_API_KEY: z.string().regex(/^[A-Za-z0-9+/=_-]{20,200}$/),
  ORS_GEOCODE_DAILY_MAX: count.default(2_700),
  ORS_GEOCODE_MINUTE_MAX: count.default(90),
  ORS_MATRIX_DAILY_MAX: count.default(450),
  ORS_MATRIX_MINUTE_MAX: count.default(36),
});

export type RoutingBudget = { daily: number; perMinute: number };
export type RoutingConfig = { apiKey: string; budget: { geocode: RoutingBudget; matrix: RoutingBudget } };

let routing: RoutingConfig | null | undefined;

export function getRoutingConfig(): RoutingConfig | null {
  if (routing !== undefined) return routing;
  if (inE2eMode()) return (routing = null);

  const { ORS_API_KEY, ORS_GEOCODE_DAILY_MAX, ORS_GEOCODE_MINUTE_MAX, ORS_MATRIX_DAILY_MAX, ORS_MATRIX_MINUTE_MAX } = process.env;
  if (!ORS_API_KEY) return (routing = null);

  const parsed = routingSchema.safeParse({ ORS_API_KEY, ORS_GEOCODE_DAILY_MAX, ORS_GEOCODE_MINUTE_MAX, ORS_MATRIX_DAILY_MAX, ORS_MATRIX_MINUTE_MAX });
  if (!parsed.success) {
    // Noms des variables seulement, jamais la valeur de la clé.
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    logError("config", `invalid routing env (travel times disabled): ${names}`);
    return (routing = null);
  }
  const env = parsed.data;
  return (routing = {
    apiKey: env.ORS_API_KEY,
    budget: {
      geocode: { daily: env.ORS_GEOCODE_DAILY_MAX, perMinute: env.ORS_GEOCODE_MINUTE_MAX },
      matrix: { daily: env.ORS_MATRIX_DAILY_MAX, perMinute: env.ORS_MATRIX_MINUTE_MAX },
    },
  });
}

// Base des liens absolus des métadonnées (og:url) : sans APP_URL, Next se rabat sur localhost.
const siteUrlSchema = z.url({ protocol: /^https?$/ });

let siteUrl: URL | null | undefined;

export function getSiteUrl(): URL | null {
  if (siteUrl !== undefined) return siteUrl;

  const { APP_URL } = process.env;
  if (!APP_URL) return (siteUrl = null);

  const parsed = siteUrlSchema.safeParse(APP_URL);
  if (!parsed.success) {
    logError("config", "invalid env (site url disabled): APP_URL");
    return (siteUrl = null);
  }
  return (siteUrl = new URL(parsed.data));
}

// Push web (notifications du navigateur) : clés VAPID générées une fois (npx web-push generate-vapid-keys).
// Absentes ou invalides : seul le push est coupé (les notifications dans l'app et par email restent).
const pushSchema = z.object({
  // Clé publique : donnée au navigateur pour s'abonner (pas un secret).
  VAPID_PUBLIC_KEY: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/),
  // Secret (Secret Manager en production) : jamais renvoyé au client ni écrit dans un log.
  VAPID_PRIVATE_KEY: z.string().regex(/^[A-Za-z0-9_-]{40,50}$/),
  // Contact demandé par les services de push (mailto: ou https:).
  VAPID_SUBJECT: z.string().regex(/^(mailto:[^\s@]+@[^\s@]+|https:\/\/\S+)$/),
});

export type PushConfig = { publicKey: string; privateKey: string; subject: string };

let push: PushConfig | null | undefined;

export function getPushConfig(): PushConfig | null {
  if (push !== undefined) return push;
  if (inE2eMode()) return (push = null);

  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY && !VAPID_PRIVATE_KEY && !VAPID_SUBJECT) return (push = null);

  const parsed = pushSchema.safeParse({ VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT });
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    logError("config", `invalid push env (push disabled): ${names}`);
    return (push = null);
  }
  return (push = {
    publicKey: parsed.data.VAPID_PUBLIC_KEY,
    privateKey: parsed.data.VAPID_PRIVATE_KEY,
    subject: parsed.data.VAPID_SUBJECT,
  });
}
