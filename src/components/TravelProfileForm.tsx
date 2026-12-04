"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { apiFetch } from "@/client/session";
import type { Place } from "@/client/hooks/usePlaceSearch";
import { Button, buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { FilterBar, FilterChip } from "@/components/ui/FilterChip";
import { FormError } from "@/components/ui/FormError";
import { Icon } from "@/components/ui/Icon";
import { DestinationsField } from "@/components/TripContextBar";
import { TripPreferenceSliders } from "@/components/TripPreferenceSliders";
import type { Archetype } from "@/lib/posts";
import { TRAVEL_PROFILE_MAX_PLACES } from "@/schemas/travel-profile.schema";
import type { TripPreferences } from "@/schemas/trip.schema";

export type TravelProfile = { interests: Archetype[]; places: Place[]; style: TripPreferences };

type State =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; archetypes: Archetype[]; interests: string[]; places: Place[]; style: TripPreferences; version: number }
  | { status: "saved"; profile: TravelProfile };

// Parcours d'accueil (#91) : centres d'intérêt, destinations préférées et style de voyage, tout facultatif.
// welcome : juste après l'inscription (« Passer », puis suggestions) ; profile : modifiable depuis le profil.
export function TravelProfileForm({ mode, nextPath = "/explore" }: { mode: "welcome" | "profile"; nextPath?: string }) {
  const t = useTranslations("TravelProfile");
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<{ profile: TravelProfile | null; archetypes: Archetype[] }>("/api/v1/users/me/travel-profile").then((result) => {
      if (!active) return;
      if ("error" in result) {
        if (result.error === "UNAUTHORIZED") return router.replace("/login");
        return setState({ status: "error" });
      }
      const { profile, archetypes } = result.data;
      setState({
        status: "ready",
        archetypes,
        interests: profile?.interests.map(({ slug }) => slug) ?? [],
        places: profile?.places ?? [],
        style: profile?.style ?? {},
        version: 0,
      });
    });
    return () => {
      active = false;
    };
  }, [router]);

  // « Passer » : parcours marqué fait sans toucher aux envies (déjà saisies ou non), retour à la page prévue.
  async function skip() {
    setPending(true);
    setError(false);
    const result = await apiFetch("/api/v1/users/me/onboarding", { method: "POST" });
    setPending(false);
    if ("error" in result) return setError(true);
    router.push(nextPath);
  }

  async function save(body: { interests: string[]; placeIds: number[]; style: TripPreferences }) {
    setPending(true);
    setError(false);
    const result = await apiFetch<{ profile: TravelProfile }>("/api/v1/users/me/travel-profile", { method: "PUT", body });
    setPending(false);
    if ("error" in result) return setError(true);
    if (mode === "welcome") return setState({ status: "saved", profile: result.data.profile });
    setSavedOnce(true);
    // Destinations remises à jour (champ remonté) : lieux retenus par le serveur.
    setState((current) =>
      current.status === "ready" ? { ...current, places: result.data.profile.places, version: current.version + 1 } : current,
    );
  }

  if (state.status === "loading") return <Card className="h-64 animate-pulse bg-surface-muted" />;
  if (state.status === "error") return <FormError>{t("loadError")}</FormError>;
  if (state.status === "saved") return <WelcomeNext profile={state.profile} nextPath={nextPath} />;

  const ready = state;
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const placeIds = new FormData(event.currentTarget)
      .getAll("destination")
      .map((value) => (JSON.parse(String(value)) as { placeId: number }).placeId);
    void save({ interests: ready.interests, placeIds, style: ready.style });
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="flex flex-col gap-6">
      <Card className="flex flex-col gap-3 p-6">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-headline-sm text-ink">{t("interests.title")}</h2>
          <p className="text-body-sm text-ink-soft">{t("interests.hint")}</p>
        </div>
        <FilterBar label={t("interests.title")}>
          {ready.archetypes.map(({ slug, label }) => {
            const active = ready.interests.includes(slug);
            return (
              <FilterChip
                key={slug}
                active={active}
                onClick={() =>
                  setState({ ...ready, interests: active ? ready.interests.filter((other) => other !== slug) : [...ready.interests, slug] })
                }
              >
                {active && <Icon name="check" className="size-4" />}
                {label}
              </FilterChip>
            );
          })}
        </FilterBar>
      </Card>

      <Card className="flex flex-col gap-3 p-6">
        <div className="flex flex-col gap-1">
          <label htmlFor="travel-profile-places" className="font-display text-headline-sm text-ink">
            {t("places.title")}
          </label>
          <p className="text-body-sm text-ink-soft">{t("places.hint", { max: TRAVEL_PROFILE_MAX_PLACES })}</p>
        </div>
        <div className="rounded-lg bg-surface-muted px-3 py-2">
          <DestinationsField key={ready.version} id="travel-profile-places" max={TRAVEL_PROFILE_MAX_PLACES} initial={ready.places} optional />
        </div>
      </Card>

      <Card className="flex flex-col gap-5 p-6">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-headline-sm text-ink">{t("style.title")}</h2>
          <p className="text-body-sm text-ink-soft">{t("style.hint")}</p>
        </div>
        <TripPreferenceSliders value={ready.style} onChange={(style) => setState({ ...ready, style })} />
      </Card>

      <div className="flex flex-col items-end gap-2">
        <FormError>{error ? t("saveError") : null}</FormError>
        {savedOnce && !pending && (
          <p role="status" className="text-body-sm text-ink-soft">
            {t("saved")}
          </p>
        )}
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row">
          {mode === "welcome" && (
            <Button variant="secondary" disabled={pending} onClick={() => void skip()} className="w-full sm:w-auto">
              {t("skip")}
            </Button>
          )}
          <Button type="submit" disabled={pending} className="w-full gap-2 sm:w-auto">
            <Icon name="check" className="size-4.5" />
            {t(mode === "welcome" ? "submitWelcome" : "submit")}
          </Button>
        </div>
      </div>
    </form>
  );
}

