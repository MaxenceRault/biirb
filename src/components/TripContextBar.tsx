"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Autocomplete, type Suggestion } from "@/components/ui/Autocomplete";
import { Card } from "@/components/ui/Card";
import { DateRangePicker } from "@/components/ui/DateRangePicker";
import { FormError } from "@/components/ui/FormError";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { Archetype } from "@/lib/posts";
import { usePlaceSearch, type Place } from "@/client/hooks/usePlaceSearch";
import { FIELD_TOUCH_TEXT_CLASS_NAME } from "@/components/ui/Input";

type TripContextBarProps = {
  idPrefix: string;
  archetypes: readonly Archetype[];
  maxDays?: number;
  disablePast?: boolean;
  // Planificateur : plusieurs étapes (champs cachés « destination », JSON).
  maxDestinations?: number;
  // Planificateur : nombre de voyageurs (champ « travelers »).
  maxTravelers?: number;
  // Valeurs de départ (voyage importé d'un document, récit repris) ; à changer, remonter le composant (key).
  initial?: { destinations?: Place[]; startDate?: string | null; endDate?: string | null; travelers?: number | null; archetype?: string | null };
};

const CONTEXT_INPUT_CLASS_NAME =
  `w-full min-w-0 bg-transparent text-body-md ${FIELD_TOUCH_TEXT_CLASS_NAME} font-medium text-ink placeholder:text-ink-soft/50 focus:outline-none`;

// Partagée par l'éditeur de récit et le planificateur ; les champs partent avec le formulaire parent.
export function TripContextBar({ idPrefix, archetypes, maxDays, disablePast, maxDestinations, maxTravelers, initial }: TripContextBarProps) {
  const t = useTranslations("TripContextBar");

  return (
    <Card className={`grid grid-cols-1 gap-2 p-2 ${maxTravelers ? "md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.8fr)]" : "md:grid-cols-3"}`}>
      <ContextField icon="pin" label={t(maxDestinations ? "destinations" : "destination")} htmlFor={`${idPrefix}-destination`}>
        {maxDestinations ? (
          <DestinationsField id={`${idPrefix}-destination`} max={maxDestinations} initial={initial?.destinations} />
        ) : (
          <DestinationField id={`${idPrefix}-destination`} initial={initial?.destinations?.[0]} />
        )}
      </ContextField>

      <ContextField icon="calendar" label={t("timeline")} htmlFor={`${idPrefix}-dates`}>
        <DateRangePicker
          id={`${idPrefix}-dates`}
          startName="startDate"
          endName="endDate"
          maxDays={maxDays}
          disablePast={disablePast}
          initialStart={initial?.startDate}
          initialEnd={initial?.endDate}
        />
      </ContextField>

      <ContextField icon="category" label={t("archetype")} htmlFor={`${idPrefix}-archetype`}>
        <select
          id={`${idPrefix}-archetype`}
          name="archetype"
          defaultValue={archetypes.some(({ slug }) => slug === initial?.archetype) ? initial?.archetype ?? "" : ""}
          required
          className={`cursor-pointer ${CONTEXT_INPUT_CLASS_NAME}`}
        >
          <option value="" disabled>
            {t("archetypePlaceholder")}
          </option>
          {archetypes.map(({ slug, label }) => (
            <option key={slug} value={slug}>
              {label}
            </option>
          ))}
        </select>
      </ContextField>

      {maxTravelers && (
        <ContextField icon="group" label={t("travelers")} htmlFor={`${idPrefix}-travelers`}>
          <select id={`${idPrefix}-travelers`} name="travelers" defaultValue={String(initial?.travelers ?? 1)} required className={`cursor-pointer ${CONTEXT_INPUT_CLASS_NAME}`}>
            {Array.from({ length: maxTravelers }, (_, index) => index + 1).map((count) => (
              <option key={count} value={count}>
                {t("travelersCount", { count })}
              </option>
            ))}
          </select>
        </ContextField>
      )}
    </Card>
  );
}

