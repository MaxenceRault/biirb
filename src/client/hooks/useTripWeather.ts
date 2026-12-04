"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/client/session";
import type { TripWeatherKind, TripWeatherRisk } from "@/schemas/trip.schema";

export type DayWeather = { day: string; place: string | null; kind: TripWeatherKind; min: number; max: number; precipitationMm: number };
// risks : activités en extérieur dont le créneau tombe sous la pluie, la neige ou l'orage.
// updatedAt : heure de calcul des prévisions (ISO) ; hors ligne, la réponse gardée en cache peut dater.
export type TripWeather = {
  days: DayWeather[];
  unavailable: boolean;
  risks: { itemId: number; kind: TripWeatherRisk }[];
  updatedAt: string | null;
};

// Prévisions du voyage (#26), lues à l'ouverture (le serveur les garde en cache), à la reconnexion et quand une activité
// en extérieur change de créneau (outdoorKey). Échec de l'appel : unavailable, pour le dire à l'écran (#68).
export function useTripWeather(tripId: string, enabled: boolean, outdoorKey = "") {
  const [weather, setWeather] = useState<TripWeather | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void apiFetch<TripWeather>(`/api/v1/trips/${tripId}/weather`).then((result) => {
      if (!cancelled) setWeather("data" in result ? result.data : { days: [], unavailable: true, risks: [], updatedAt: null });
    });
    return () => {
      cancelled = true;
    };
  }, [tripId, enabled, outdoorKey]);

  return enabled ? weather : null;
}
