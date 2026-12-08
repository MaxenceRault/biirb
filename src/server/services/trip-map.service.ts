import "server-only";
import { serverLocale } from "@/server/locale";
import { type CityMatch, countryPlace, findCitiesInText, getPlace, type Place, placeCoordinates, timeZoneAt } from "@/server/services/location.service";
import { forecastDays, type ForecastResult } from "@/server/services/weather.service";
import { countryName } from "@/lib/country";
import { type TripDestinationRow, type TripItemRow, type TripRow } from "@/server/repositories/trip.repository";
import { tripDays } from "@/lib/tripDates";
import { allTripDays, DAY_MS, dayRanges, isDuringTrip, localDateTime, tripLength } from "@/server/tripDays";

// Lien Google Maps d'un jour : au-delà, Maps ignore les étapes.
const MAPS_MAX_STOPS = 10;
type MapPin = { name: string; latitude: number; longitude: number; stays: { start: string; end: string }[] };

// Carte : les villes citées dans le planning (jour par jour, donc à jour après chaque modification), un repère par ville
// avec ses dates ; le tracé suit l'ordre des visites. À défaut : séjours donnés par l'IA, puis étapes choisies (sans dates).
export function tripMap(trip: TripRow, items: TripItemRow[]): { pins: MapPin[]; route: [number, number][] } {
  const { pins, visits } = citiesByDay(trip, items);
  if (pins.size > 0) {
    const list = [...pins.values()].map(({ days, ...pin }) => ({ ...pin, stays: dayRanges([...days]) }));
    return { pins: list, route: visits.map((key) => [pins.get(key)!.longitude, pins.get(key)!.latitude]) };
  }
  const fallback: MapPin[] =
    trip.stops.length > 0
      ? trip.stops.map((stop) => ({ name: stop.name, latitude: stop.latitude, longitude: stop.longitude, stays: [{ start: stop.start_day, end: stop.end_day }] }))
      : tripDestinations(trip).flatMap((place) => {
          const step = stepPlace(place);
          const point = step && placeCoordinates(step.id);
          return step && point ? [{ name: step.name, ...point, stays: [] }] : [];
        });
  return { pins: fallback, route: fallback.map((pin) => [pin.longitude, pin.latitude]) };
}

const CITY_JUMP_KM = 80;
// Villes du voyage jour par jour (carte, heure locale, météo, trajets) : la ville enregistrée de chaque jour (trip_day,
// fixée à la génération ou à l'import : jamais d'homonyme), sinon celles citées dans le planning (anciens voyages).
function citiesByDay(trip: TripRow, items: TripItemRow[]) {
  if (trip.days.length > 0) return recordedCitiesByDay(trip);
  return citiesInPlanning(trip, items);
}

function recordedCitiesByDay(trip: TripRow) {
  const pins = new Map<string, MapPin & { days: Set<string> }>();
  const visits: string[] = [];
  const cityOfDay = new Map<string, DayArea>();
  const recorded = new Map(trip.days.map((entry) => [entry.day, entry.place_id]));
  let current: number | undefined;
  for (const day of allTripDays(trip.start_date, trip.end_date)) {
    // Jour sans ville enregistrée : le voyageur est encore dans la ville de la veille.
    current = recorded.get(day) ?? current;
    const place = current !== undefined ? getPlace(current) : null;
    const point = place && placeCoordinates(place.id);
    if (!place || !point) continue;
    const key = String(place.id);
    if (!pins.has(key)) pins.set(key, { name: place.name, ...point, stays: [], days: new Set() });
    pins.get(key)!.days.add(day);
    if (visits.at(-1) !== key) visits.push(key);
    cityOfDay.set(day, { name: place.kind === "country" ? null : place.name, ...point, country: place.country });
  }
  return { pins, visits, cityOfDay };
}

