import "server-only";
import { createHmac } from "node:crypto";
import { getBuyMeACoffeeConfig, type TripPassConfig } from "@/server/config";
import { logInfo } from "@/server/logger";
import { findActiveUserIdByEmail, findUserEmail } from "@/server/repositories/patron.repository";
import {
  activateWalletPass,
  findWalletPasses,
  hasActiveTripPass,
  recordTripPassPurchase,
  refundTripPass,
  saveTripPassOrder,
  saveWalletPassOrder,
} from "@/server/repositories/trip-pass.repository";
import { aiDailyLimitPerUser, aiDailyLimitWithTripPass } from "@/server/services/ai-quota.service";
import { trackServerEvent } from "@/server/services/analytics.service";
import { requireTripRole } from "@/server/services/trip-access.service";
import { bmcExtraPurchaseSchema } from "@/schemas/patron.schema";
import type { TRIP_PASS_PRODUCTS } from "@/schemas/trip.schema";
import { LEGAL_VERSIONS } from "@/lib/legal";

export class TripPassError extends Error {
  constructor(public readonly code: "PASS_REQUIRED" | "PASS_UNAVAILABLE" | "PASS_ALREADY_ACTIVE" | "NO_WALLET_PASS" | "INVALID_PAYLOAD") {
    super(code);
  }
}

export type TripPassStatus = {
  active: boolean;
  // false : pass pas en vente (Buy Me a Coffee non configuré).
  available: boolean;
  priceEur: number | null;
  // Lot de pass en vente (page « Mes pass voyage »).
  packAvailable: boolean;
  // Pass de l'utilisateur qui lit le voyage, pas encore activés (offerts ou achetés à l'avance).
  wallet: { count: number; nextExpiry: string | null };
};

function tripPassConfig(): TripPassConfig | null {
  return getBuyMeACoffeeConfig()?.tripPass ?? null;
}

export async function getTripPassStatus(tripId: number, userId?: string): Promise<TripPassStatus> {
  const config = tripPassConfig();
  const [active, wallet] = await Promise.all([hasActiveTripPass(tripId), userId ? findWalletPasses(userId) : []]);
  return {
    active,
    available: config !== null,
    priceEur: config?.priceEur ?? null,
    packAvailable: config?.pack != null,
    wallet: { count: wallet.length, nextExpiry: wallet[0]?.expires_at ?? null },
  };
}

// Un éditeur active un de ses pass sur le voyage (tous les membres en profitent) : jamais celui d'un autre compte.
export async function activateTripPassFromWallet(userId: string, tripId: number) {
  await requireTripRole(userId, tripId, "editor");
  const result = await activateWalletPass(userId, tripId);
  if (result === "already_active") throw new TripPassError("PASS_ALREADY_ACTIVE");
  if (result === "no_pass") throw new TripPassError("NO_WALLET_PASS");
  logInfo("trip-pass", { activated: "wallet", tripId });
}

type TripPassProduct = (typeof TRIP_PASS_PRODUCTS)[number];

export type MyTripPasses = {
  wallet: { count: number; nextExpiry: string | null };
  // null : pas en vente (non configuré). singlePriceEur : pour afficher l'économie par rapport aux pass seuls.
  single: { priceEur: number } | null;
  pack: { priceEur: number; size: number; singlePriceEur: number } | null;
};

// Profil : « mes pass » et l'offre du lot.
export async function getMyTripPasses(userId: string): Promise<MyTripPasses> {
  const config = tripPassConfig();
  const wallet = await findWalletPasses(userId);
  return {
    wallet: { count: wallet.length, nextExpiry: wallet[0]?.expires_at ?? null },
    single: config ? { priceEur: config.priceEur } : null,
    pack: config?.pack ? { priceEur: config.pack.priceEur, size: config.pack.size, singlePriceEur: config.priceEur } : null,
  };
}

// Pass seul ou lot depuis « Mes pass voyage », après les cases CGV et renonciation (validées par le schéma du controller).
// Les pass arrivent dans « mes pass » du compte dont l'email a payé : affiché à son titulaire seulement.
export async function startWalletPassCheckout(userId: string, product: TripPassProduct): Promise<{ url: string; email: string | null }> {
  const config = tripPassConfig();
  const url = product === "pack" ? config?.pack?.url : config?.url;
  if (!url) throw new TripPassError("PASS_UNAVAILABLE");
  await saveWalletPassOrder(userId, LEGAL_VERSIONS.sales);
  return { url, email: await findUserEmail(userId) };
}

export type TripPassOffer = { available: boolean; priceEur: number | null; aiDailyLimit: number; aiDailyLimitPass: number };

// Accueil : prix et nombre d'aides de Biirbou par jour, lus dans la configuration (jamais écrits en dur dans la page).
export function getTripPassOffer(): TripPassOffer {
  const config = tripPassConfig();
  return {
    available: config !== null,
    priceEur: config?.priceEur ?? null,
    aiDailyLimit: aiDailyLimitPerUser(),
    aiDailyLimitPass: aiDailyLimitWithTripPass(),
  };
}

// Toujours relu en base : jamais déduit d'une donnée envoyée par le navigateur.
export async function requireTripPass(tripId: number) {
  if (!(await hasActiveTripPass(tripId))) throw new TripPassError("PASS_REQUIRED");
}

