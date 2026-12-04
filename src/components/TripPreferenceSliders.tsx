"use client";

import { useTranslations } from "next-intl";
import { TRIP_PREFERENCE_KEYS, type TripPreferenceKey, type TripPreferences } from "@/schemas/trip.schema";

// Curseurs « Affinez vos envies » (étape 2 de la création) : 5 crans de -2 à +2, au milieu « peu importe ».
// Seules ces valeurs partent au serveur, qui les traduit en phrases fixes pour Biirbou.
// compact : une seule colonne (colonne étroite, préférences d'un membre du groupe).
export function TripPreferenceSliders({
  value,
  onChange,
  compact = false,
}: {
  value: TripPreferences;
  onChange: (value: TripPreferences) => void;
  compact?: boolean;
}) {
  const t = useTranslations("Planner.preferences");

  function set(key: TripPreferenceKey, level: number) {
    onChange({ ...value, [key]: level === 0 ? undefined : level });
  }

  return (
    <div className={compact ? "grid gap-y-5" : "grid gap-x-10 gap-y-6 md:grid-cols-2"}>
      {TRIP_PREFERENCE_KEYS.map((key) => {
        const level = value[key] ?? 0;
        const id = `trip-preference-${key}`;
        return (
          <div key={key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={id} className="font-display text-label-lg text-ink">
                {t(`${key}.label`)}
              </label>
              <span className={`text-label-md ${level === 0 ? "text-ink-soft" : "text-accent"}`}>{t(`${key}.levels.${level + 2}`)}</span>
            </div>
            <div className="relative">
              <input
                id={id}
                type="range"
                min={-2}
                max={2}
                step={1}
                value={level}
                onChange={(event) => set(key, Number(event.currentTarget.value))}
                aria-valuetext={t(`${key}.levels.${level + 2}`)}
                className="relative z-10 h-2 w-full cursor-pointer accent-accent"
              />
              {/* Les 5 crans visibles sous le curseur (le milieu, « peu importe », plus marqué). Décalage = demi-curseur. */}
              <div aria-hidden="true" className="mt-1 flex justify-between px-[7px]">
                {[-2, -1, 0, 1, 2].map((step) => (
                  <span
                    key={step}
                    className={`w-0.5 rounded-full ${step === 0 ? "h-2.5" : "h-1.5"} ${step === level ? "bg-accent" : step === 0 ? "bg-ink-soft/60" : "bg-ink-soft/35"}`}
                  />
                ))}
              </div>
            </div>
            <div aria-hidden="true" className="flex justify-between gap-3 text-label-sm text-ink-soft">
              <span>{t(`${key}.left`)}</span>
              <span className="text-right">{t(`${key}.right`)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