// Profil (mode modification) : mêmes réglages que le parcours d'accueil, modifiables à tout moment.
export function TravelProfileSection() {
  const t = useTranslations("TravelProfile");
  return (
    <section aria-labelledby="travel-profile-title" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="travel-profile-title" className="font-display text-headline-md text-ink">
          {t("profileTitle")}
        </h2>
        <p className="text-body-sm text-ink-soft">{t("profileIntro")}</p>
        <Link href={`/welcome?${new URLSearchParams({ next: "/profile" })}`} className="flex w-fit items-center gap-1.5 text-label-md font-medium text-accent hover:underline">
          <Icon name="refresh" className="size-4" />
          {t("replay")}
        </Link>
      </div>
      <TravelProfileForm mode="profile" />
    </section>
  );
}

// Après le parcours : ce que Biirb propose de pertinent tout de suite (récits des destinations choisies, planificateur).
function WelcomeNext({ profile, nextPath }: { profile: TravelProfile; nextPath: string }) {
  const t = useTranslations("TravelProfile.next");
  return (
    <Card className="flex flex-col gap-4 p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-headline-sm text-ink">{t("title")}</h2>
        <p className="text-body-sm text-ink-soft">{t("intro")}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {profile.places.map((place) => (
          <li key={place.id}>
            <Link href={`/tags?place=${place.id}`} className="flex items-center gap-2 text-body-md font-medium text-accent hover:underline">
              <Icon name="pin" className="size-4" />
              {t("placeStories", { place: place.name })}
            </Link>
          </li>
        ))}
        <li>
          <Link href="/planner" className="flex items-center gap-2 text-body-md font-medium text-accent hover:underline">
            <Icon name="sparkles" className="size-4" />
            {t("planner")}
          </Link>
        </li>
        <li>
          <Link href="/planner/demo" className="flex items-center gap-2 text-body-md font-medium text-accent hover:underline">
            <Icon name="visibility" className="size-4" />
            {t("demo")}
          </Link>
        </li>
      </ul>
      <Link href={nextPath} className={buttonClassName("md", "self-end gap-2")}>
        {t("continue")}
        <Icon name="arrowBack" className="size-4.5 rotate-180" />
      </Link>
    </Card>
  );
}
