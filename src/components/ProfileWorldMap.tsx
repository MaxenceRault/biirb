"use client";

import { useLocale, useTranslations } from "next-intl";
import { TripMap } from "@/components/TripMap";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { countryName, flagEmoji } from "@/lib/country";

type City = { name: string; latitude: number; longitude: number };

// « Ma carte du monde » : pays des voyages terminés, et sur son propre profil la carte de ses villes (sans dates).
export function ProfileWorldMap({ countries, cities = [] }: { countries: string[]; cities?: City[] }) {
  const t = useTranslations("Profile.world");
  const locale = useLocale();
  if (countries.length === 0) return null;
  return (
    <section aria-labelledby="profile-world-title" className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3 p-6">
        <h2 id="profile-world-title" className="flex items-center gap-2 font-display text-headline-sm text-ink">
          <Icon name="explore" className="size-5 text-accent" />
          {t("title")}
        </h2>
        <p className="text-body-sm text-ink-soft">{t("summary", { countries: countries.length, cities: cities.length })}</p>
        <ul className="flex flex-wrap gap-2">
          {countries.map((code) => (
            <li key={code} className="flex items-center gap-1.5 rounded-lg bg-surface-muted px-3 py-1.5 text-body-sm text-ink">
              <span aria-hidden="true">{flagEmoji(code)}</span>
              {countryName(code, locale)}
            </li>
          ))}
        </ul>
      </Card>
      {cities.length > 0 && (
        <TripMap
          title={t("mapTitle")}
          label={t("mapLabel")}
          map={{ pins: cities.map((city) => ({ ...city, stays: [] })), route: [] }}
        />
      )}
    </section>
  );
}