// Villes citées dans le planning, avec les jours où le voyageur y est (anciens voyages sans ville du jour enregistrée).
function citiesInPlanning(trip: TripRow, items: TripItemRow[]) {
  const countries = [...new Set([...tripDestinations(trip).map((place) => place.country_code), ...trip.stops.map((stop) => stop.country_code)])];
  const pins = new Map<string, MapPin & { days: Set<string> }>();
  const visits: string[] = [];
  // Dernière ville citée chaque jour : là où dort le voyageur.
  const cityOfDay = new Map<string, DayArea>();
  const countryOf = new Map<string, string>();
  const lastOfDay = new Map<string, string>();
  let here: CityMatch | null = null;
  for (const item of items) {
    for (const city of findCitiesInText(`${item.title}. ${item.description ?? ""}`, countries)) {
      // Seuls un trajet ou un hébergement déplacent loin le voyageur : un restaurant « Kyoto » à Paris ou « Osaka
      // Ramen » à Tokyo ne le téléporte pas (activité ou repas au-delà de 80 km de la ville actuelle : ignoré).
      const moves = item.category === "transport" || item.category === "lodging";
      if (here && !moves && distanceKm(here, city) > CITY_JUMP_KM) continue;
      here = city;
      const key = `${city.country}:${city.name}`;
      if (!pins.has(key)) pins.set(key, { name: city.name, latitude: city.latitude, longitude: city.longitude, stays: [], days: new Set() });
      countryOf.set(key, city.country);
      pins.get(key)!.days.add(item.day);
      if (visits.at(-1) !== key) visits.push(key);
      lastOfDay.set(item.day, key);
    }
  }

  // Jour sans ville citée (journée libre, quartier…) : le voyageur est encore dans la dernière ville.
  let current: string | undefined;
  for (const day of allTripDays(trip.start_date, trip.end_date)) {
    if (lastOfDay.has(day)) current = lastOfDay.get(day);
    else if (current) pins.get(current)!.days.add(day);
    if (current) {
      const { name, latitude, longitude } = pins.get(current)!;
      cityOfDay.set(day, { name, latitude, longitude, country: countryOf.get(current)! });
    }
  }
  return { pins, visits, cityOfDay };
}

// Où est le voyageur un jour donné (heure locale, recherche des lieux de ses activités) : ville citée ce jour-là ou
// la veille, sinon séjour donné par Biirbou, sinon première étape. name : null hors ville citée.
export type DayArea = { name: string | null; latitude: number; longitude: number; country: string };

export function tripDayAreas(trip: TripRow, items: TripItemRow[]): (day: string) => DayArea | null {
  const { cityOfDay } = citiesByDay(trip, items);
  const firstPlace = routeOrder(tripDestinations(trip))[0];
  const first = firstPlace && stepPlace(firstPlace);
  const firstPoint = first && placeCoordinates(first.id);
  return (day) => {
    const city = cityOfDay.get(day);
    if (city) return city;
    const stop = trip.stops.find((option) => option.start_day <= day && day <= option.end_day) ?? trip.stops[0];
    if (stop) return { name: stop.name, latitude: stop.latitude, longitude: stop.longitude, country: stop.country_code };
    return first && firstPoint ? { name: first.kind === "country" ? null : first.name, ...firstPoint, country: first.country } : null;
  };
}

type TripLocalNow = { day: string; dayNumber: number; time: string; timeZone: string; free: FreeSlot };
// until null : plus rien de prévu aujourd'hui (libre jusqu'à minuit). startedItemId : dernière activité commencée, peut-être encore en cours.
type FreeSlot = { minutes: number; until: string | null; nextItemId: number | null; startedItemId: number | null };

