"use client";

import { LoginLink } from "@/components/LoginLink";
import { Link } from "@/i18n/navigation";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormError } from "@/components/ui/FormError";
import { Icon } from "@/components/ui/Icon";
import { trackEvent } from "@/client/analytics";
import { apiFetch, getSessionSnapshot, subscribeSession } from "@/client/session";
import type { TripPass } from "@/components/TripPassCard";
import type { TripRole } from "@/components/TripSharePanel";

type MyTripPasses = {
  wallet: { count: number; nextExpiry: string | null };
  single: { priceEur: number } | null;
  pack: { priceEur: number; size: number; singlePriceEur: number } | null;
};

// Voyage d'où vient l'acheteur (/passes?trip=<uuid>) : le pass acheté lui est destiné.
type OriginTrip = { id: string; title: string; role: TripRole; pass: TripPass };

// trip : pass du voyage d'origine, commandé par son propriétaire (activé par le webhook) ; single / pack : pass seul ou lot,
// rangés dans « mes pass » puis activés par cette page sur le voyage d'origine.
type Checkout = { kind: "trip" | "single" | "pack"; url: string; email: string | null; countBefore: number };

// Fin de l'attente : pass actif sur le voyage d'origine, ou pass ajoutés au compte (voyage déjà équipé ou pas de voyage).
type Done = { kind: "activated"; left: number } | { kind: "added"; count: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Le webhook arrive en général en quelques secondes ; au-delà de 10 min, l'acheteur actualise lui-même.
const POLL_MS = 5_000;
const POLL_MAX_MS = 10 * 60_000;
const ERRORS = ["PASS_UNAVAILABLE", "PASS_ALREADY_ACTIVE", "NO_WALLET_PASS", "FORBIDDEN", "TOO_MANY_REQUESTS"] as const;
type ErrorCode = (typeof ERRORS)[number] | "INTERNAL_ERROR";

function errorCode(error: string): ErrorCode {
  return ERRORS.find((code) => code === error) ?? "INTERNAL_ERROR";
}

// Page « Mes pass voyage » : pass à activer, achat d'un pass (voyage d'origine) ou d'un lot. Réservée aux connectés.
export function TripPassWallet() {
  const t = useTranslations("TripPassWallet");
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => undefined);

  if (session === undefined) return <Card className="h-64 animate-pulse bg-surface-muted" aria-hidden="true" />;
  if (!session) {
    return (
      <Card className="flex flex-col items-start gap-3 p-6">
        <p className="text-body-md text-ink-soft">{t("loginRequired")}</p>
        <LoginLink className={buttonClassName("md")}>
          {t("login")}
        </LoginLink>
      </Card>
    );
  }
  return <Wallet />;
}