// Seul un lieu choisi dans la liste est accepté (champ caché : son numéro GeoNames, revérifié par le serveur).
function DestinationField({ id, initial }: { id: string; initial?: Place }) {
  const t = useTranslations("TripContextBar");
  const input = useRef<HTMLInputElement>(null);
  const { query, places, error, noResult, changeQuery, reset } = usePlaceSearch();
  const [selected, setSelected] = useState<Place | null>(initial ?? null);

  // Lieu prérempli (récit tiré d'un voyage) : affiché comme s'il avait été choisi dans la liste, une seule fois.
  const prefilled = useRef(false);
  useEffect(() => {
    if (!initial || prefilled.current) return;
    prefilled.current = true;
    reset(initial.label);
  }, [initial, reset]);

  useEffect(() => {
    input.current?.setCustomValidity(query && !selected ? t("destinationPick") : "");
  }, [query, selected, t]);

  function handleSelect({ key }: Suggestion) {
    const place = places.find((option) => String(option.id) === key);
    if (!place) return;
    setSelected(place);
    reset(place.label);
  }

  return (
    <>
      <Autocomplete
        ref={input}
        id={id}
        value={query}
        onValueChange={(value) => {
          changeQuery(value);
          setSelected(null);
        }}
        suggestions={places.map(({ id: key, label }) => ({ key: String(key), label }))}
        onSelect={handleSelect}
        placeholder={t("destinationPlaceholder")}
        required
        className={`truncate ${CONTEXT_INPUT_CLASS_NAME}`}
      />
      {selected && <input type="hidden" name="destinationPlaceId" value={selected.id} />}
      {noResult && !selected && <span className="text-label-sm text-ink-soft">{t("placeNotFound")}</span>}
      {error && <FormError>{t("placesError")}</FormError>}
    </>
  );
}

// Étapes choisies une à une dans la liste (Biirbou en fait le parcours le plus logique) ; requis tant qu'aucune n'est choisie,
// sauf optional (destinations préférées du profil de voyage). Champs cachés « destination » lus par le formulaire parent.
// onChange : sélection remontée au parent (parcours d'accueil : gardée d'une étape à l'autre).
export function DestinationsField({
  id,
  max,
  initial = [],
  optional = false,
  onChange,
}: {
  id: string;
  max: number;
  initial?: Place[];
  optional?: boolean;
  onChange?: (places: Place[]) => void;
}) {
  const t = useTranslations("TripContextBar");
  const input = useRef<HTMLInputElement>(null);
  const { query, places, error, noResult, changeQuery, reset } = usePlaceSearch();
  const [selected, setSelected] = useState<Place[]>(initial.slice(0, max));
  const full = selected.length >= max;

  useEffect(() => {
    input.current?.setCustomValidity(query ? t("destinationPick") : "");
  }, [query, t]);

  function update(next: Place[]) {
    setSelected(next);
    onChange?.(next);
  }

  function handleSelect({ key }: Suggestion) {
    const place = places.find((option) => String(option.id) === key);
    if (!place) return;
    update(selected.some((option) => option.id === place.id) ? selected : [...selected, place].slice(0, max));
    reset("");
  }

  return (
    <>
      {selected.length > 0 && (
        <ul aria-label={t("destinations")} className="flex flex-wrap items-center gap-1 py-1">
          {selected.map((place) => (
            <li key={place.id} className="flex items-center gap-1">
              <span title={place.label} className="flex items-center gap-1 rounded-full bg-surface py-0.5 pr-1 pl-2.5 text-label-md text-ink">
                {place.name}
                <button
                  type="button"
                  onClick={() => update(selected.filter((option) => option.id !== place.id))}
                  aria-label={t("destinationRemove", { place: place.label })}
                  className="rounded-full p-0.5 text-ink-soft transition hover:bg-surface-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
                >
                  <Icon name="close" className="size-3.5" />
                </button>
              </span>
              <input type="hidden" name="destination" value={JSON.stringify({ placeId: place.id })} />
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <Autocomplete
          ref={input}
          id={id}
          value={query}
          onValueChange={changeQuery}
          suggestions={places.filter((place) => !selected.some((option) => option.id === place.id)).map(({ id: key, label }) => ({ key: String(key), label }))}
          onSelect={handleSelect}
          placeholder={t(selected.length > 0 ? "destinationAddPlaceholder" : "destinationPlaceholder")}
          required={!optional && selected.length === 0}
          className={`truncate ${CONTEXT_INPUT_CLASS_NAME}`}
        />
      )}
      {full && <span className="text-label-sm text-ink-soft">{t("destinationsFull", { max })}</span>}
      {noResult && <span className="text-label-sm text-ink-soft">{t(optional ? "placeNotFound" : "placeNotFoundTrip")}</span>}
      {error && <FormError>{t("placesError")}</FormError>}
    </>
  );
}

function ContextField({
  icon,
  label,
  htmlFor,
  children,
}: {
  icon: IconName;
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 transition focus-within:ring-2 focus-within:ring-accent/25">
      <Icon name={icon} className="size-5 text-ink-soft" />
      <div className="flex min-w-0 flex-1 flex-col">
        <label htmlFor={htmlFor} className="font-display text-label-sm text-ink-soft uppercase">
          {label}
        </label>
        {children}
      </div>
    </div>
  );
}
