"use client";

import { useEffect, useRef, useState } from "react";
import { localeHeaders } from "@/client/session";

// Lieu GeoNames renvoyé par /api/v1/locations : id (enregistré), nom et libellé en français.
export type Place = { id: number; kind: "country" | "admin1" | "region" | "island" | "city"; country: string; name: string; label: string };

const SEARCH_DELAY_MS = 250;

export function usePlaceSearch() {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState(false);
  // Recherche terminée sans résultat : le champ propose d'écrire le lieu dans les envies pour Biirbou.
  const [noResult, setNoResult] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Une réponse plus ancienne (frappe rapide) est ignorée.
  const lastRequest = useRef(0);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  function changeQuery(value: string) {
    setQuery(value);
    setError(false);
    setNoResult(false);
    clearTimeout(searchTimer.current);

    if (value.trim().length < 2) {
      lastRequest.current++;
      setPlaces([]);
      return;
    }
    searchTimer.current = setTimeout(() => search(value.trim()), SEARCH_DELAY_MS);
  }

  async function search(text: string) {
    const requestId = ++lastRequest.current;
    const response = await fetch(`/api/v1/locations?${new URLSearchParams({ q: text })}`, { headers: localeHeaders() }).catch(() => null);
    const data = response?.ok ? await response.json().catch(() => null) : null;
    if (requestId !== lastRequest.current) return;

    setError(!data);
    const found = (data?.places as Place[] | undefined) ?? [];
    setPlaces(found);
    setNoResult(Boolean(data) && found.length === 0);
  }

  function reset(nextQuery = "") {
    clearTimeout(searchTimer.current);
    lastRequest.current++;
    setQuery(nextQuery);
    setPlaces([]);
    setNoResult(false);
  }

  return { query, places, error, noResult, changeQuery, reset };
}
