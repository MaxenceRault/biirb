import { TRIP_PREFERENCE_KEYS, type TripPreferenceKey, type TripPreferences } from "@/schemas/trip.schema";

// Synthèse des préférences d'un voyage de groupe (#45), sans IA : même calcul pour l'écran et pour Biirbou.
// Anonyme : seulement des nombres de voyageurs, jamais qui a choisi quoi.
// lean : le groupe penche d'un côté (personne de l'autre) ; level = moyenne des avis donnés, arrondie (-2 à +2).
// split : des voyageurs de chaque côté ; low / high = moyenne arrondie de chaque côté.
export type GroupPreference =
  | { key: TripPreferenceKey; kind: "lean"; level: number; count: number }
  | { key: TripPreferenceKey; kind: "split"; low: { level: number; count: number }; high: { level: number; count: number } };

export type GroupSynthesis = { answered: number; entries: GroupPreference[] };

// Au moins deux voyageurs ont donné leurs préférences : la synthèse du groupe remplace celles du créateur.
export const GROUP_MIN_ANSWERS = 2;

// Arrondi symétrique (Math.round(-1.5) vaut -1 mais Math.round(1.5) vaut 2) : les deux côtés d'un curseur se valent.
const mean = (values: number[]) => {
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sign(average) * Math.round(Math.abs(average));
};

export function groupSynthesis(answers: TripPreferences[]): GroupSynthesis {
  const entries = TRIP_PREFERENCE_KEYS.flatMap((key): GroupPreference[] => {
    // Absent ou 0 : « peu importe », ne pèse d'aucun côté.
    const values = answers.map((answer) => answer[key] ?? 0);
    const low = values.filter((value) => value < 0);
    const high = values.filter((value) => value > 0);
    if (low.length > 0 && high.length > 0) {
      return [{ key, kind: "split", low: { level: mean(low), count: low.length }, high: { level: mean(high), count: high.length } }];
    }
    const side = low.length > 0 ? low : high;
    return side.length > 0 ? [{ key, kind: "lean", level: mean(side), count: side.length }] : [];
  });
  return { answered: answers.length, entries };
}
