import type { TripPreferences } from "@/schemas/trip.schema";

// Voyage de démonstration (#92) : données fixes, jamais en base. Lecture seule par construction (aucun appel à l'API),
// réponses de Biirbou pré-enregistrées (aucun appel à l'IA). Textes dans messages/*.json → TripDemo, par clé.

export const DEMO_TRIP = {
  // Lisbonne (GeoNames) : destination préremplie par « Créer le mien ».
  placeId: 2267057,
  country: "PT",
  archetype: "city_break",
  travelers: 2,
  // Départ dans un mois : le voyage reste toujours « à venir ».
  startOffsetDays: 30,
  length: 4,
  preferences: { pace: -1, focus: -1 } satisfies TripPreferences,
  currency: "EUR",
  budget: { lodging: 480, transit: 120, dining: 320, activities: 180 },
} as const;

export type DemoCategory = "transport" | "lodging" | "activity" | "food";
// outdoor : surtout dehors (alerte météo du planning) ; rain : pluie prévue sur son créneau (démo de l'alerte).
export type DemoItem = { key: string; day: number; time: string; duration: number; category: DemoCategory; outdoor?: boolean; rain?: boolean };

export const DEMO_ITEMS: readonly DemoItem[] = [
  { key: "arrival", day: 0, time: "10:00", duration: 45, category: "transport" },
  { key: "market", day: 0, time: "12:30", duration: 75, category: "food" },
  { key: "alfama", day: 0, time: "15:00", duration: 120, category: "activity", outdoor: true },
  { key: "fado", day: 0, time: "20:30", duration: 120, category: "food" },
  { key: "jeronimos", day: 1, time: "09:30", duration: 90, category: "activity" },
  { key: "pasteis", day: 1, time: "11:15", duration: 30, category: "food" },
  { key: "belem", day: 1, time: "12:00", duration: 60, category: "activity", outdoor: true, rain: true },
  { key: "tram", day: 1, time: "16:00", duration: 60, category: "activity" },
  { key: "bairro", day: 1, time: "19:30", duration: 90, category: "food" },
  { key: "trainOut", day: 2, time: "08:30", duration: 45, category: "transport" },
  { key: "pena", day: 2, time: "09:30", duration: 150, category: "activity", outdoor: true },
  { key: "sintraLunch", day: 2, time: "12:30", duration: 60, category: "food" },
  { key: "regaleira", day: 2, time: "14:00", duration: 120, category: "activity", outdoor: true },
  { key: "trainBack", day: 2, time: "17:30", duration: 45, category: "transport" },
  { key: "lxFactory", day: 3, time: "10:00", duration: 90, category: "activity" },
  { key: "caisLunch", day: 3, time: "12:30", duration: 60, category: "food" },
  { key: "departure", day: 3, time: "15:00", duration: 45, category: "transport" },
];

// Carnet du voyageur pour « Mon bilan » de la démo : une activité pas faite, un ajout hors programme.
export const DEMO_JOURNAL = {
  skipped: ["tram"],
  added: [{ key: "nata", day: 1, time: "17:00", category: "food" }],
} as const satisfies { skipped: readonly string[]; added: readonly { key: string; day: number; time: string; category: DemoCategory }[] };

// Ce que Biirb propose encore après le voyage (onglet Après d'un vrai voyage), présenté sans données.
export const DEMO_AFTER_FEATURES = [
  { key: "feedback", icon: "sparkles" },
  { key: "story", icon: "edit" },
  { key: "worldMap", icon: "explore" },
  { key: "souvenir", icon: "book" },
] as const;

export const DEMO_TASKS = ["passport", "tickets", "sintra", "shoes"] as const;

// Carte : coordonnées fixes (pas de calcul serveur), séjours en index de jour [premier, dernier].
export const DEMO_PINS = [
  { key: "lisbon", latitude: 38.7223, longitude: -9.1393, stays: [[0, 1], [3, 3]] },
  { key: "sintra", latitude: 38.798, longitude: -9.388, stays: [[2, 2]] },
] as const;

// Questions proposées à Biirbou ; proposal : activité ajoutée au programme affiché si le voyageur accepte (rien n'est enregistré).
export const DEMO_QUESTIONS: readonly { key: string; proposal?: DemoItem }[] = [
  { key: "rain" },
  { key: "budget" },
  { key: "sunset", proposal: { key: "sunset", day: 0, time: "18:45", duration: 60, category: "activity", outdoor: true } },
];

// Jour AAAA-MM-JJ à `offset` jours de `from` (UTC, sans heure : pas de glissement de fuseau).
export function demoDay(from: Date, offset: number) {
  return new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + offset)).toISOString().slice(0, 10);
}

// Dates du voyage de démonstration, recalculées à chaque affichage.
export function demoDates(today: Date) {
  return { startDate: demoDay(today, DEMO_TRIP.startOffsetDays), endDate: demoDay(today, DEMO_TRIP.startOffsetDays + DEMO_TRIP.length - 1) };
}
