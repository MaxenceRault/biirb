"use client";

import { Link } from "@/i18n/navigation";
import { useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { FormError } from "@/components/ui/FormError";
import { Icon } from "@/components/ui/Icon";
import { OnlineOnly } from "@/components/ui/OnlineOnly";
import { trackEvent } from "@/client/analytics";
import { apiFetch } from "@/client/session";
import type { TripRole } from "@/components/TripSharePanel";

export type TripPass = {
  active: boolean;
  available: boolean;
  priceEur: number | null;
  // Lot de pass en vente (page « Mes pass voyage »).
  packAvailable: boolean;
  // Pass du lecteur pas encore activés (offerts ou achetés à l'avance) ; nextExpiry : date limite la plus proche.
  wallet: { count: number; nextExpiry: string | null };
};

const BENEFITS = ["ai", "travel", "day", "exports"] as const;

// Pourquoi la fenêtre s'ouvre : une fonction du pass touchée, une limite atteinte, ou « info » (carte de la colonne).
export type TripPassFeature = "info" | "pdf" | "calendar" | "day" | "maps" | "ai" | "copilot";

type OfferProps = { tripId: string; pass: TripPass; role: TripRole; onRefresh: () => Promise<boolean> };

function usePrice(pass: TripPass) {
  const format = useFormatter();
  return pass.priceEur === null ? null : format.number(pass.priceEur, { style: "currency", currency: "EUR" });
}

// Carte courte de la colonne de droite (voyage sans pass) : le détail et l'achat sont dans la fenêtre.
// prominent : dans la dernière semaine avant le départ (exports, itinéraires du jour) ; sinon bouton secondaire, pour
// que l'offre ne devienne pas un décor qu'on ne voit plus.
export function TripPassCard({ pass, prominent = false, onOpen }: { pass: TripPass; prominent?: boolean; onOpen: () => void }) {
  const t = useTranslations("Planner");
  const price = usePrice(pass);
  return (
    <Card className="flex flex-col gap-3 p-6">
      <h2 className="flex items-center gap-2 font-display text-headline-sm text-ink">
        <Icon name="ticket" className={`size-5 ${prominent ? "text-accent" : "text-ink-soft"}`} />
        {t("pass.title")}
      </h2>
      <p className="text-body-sm text-ink-soft">{pass.wallet.count > 0 ? t("pass.walletTeaser", { count: pass.wallet.count }) : t("pass.teaser")}</p>
      <Button onClick={onOpen} variant={prominent ? "primary" : "secondary"} className="gap-1.5">
        {pass.wallet.count > 0 ? t("pass.walletOpen") : price && pass.available ? t("pass.discoverPrice", { price }) : t("pass.discover")}
      </Button>
    </Card>
  );
}

// Fenêtre du pass : avantages, prix, puis achat sur Buy Me a Coffee.
export function TripPassDialog({ feature, onClose, ...props }: OfferProps & { feature: TripPassFeature | null; onClose: () => void }) {
  const t = useTranslations("Planner");

  // Offre consultée (mesure d'audience) : ce qui l'a ouverte, jamais le voyage.
  useEffect(() => {
    if (feature) trackEvent("trip_pass_viewed", { source: feature });
  }, [feature]);

  // Pass activé après le paiement : la fenêtre se ferme.
  async function refreshAndClose() {
    const active = await props.onRefresh();
    if (active) onClose();
    return active;
  }

  return (
    <Dialog
      open={feature !== null}
      onClose={onClose}
      closeLabel={t("passDialog.close")}
      title={
        <span className="flex items-center gap-2">
          <Icon name="sparkles" className="size-5 text-accent" />
          {t("pass.title")}
        </span>
      }
    >
      {feature && feature !== "info" && (
        <p className="rounded-lg bg-surface-muted p-3 text-body-sm text-ink">{t(`passDialog.reasons.${feature}`)}</p>
      )}
      <p className="text-body-sm text-ink-soft">{t("pass.hint")}</p>
      {/* key : repart d'un formulaire vierge à chaque ouverture. */}
      {feature && <TripPassOffer key={feature} {...props} feature={feature} onRefresh={refreshAndClose} />}
      <PassSupport tripId={props.tripId} />
    </Dialog>
  );
}

// Avantages, activation d'un pass déjà possédé, ou achat sur la page « Mes pass voyage » (pass seul ou lot).
function TripPassOffer({ tripId, pass, role, feature, onRefresh }: OfferProps & { feature: TripPassFeature }) {
  const t = useTranslations("Planner");
  const format = useFormatter();
  const price = usePrice(pass);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Lecteur : ne peut pas activer de pass sur ce voyage, rien à acheter ici.
  const canBuy = pass.available && role !== "viewer";

  // Un pass du compte, activé sur ce voyage par le serveur (rôle et date limite revérifiés).
  async function activate() {
    setPending(true);
    setError(null);
    const result = await apiFetch(`/api/v1/trips/${tripId}/pass/activate`, { method: "POST" });
    if ("data" in result) {
      trackEvent("trip_pass_activated", { source: feature });
      await onRefresh();
    } else setError(["PASS_ALREADY_ACTIVE", "NO_WALLET_PASS", "FORBIDDEN", "TOO_MANY_REQUESTS"].includes(result.error) ? result.error : "INTERNAL_ERROR");
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2">
        {BENEFITS.map((benefit) => (
          <li key={benefit} className="flex gap-2 text-body-sm text-ink">
            <Icon name="check" className="mt-0.5 size-4 shrink-0 text-accent" />
            {t(`pass.benefits.${benefit}`)}
          </li>
        ))}
      </ul>
      {pass.wallet.count > 0 && role !== "viewer" ? (
        <div className="flex flex-col gap-3 rounded-lg bg-accent/5 p-4">
          <p className="text-body-sm text-ink">
            {t("pass.walletOwned", { count: pass.wallet.count })}
            {pass.wallet.nextExpiry &&
              ` ${t("pass.walletExpiry", { date: format.dateTime(new Date(pass.wallet.nextExpiry), { day: "numeric", month: "long", year: "numeric" }) })}`}
          </p>
          <OnlineOnly>
            <Button onClick={() => void activate()} disabled={pending} className="gap-1.5">
              <Icon name="sparkles" className="size-4" />
              {t("pass.walletActivate")}
            </Button>
          </OnlineOnly>
        </div>
      ) : null}

      <p className="text-body-sm text-ink-soft">{t("pass.terms")}</p>

      {!pass.available || price === null ? (
        <div className="flex flex-col gap-2">
          <Button disabled>{t("pass.soon")}</Button>
          <p className="text-body-sm text-ink-soft">{t("pass.unavailable")}</p>
        </div>
      ) : canBuy ? (
        <div className="flex flex-col gap-2">
          <Link
            href={`/passes?${new URLSearchParams({ trip: tripId })}`}
            className={buttonClassName("md", "gap-1.5", pass.wallet.count > 0 ? "secondary" : "primary")}
          >
            {t("pass.choose", { price })}
          </Link>
          {pass.packAvailable && <p className="text-body-sm text-ink-soft">{t("pass.chooseHint")}</p>}
        </div>
      ) : (
        <p className="text-body-sm text-ink-soft">{t("pass.ownerOnly")}</p>
      )}

      {error && <FormError>{t(`errors.${error as "INTERNAL_ERROR"}`)}</FormError>}
    </div>
  );
}

// Un souci avec le pass (paiement, activation) : lien vers le support prérempli et identifiant du voyage à copier.
// Seul endroit où l'identifiant est montré : partout ailleurs, l'adresse de la page suffit.
function PassSupport({ tripId }: { tripId: string }) {
  const t = useTranslations("Planner.passDialog");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(tripId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4 text-label-sm text-ink-soft">
      <p>
        {t.rich("support", {
          link: (chunks) => (
            <Link href={`/support?${new URLSearchParams({ topic: "trip_pass", trip: tripId })}`} className="font-medium text-accent hover:underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
      <p className="flex flex-wrap items-center gap-2">
        {t("tripId")}
        <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono break-all text-ink select-all">{tripId}</code>
        <button
          type="button"
          onClick={() => void copy()}
          className="rounded-lg px-1.5 py-0.5 font-medium text-accent hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
        >
          <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
        </button>
      </p>
    </div>
  );
}