// Voyage en cours : jour du planning et heure locale là où est le voyageur (fuseau de la ville du jour, sinon du séjour,
// sinon de la première étape). null avant ou après le voyage. Les heures du planning sont déjà celles de la destination.
export function tripLocalNow(trip: TripRow, items: TripItemRow[], now = new Date()): TripLocalNow | null {
  const areaOf = tripDayAreas(trip, items);
  const today = now.toISOString().slice(0, 10);
  // Selon le fuseau, la date locale est la veille, le jour même ou le lendemain de la date UTC.
  for (const offset of [0, -1, 1]) {
    const day = new Date(Date.parse(`${today}T12:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);
    if (!isDuringTrip(trip.start_date, trip.end_date, day)) continue;
    const point = areaOf(day);
    const timeZone = point ? timeZoneAt(point) : null;
    if (!timeZone) continue;
    const local = localDateTime(now, timeZone);
    if (local.day === day) return { day, dayNumber: tripLength(trip.start_date, day), time: local.time, timeZone, free: freeSlot(items, day, local.time) };
  }
  return null;
}

// Temps libre jusqu'à la prochaine activité du jour. Le planning n'a que des heures de début : ni durée ni trajet comptés.
export function freeSlot(items: TripItemRow[], day: string, time: string): FreeSlot {
  const today = items.filter((item) => item.day === day).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const next = today.find((item) => item.start_time > time);
  const started = today.findLast((item) => item.start_time <= time);
  const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
  // L'activité commencée occupe encore le voyageur jusqu'à sa fin estimée (durée connue).
  const busyUntil = started?.duration_minutes ? Math.max(minutes(time), minutes(started.start_time) + started.duration_minutes) : minutes(time);
  return {
    minutes: Math.max(0, (next ? minutes(next.start_time) : 24 * 60) - busyUntil),
    until: next?.start_time ?? null,
    nextItemId: next?.id ?? null,
    startedItemId: started?.id ?? null,
  };
}

// Jour du voyage en cours à la destination (null : avant, après) : prioritaire pour les temps de trajet.
export function liveTripDay(trip: TripRow, items: TripItemRow[]) {
  return tripLocalNow(trip, items)?.day ?? null;
}

export function liveDay(now: TripLocalNow | null) {
  return now && { day: now.day, dayNumber: now.dayNumber };
}

const WEATHER_HORIZON_DAYS = 9;
// La discussion n'attend pas la météo plus longtemps : sans elle, Biirbou répond avec la saison (#68 : il le sait).
const CHAT_WEATHER_WAIT_MS = 2_500;

export async function tripForecast(trip: TripRow, items: TripItemRow[]): Promise<ForecastResult> {
  // Veille comprise : selon le fuseau, la date locale de la destination est encore celle d'hier en UTC.
  const from = new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);
  const until = new Date(Date.now() + WEATHER_HORIZON_DAYS * DAY_MS).toISOString().slice(0, 10);
  const areaOf = tripDayAreas(trip, items);
  const requests = tripDays(trip.start_date, trip.end_date)
    .filter((day) => day >= from && day <= until)
    .flatMap((day) => {
      const area = areaOf(day);
      // Activités marquées en extérieur seulement : inconnu (null) ou à l'abri, jamais d'alerte.
      const outdoor = items.filter((item) => item.day === day && item.outdoor === true);
      return area ? [{ day, place: { name: area.name, latitude: area.latitude, longitude: area.longitude }, items: outdoor }] : [];
    });
  if (requests.length === 0) return { days: [], unavailable: false, risks: [], updatedAt: null };
  return forecastDays(requests);
}

// null : voyage hors de la fenêtre des prévisions (plus de 9 jours) ou passé.
export async function chatWeather(trip: TripRow, items: TripItemRow[]): Promise<ForecastResult | null> {
  const timeout = new Promise<ForecastResult>((resolve) => setTimeout(() => resolve({ days: [], unavailable: true, risks: [], updatedAt: null }), CHAT_WEATHER_WAIT_MS));
  const result = await Promise.race([tripForecast(trip, items), timeout]).catch((): ForecastResult => ({ days: [], risks: [], unavailable: true, updatedAt: null }));
  return result.days.length === 0 && !result.unavailable ? null : result;
}

// Tout voyage a au moins une étape (trip_destination, anciens voyages recopiés par la migration du 19/10).
export function tripDestinations(trip: TripRow): TripDestinationRow[] {
  return trip.destinations;
}

// Étapes rangées selon le trajet le plus court qui passe une fois par chacune (8 étapes au plus : toutes les permutations
// sont testées). Le modèle suit l'ordre reçu : sans cela, il fait des allers-retours. Étapes sans coordonnées à la fin.
export function routeOrder(destinations: TripDestinationRow[]): TripDestinationRow[] {
  const located = destinations.flatMap((place) => {
    const step = stepPlace(place);
    const point = step && placeCoordinates(step.id);
    return point ? [{ place, point }] : [];
  });
  const unlocated = destinations.filter((place) => !located.some((stop) => stop.place === place));
  if (located.length < 3) return [...located.map((stop) => stop.place), ...unlocated];

  const legs = located.map((from) => located.map((to) => distanceKm(from.point, to.point)));
  let best: number[] = located.map((_, index) => index);
  let bestLength = Infinity;
  const visit = (path: number[], length: number) => {
    if (length >= bestLength) return;
    if (path.length === located.length) {
      best = path;
      bestLength = length;
      return;
    }
    for (let next = 0; next < located.length; next++) {
      if (!path.includes(next)) visit([...path, next], path.length === 0 ? 0 : length + legs[path[path.length - 1]][next]);
    }
  };
  visit([], 0);
  return [...best.map((index) => located[index].place), ...unlocated];
}

// Distance à vol d'oiseau (formule de haversine).
export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(radians(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// Lieu d'une étape : son lieu GeoNames, sinon (ancienne étape non convertie) son pays.
export function stepPlace(step: TripDestinationRow): Place | null {
  return (step.place_id !== null ? getPlace(step.place_id) : null) ?? countryPlace(step.country_code);
}

export function destinationLabel(step: TripDestinationRow) {
  return stepPlace(step)?.label ?? countryName(step.country_code, serverLocale());
}

// Libellé d'un lieu enregistré (récit, tag) : « Nauplie, Péloponnèse, Grèce ».
export function placeLabel(placeId: number | null, country: string) {
  return (placeId !== null ? getPlace(placeId)?.label : null) ?? countryName(country, serverLocale());
}



// Itinéraire Google Maps de chaque jour (recherche par nom de lieu, sans clé d'API). Transports exclus : ce ne sont pas des étapes.
export function dayMapsUrls(trip: TripRow, items: TripItemRow[]): Record<string, string> {
  const destination = mapsArea(tripDestinations(trip));
  const stopsByDay = new Map<string, string[]>();
  for (const item of items) {
    if (item.category === "transport") continue;
    stopsByDay.set(item.day, [...(stopsByDay.get(item.day) ?? []), destination ? `${item.title}, ${destination}` : item.title]);
  }

  const urls: Record<string, string> = {};
  for (const [day, all] of stopsByDay) {
    const stops = all.slice(0, MAPS_MAX_STOPS);
    const params =
      stops.length === 1
        ? new URLSearchParams({ api: "1", query: stops[0] })
        : new URLSearchParams({
            api: "1",
            origin: stops[0],
            destination: stops[stops.length - 1],
            ...(stops.length > 2 ? { waypoints: stops.slice(1, -1).join("|") } : {}),
          });
    urls[day] = `https://www.google.com/maps/${stops.length === 1 ? "search" : "dir"}/?${params}`;
  }
  return urls;
}

// Zone ajoutée au nom de chaque étape Maps : la destination, le pays commun aux étapes, sinon rien (titre seul).
function mapsArea(destinations: TripDestinationRow[]) {
  if (destinations.length === 1) return destinationLabel(destinations[0]);
  const countries = new Set(destinations.map((place) => place.country_code));
  return countries.size === 1 ? countryName(destinations[0].country_code, serverLocale()) : null;
}