function Wallet() {
  const t = useTranslations("TripPassWallet");
  const format = useFormatter();
  const [tripId, setTripId] = useState<string | null>(null);
  const [passes, setPasses] = useState<MyTripPasses | null>(null);
  // Chargement raté (hors ligne, panne) : message et « Réessayer », jamais un squelette sans fin.
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [trip, setTrip] = useState<OriginTrip | null>(null);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [acceptSales, setAcceptSales] = useState(false);
  const [waiveWithdrawal, setWaiveWithdrawal] = useState(false);
  const [pending, setPending] = useState(false);
  const [notYet, setNotYet] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);

  async function loadPasses() {
    const result = await apiFetch<MyTripPasses>("/api/v1/users/me/trip-passes");
    if ("data" in result) setPasses(result.data);
    return "data" in result ? result.data : null;
  }

  async function loadTrip(id: string) {
    const result = await apiFetch<{ trip: { title: string }; role: TripRole; pass: TripPass }>(`/api/v1/trips/${id}`);
    const loaded = "data" in result ? { id, title: result.data.trip.title, role: result.data.role, pass: result.data.pass } : null;
    setTrip(loaded);
    return loaded;
  }

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("trip");
    const origin = id && UUID.test(id) ? id : null;
    let cancelled = false;
    void Promise.all([
      apiFetch<MyTripPasses>("/api/v1/users/me/trip-passes"),
      origin ? apiFetch<{ trip: { title: string }; role: TripRole; pass: TripPass }>(`/api/v1/trips/${origin}`) : null,
    ]).then(([mine, origined]) => {
      if (cancelled) return;
      setTripId(origin);
      if ("data" in mine) setPasses(mine.data);
      else setLoadError(true);
      if (origin && origined && "data" in origined) {
        setTrip({ id: origin, title: origined.data.trip.title, role: origined.data.role, pass: origined.data.pass });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Un pass du compte activé sur le voyage d'origine (rôle et date limite revérifiés par le serveur).
  async function activate(origin: OriginTrip) {
    const result = await apiFetch(`/api/v1/trips/${origin.id}/pass/activate`, { method: "POST" });
    if ("error" in result) {
      setError(errorCode(result.error));
      return false;
    }
    trackEvent("trip_pass_activated", { source: "wallet_page" });
    const [mine] = await Promise.all([loadPasses(), loadTrip(origin.id)]);
    setDone({ kind: "activated", left: mine?.wallet.count ?? 0 });
    return true;
  }

  // Le paiement est confirmé par le webhook Buy Me a Coffee : on relit jusqu'à voir le pass arriver.
  async function check(manual: boolean) {
    if (!checkout) return;
    const [mine, origin] = await Promise.all([loadPasses(), tripId ? loadTrip(tripId) : null]);
    if (checkout.kind === "trip") {
      if (origin?.pass.active) {
        setCheckout(null);
        setDone({ kind: "activated", left: mine?.wallet.count ?? 0 });
      } else if (manual) setNotYet(true);
      return;
    }
    const added = (mine?.wallet.count ?? 0) - checkout.countBefore;
    if (added <= 0) {
      if (manual) setNotYet(true);
      return;
    }
    setCheckout(null);
    // Acheté depuis un voyage sans pass : un des pass y est activé aussitôt.
    if (origin && !origin.pass.active && origin.role !== "viewer" && (await activate(origin))) return;
    setDone({ kind: "added", count: added });
  }
  const poll = useEffectEvent(() => void check(false));

  useEffect(() => {
    if (!checkout) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - started > POLL_MAX_MS) return window.clearInterval(timer);
      if (document.visibilityState === "visible") poll();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [checkout]);

  if (loadError) {
    return (
      <Card className="flex flex-col items-start gap-3 p-6">
        <p role="alert" className="text-body-md text-ink">
          {t("loadError")}
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setLoadError(false);
            setAttempt((value) => value + 1);
          }}
        >
          {t("retry")}
        </Button>
      </Card>
    );
  }
  if (!passes) return <Card className="h-64 animate-pulse bg-surface-muted" aria-hidden="true" />;
  const { wallet, pack } = passes;
  const euros = (value: number) => format.number(value, { style: "currency", currency: "EUR" });
  const tripNeedsPass = trip !== null && !trip.pass.active;
  const canActivate = tripNeedsPass && trip.role !== "viewer" && wallet.count > 0;
  // Propriétaire du voyage d'origine : pass commandé pour ce voyage ; sinon pass seul rangé dans « mes pass ».
  const forTrip = tripNeedsPass && trip.role === "owner";
  const single = passes.single?.priceEur ?? null;
  const autoActivate = tripNeedsPass && trip.role !== "viewer";

  // Onglet ouvert pendant le clic (sinon bloqué comme pop-up), puis dirigé vers Buy Me a Coffee une fois la commande enregistrée.
  async function pay(kind: Checkout["kind"]) {
    setPending(true);
    setError(null);
    setDone(null);
    setNotYet(false);
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    const result = await apiFetch<{ url: string; email: string | null }>(
      kind === "trip" && trip ? `/api/v1/trips/${trip.id}/pass` : "/api/v1/users/me/trip-passes/checkout",
      { method: "POST", body: kind === "trip" ? { acceptSales, waiveWithdrawal } : { product: kind, acceptSales, waiveWithdrawal } },
    );
    setPending(false);
    if ("data" in result) {
      setCheckout({ kind, ...result.data, countBefore: wallet.count });
      if (tab) tab.location.href = result.data.url;
      trackEvent("trip_pass_checkout_started", { source: kind === "trip" ? "wallet_page" : kind });
      return;
    }
    tab?.close();
    setError(errorCode(result.error));
  }

  async function activateNow() {
    if (!trip) return;
    setPending(true);
    setError(null);
    await activate(trip);
    setPending(false);
  }

  async function refresh() {
    setPending(true);
    setNotYet(false);
    await check(true);
    setPending(false);
  }

  const backToTrip = trip && (
    <Link href={`/planner/${trip.id}`} className={buttonClassName("md", "w-fit", "secondary")}>
      {t("backToTrip")}
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      {trip && (
        <Card className="flex flex-col gap-3 p-6">
          <p className="text-label-sm text-ink-soft">{t("origin.label")}</p>
          <p className="font-display text-headline-sm text-ink">{trip.title}</p>
          {done?.kind === "activated" ? (
            <p role="status" className="rounded-lg bg-accent/5 p-3 text-body-md text-ink">
              {t("done.activated", { count: done.left })}
            </p>
          ) : trip.pass.active ? (
            <p className="text-body-md text-ink-soft">{t("origin.hasPass")}</p>
          ) : canActivate ? (
            <div className="flex flex-col gap-2">
              <p className="text-body-md text-ink">{t("origin.useOwned", { count: wallet.count })}</p>
              <Button onClick={() => void activateNow()} disabled={pending} className="w-fit gap-1.5">
                <Icon name="sparkles" className="size-4" />
                {t("origin.activate")}
              </Button>
            </div>
          ) : (
            <p className="text-body-md text-ink-soft">{trip.role === "viewer" ? t("origin.viewer") : t("origin.buy")}</p>
          )}
          {backToTrip}
        </Card>
      )}

      <Card className="flex flex-col gap-1 p-6">
        <h2 className="flex items-center gap-2 font-display text-headline-sm text-ink">
          <Icon name="sparkles" className="size-5 text-accent" />
          {t("title")}
        </h2>
        <p className="text-body-md text-ink">{wallet.count > 0 ? t("owned", { count: wallet.count }) : t("none")}</p>
        {wallet.nextExpiry && (
          <p className="text-body-sm text-ink-soft">
            {t("expiry", { date: format.dateTime(new Date(wallet.nextExpiry), { day: "numeric", month: "long", year: "numeric" }) })}
          </p>
        )}
        {wallet.count > 0 && !trip && <p className="text-body-sm text-ink-soft">{t("howToActivate")}</p>}
        {done?.kind === "added" && (
          <p role="status" className="mt-2 rounded-lg bg-accent/5 p-3 text-body-md text-ink">
            {t("done.added", { count: done.count })}
          </p>
        )}
      </Card>

      {(single !== null || pack) && (
        <Card className="flex flex-col gap-4 p-6">
          <h2 className="font-display text-headline-sm text-ink">{t("buy.title")}</h2>

          {checkout ? (
            <div className="flex flex-col gap-3">
              <p className="rounded-lg bg-surface-muted p-3 text-body-sm text-ink">
                {checkout.email ? t(`paying.${checkout.kind}`, { email: checkout.email }) : t(`payingUnknown.${checkout.kind}`)}
              </p>
              <p className="flex items-center gap-2 text-body-sm text-ink-soft">
                <Icon name="refresh" className="size-4 animate-spin motion-reduce:animate-none" />
                {t("waiting")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void refresh()} disabled={pending} className="gap-1.5">
                  {t("refresh")}
                </Button>
                <a href={checkout.url} target="_blank" rel="noopener noreferrer" className={buttonClassName("md", "", "secondary")}>
                  {t("reopenPayment")}
                </a>
              </div>
              {notYet && <p className="text-body-sm text-ink-soft">{t("notYet")}</p>}
              <p className="text-label-sm text-ink-soft">
                {t("otherEmail")}{" "}
                <Link
                  href={`/support?${new URLSearchParams({ topic: "trip_pass", ...(trip ? { trip: trip.id } : {}) })}`}
                  className="font-medium text-accent hover:underline"
                >
                  {t("support")}
                </Link>
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {single !== null && (
                  <div className="flex flex-col gap-2 rounded-lg border border-line p-4">
                    <p className="font-display text-label-lg text-ink">{t("single.title", { price: euros(single) })}</p>
                    <p className="text-body-sm text-ink-soft">{forTrip ? t("single.hintTrip") : autoActivate ? t("single.hintOrigin") : t("single.hint")}</p>
                  </div>
                )}
                {pack && (
                  <div className="flex flex-col gap-2 rounded-lg border border-accent/40 bg-accent/5 p-4">
                    <p className="font-display text-label-lg text-ink">{t("pack.title", { count: pack.size, price: euros(pack.priceEur) })}</p>
                    <p className="text-body-sm text-ink-soft">
                      {t("pack.saving", { unit: euros(Math.floor((pack.priceEur / pack.size) * 100) / 100), single: euros(pack.singlePriceEur) })}
                    </p>
                    <p className="text-body-sm text-ink-soft">{autoActivate ? t("pack.hintTrip") : t("pack.hint")}</p>
                  </div>
                )}
              </div>

              <p className="text-body-sm text-ink">{t("emailNotice")}</p>
              <Checkbox checked={acceptSales} onChange={(event) => setAcceptSales(event.currentTarget.checked)} className="items-start">
                {t.rich("acceptSales", {
                  sales: (chunks) => (
                    <Link href="/legal/sales" target="_blank" className="font-medium text-accent hover:underline">
                      {chunks}
                    </Link>
                  ),
                })}
              </Checkbox>
              <Checkbox checked={waiveWithdrawal} onChange={(event) => setWaiveWithdrawal(event.currentTarget.checked)} className="items-start">
                {t("waiveWithdrawal")}
              </Checkbox>
              <div className="flex flex-wrap gap-2">
                {single !== null && (
                  <Button
                    variant={pack ? "secondary" : "primary"}
                    onClick={() => void pay(forTrip ? "trip" : "single")}
                    disabled={pending || !acceptSales || !waiveWithdrawal}
                  >
                    {t("single.pay", { price: euros(single) })}
                  </Button>
                )}
                {pack && (
                  <Button onClick={() => void pay("pack")} disabled={pending || !acceptSales || !waiveWithdrawal}>
                    {t("pack.pay", { count: pack.size, price: euros(pack.priceEur) })}
                  </Button>
                )}
              </div>
              {pending && <p className="text-body-sm text-ink-soft">{t("opening")}</p>}
            </>
          )}
        </Card>
      )}

      {error && <FormError>{t(`errors.${error}`)}</FormError>}
    </div>
  );
}
