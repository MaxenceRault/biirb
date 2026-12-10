"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { apiFetch, loginPath } from "@/client/session";
import type { Place } from "@/client/hooks/usePlaceSearch";
import { Button } from "@/components/ui/Button";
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
  | { status: "ready"; archetypes: Archetype[]; interests: string[]; places: Place[]; style: TripPreferences; version: number };

// Envies de voyage (#91) dans le profil : centres d'intérêt, destinations préférées et style de voyage, tout facultatif.
// Mêmes réglages que le parcours d'accueil (WelcomeOnboarding), modifiables à tout moment.
export function TravelProfileForm() {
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
        if (result.error === "UNAUTHORIZED") return router.replace(loginPath());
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

  async function save(body: { interests: string[]; placeIds: number[]; style: TripPreferences }) {
    setPending(true);
    setError(false);
    const result = await apiFetch<{ profile: TravelProfile }>("/api/v1/users/me/travel-profile", { method: "PUT", body });
    setPending(false);
    if ("error" in result) return setError(true);
    setSavedOnce(true);
    // Destinations remises à jour (champ remonté) : lieux retenus par le serveur.
    setState((current) =>
      current.status === "ready" ? { ...current, places: result.data.profile.places, version: current.version + 1 } : current,
    );
  }

  if (state.status === "loading") return <Card className="h-64 animate-pulse bg-surface-muted" />;
  if (state.status === "error") return <FormError>{t("loadError")}</FormError>;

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
          <Button type="submit" disabled={pending} className="w-full gap-2 sm:w-auto">
            <Icon name="check" className="size-4.5" />
            {t("submit")}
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
      </div>
      <TravelProfileForm />
    </section>
  );
}