// Propriétaire uniquement, après les cases CGV et renonciation (validées par le schéma du controller).
// L'achat est rattaché au voyage par l'email du compte : affiché à son titulaire seulement.
export async function startTripPassCheckout(userId: string, tripId: number): Promise<{ url: string; email: string | null }> {
  await requireTripRole(userId, tripId, "owner");
  const config = tripPassConfig();
  if (!config) throw new TripPassError("PASS_UNAVAILABLE");
  if (await hasActiveTripPass(tripId)) throw new TripPassError("PASS_ALREADY_ACTIVE");

  await saveTripPassOrder(userId, tripId, LEGAL_VERSIONS.sales);
  return { url: config.url, email: await findUserEmail(userId) };
}

// Appelé par le webhook Buy Me a Coffee, une fois la signature vérifiée (patron.service).
export async function handleTripPassEvent(type: string, data: unknown) {
  const config = tripPassConfig();
  if (!config) return logInfo("trip-pass", { ignored: type, reason: "not_configured" });

  const purchase = bmcExtraPurchaseSchema.safeParse(data);
  if (!purchase.success) throw new TripPassError("INVALID_PAYLOAD");
  const { id, status, amount, currency, supporter_email: email, extras } = purchase.data;
  const single = extras.some((extra) => extra.id === config.extraId);
  const pack = config.pack && extras.some((extra) => extra.id === config.pack?.extraId) ? config.pack : null;
  // Autre article de la boutique : ni pass voyage ni lot.
  if (!single && !pack) return logInfo("trip-pass", { ignored: type, paymentId: id, reason: "other_extra" });

  if (type === "extra_purchase.refunded") {
    return logInfo("trip-pass", { event: type, paymentId: id, applied: await refundTripPass(id) });
  }
  if (type !== "extra_purchase.created") return logInfo("trip-pass", { ignored: type });

  if (status !== "succeeded") return logInfo("trip-pass", { ignored: type, paymentId: id, reason: "not_succeeded" });
  const price = (single ? config.priceEur : 0) + (pack?.priceEur ?? 0);
  if (currency !== "EUR" || amount < price) {
    return logInfo("trip-pass", { ignored: type, paymentId: id, reason: "below_price_eur", amount, currency });
  }
  // Prix catalogue de chaque pass : le montant payé (pourboire compris) est réparti au prorata.
  const nominal = [
    ...(single ? [{ pack: false, price: config.priceEur }] : []),
    ...Array.from({ length: pack?.size ?? 0 }, () => ({ pack: true, price: (pack?.priceEur ?? 0) / (pack?.size ?? 1) })),
  ];
  const amounts = splitAmount(amount, nominal.map((unit) => unit.price));
  // Jamais l'email dans les logs ni en clair en base : empreinte + aperçu masqué.
  const userId = email ? await findActiveUserIdByEmail(email) : null;
  const webhookSecret = getBuyMeACoffeeConfig()?.webhookSecret ?? "";
  const recorded = await recordTripPassPurchase({
    bmcPaymentId: id,
    userId,
    currency,
    payerEmailHash: email ? payerEmailHash(email, webhookSecret) : null,
    payerEmailHint: email ? maskEmail(email) : null,
    units: nominal.map((unit, index) => ({ pack: unit.pack, amount: amounts[index] })),
  });
  if (!recorded) return logInfo("trip-pass", { ignored: type, paymentId: id, reason: "duplicate" });
  // Après le doublon : un webhook rejoué ne compte pas deux fois le revenu.
  await trackServerEvent("trip_pass_purchased", { revenue: amount, currency, assigned: recorded.tripId !== null, pack: pack !== null });
  // Sans compte : l'achat attend qu'un admin le rattache (onglet Pass voyage). Pass seul sans commande : « mes pass ».
  const reason = !userId ? "no_matching_account" : single && recorded.tripId === null ? "no_pending_order" : null;
  logInfo("trip-pass", {
    event: type,
    paymentId: id,
    passes: nominal.length,
    assigned: recorded.tripId !== null,
    ...(reason ? { reason } : {}),
  });
}

// Montant réparti au centime près selon les poids (plus forts restes) : la somme des pass vaut exactement le paiement.
function splitAmount(amount: number, weights: number[]): number[] {
  const cents = Math.round(amount * 100);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const exact = weights.map((weight) => (cents * weight) / total);
  const parts = exact.map(Math.floor);
  const order = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest);
  for (let left = cents - parts.reduce((sum, part) => sum + part, 0), i = 0; left > 0; left--, i++) parts[order[i].index] += 1;
  return parts.map((part) => part / 100);
}

// HMAC (clé : secret du webhook) plutôt qu'un simple hash : une fuite de la base ne permet pas de retrouver les emails.
export function payerEmailHash(email: string, secret: string) {
  return createHmac("sha256", secret).update(email.trim().toLowerCase(), "utf8").digest("hex");
}

// « kilian@gmail.com » → « ki***@gmail.com » : assez pour reconnaître l'achat, pas pour lire l'adresse.
function maskEmail(email: string) {
  const [local, domain = ""] = email.split("@");
  return `${local.slice(0, 2)}***@${domain}`.slice(0, 80);
}
