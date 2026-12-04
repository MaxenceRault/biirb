// Bilan d'un voyage terminé (« Mon bilan », façon Wrapped) : calculé à partir du programme figé et du carnet du voyageur,
// sans IA ni appel au serveur. Jamais d'argent : les comptes restent dans l'onglet Dépenses.
import { minutesOf, tripDays } from "@/lib/tripDates";

type Category = "transport" | "lodging" | "activity" | "food";
type WrappedItem = { id: number; day: string; start_time: string; title: string; category: Category };
type WrappedAdded = { day: string; time: string; title: string; category: Category };
type WrappedPin = { name: string; latitude: number; longitude: number };

export type WrappedInput = {
  startDate: string;
  endDate: string;
  countries: string[];
  items: WrappedItem[];
  // Carnet du voyageur : activités pas faites, ajouts hors programme (null : programme suivi tel quel).
  journal: { skipped: number[]; added: WrappedAdded[] } | null;
  pins: WrappedPin[];
  route: [number, number][];
};

// Profil principal, tiré du rythme et des envies ; un trait en plus selon les horaires.
export const WRAPPED_PROFILES = ["marathoner", "gourmet", "nomad", "slow", "explorer"] as const;
export const WRAPPED_TRAITS = ["earlyBird", "nightOwl"] as const;
export type WrappedProfile = (typeof WRAPPED_PROFILES)[number];
export type WrappedTrait = (typeof WRAPPED_TRAITS)[number];

export type TripWrapped = {
  days: number;
  cities: number;
  countries: number;
  kilometers: number;
  planned: number;
  done: number;
  skipped: number;
  added: number;
  perDay: number;
  busiestDay: { day: string; count: number } | null;
  earliest: { day: string; time: string; title: string } | null;
  latest: { day: string; time: string; title: string } | null;
  meals: number;
  // Part des moments vécus (hors trajets et logements) passés à table, en pourcentage.
  foodShare: number;
  profile: WrappedProfile;
  trait: WrappedTrait | null;
};

// Seuils du profil : réglés pour qu'un voyage ordinaire tombe sur « explorer ».
const MARATHON_PER_DAY = 4;
const SLOW_PER_DAY = 1.5;
const GOURMET_FOOD_SHARE = 35;
const NOMAD_DAYS_PER_CITY = 2.5;
const EARLY_BIRD_BEFORE = 7 * 60 + 30;
const NIGHT_OWL_FROM = 22 * 60;
const EARTH_RADIUS_KM = 6371;

export function tripWrapped(input: WrappedInput): TripWrapped {
  const days = tripDays(input.startDate, input.endDate);
  const inTrip = new Set(days);
  const skippedIds = new Set(input.journal?.skipped ?? []);
  const program = input.items.filter((item) => inTrip.has(item.day));
  const done = program.filter((item) => !skippedIds.has(item.id));
  const added = (input.journal?.added ?? []).filter((entry) => inTrip.has(entry.day));

  // Ce que le voyageur a vraiment vécu : programme fait et ajouts, sans les trajets ni les nuits.
  const lived = [
    ...done.map((item) => ({ day: item.day, time: item.start_time, title: item.title, category: item.category })),
    ...added,
  ].filter((entry) => entry.category === "activity" || entry.category === "food");

  const perDayCount = new Map<string, number>();
  for (const entry of lived) perDayCount.set(entry.day, (perDayCount.get(entry.day) ?? 0) + 1);
  const busiest = [...perDayCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];

  const byTime = [...lived].sort((a, b) => minutesOf(a.time) - minutesOf(b.time) || a.day.localeCompare(b.day));
  const earliest = byTime[0] ?? null;
  const latest = byTime.at(-1) ?? null;

  const meals = lived.filter((entry) => entry.category === "food").length;
  const foodShare = lived.length > 0 ? Math.round((meals / lived.length) * 100) : 0;
  const perDay = days.length > 0 ? Math.round((lived.length / days.length) * 10) / 10 : 0;
  const cities = input.pins.length;

  return {
    days: days.length,
    cities,
    countries: new Set(input.countries).size,
    kilometers: Math.round(routeKilometers(input.route)),
    planned: program.length,
    done: done.length,
    skipped: program.length - done.length,
    added: added.length,
    perDay,
    busiestDay: busiest ? { day: busiest[0], count: busiest[1] } : null,
    earliest: earliest && { day: earliest.day, time: earliest.time, title: earliest.title },
    latest: latest && latest !== earliest ? { day: latest.day, time: latest.time, title: latest.title } : null,
    meals,
    foodShare,
    profile: profileOf({ perDay, foodShare, days: days.length, cities }),
    trait: earliest && minutesOf(earliest.time) < EARLY_BIRD_BEFORE ? "earlyBird" : latest && minutesOf(latest.time) >= NIGHT_OWL_FROM ? "nightOwl" : null,
  };
}

function profileOf({ perDay, foodShare, days, cities }: { perDay: number; foodShare: number; days: number; cities: number }): WrappedProfile {
  if (perDay >= MARATHON_PER_DAY) return "marathoner";
  if (foodShare >= GOURMET_FOOD_SHARE) return "gourmet";
  if (cities >= 3 && days / cities <= NOMAD_DAYS_PER_CITY) return "nomad";
  if (perDay > 0 && perDay <= SLOW_PER_DAY) return "slow";
  return "explorer";
}

// Distance à vol d'oiseau entre les villes successives du parcours (ordre de la carte).
function routeKilometers(route: [number, number][]) {
  let total = 0;
  for (let index = 1; index < route.length; index++) total += haversine(route[index - 1], route[index]);
  return total;
}

function haversine([lon1, lat1]: [number, number], [lon2, lat2]: [number, number]) {
  const rad = (value: number) => (value * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}
