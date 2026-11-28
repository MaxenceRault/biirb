import "server-only";
import tzLookup from "@photostructure/tz-lookup";
import placesFile from "@/server/places/places.json";

// Lieux de GeoNames (CC BY 4.0, crédité dans l'app), préparés par scripts/build-places.mts : pays, régions
// administratives, régions géographiques (Tōhoku), îles (Cyclades) et villes de 5 000 habitants ou plus. Un lieu est
// identifié par son numéro GeoNames (placeId) ; il s'affiche en français, sinon sous son nom local.

export type PlaceKind = "country" | "admin1" | "region" | "island" | "city";

export type Place = {
  id: number;
  kind: PlaceKind;
  // Code ISO du pays (drapeau, filtres, prompts).
  country: string;
  // Nom affiché (« Nauplie ») et libellé complet (« Nauplie, Péloponnèse, Grèce »).
  name: string;
  label: string;
};

export type PlacePoint = { latitude: number; longitude: number };

type Row = [number, string, string, number | null, number, number, number, string, string | null, string | null];
type Entry = Place & PlacePoint & { population: number; admin1Id: number | null; keys: string[]; localName: string; englishName: string | null };

const KINDS: Record<string, PlaceKind> = { p: "country", a: "admin1", r: "region", i: "island", c: "city" };
// Pays d'abord, puis régions géographiques et îles, puis villes, puis régions administratives (« Kyoto » : la ville
// avant la préfecture ; « Crète » : l'île).
const KIND_RANK: Record<PlaceKind, number> = { country: 0, region: 1, island: 1, city: 2, admin1: 3 };
const MAX_RESULTS = 8;
const countryNames = new Intl.DisplayNames(["fr"], { type: "region" });

let entries: Map<number, Entry> | null = null;
let countries: Map<string, Entry> | null = null;

function load() {
  if (entries) return { entries, countries: countries! };
  entries = new Map();
  countries = new Map();
  const rows = (placesFile as unknown as { places: Row[] }).places;
  // Pays et régions d'abord : le libellé d'une ville cite sa région et son pays.
  for (const pass of [["p"], ["a", "r", "i"], ["c"]]) {
    for (const [id, kindCode, country, admin1Id, latitude, longitude, population, local, french, english] of rows) {
      if (!pass.includes(kindCode)) continue;
      const kind = KINDS[kindCode];
      const name = kind === "country" ? (countryNames.of(country) ?? french ?? local) : (french ?? local);
      const parents =
        kind === "country" ? [] : [kind === "admin1" ? null : (admin1Id !== null ? entries.get(admin1Id)?.name : null), countries.get(country)?.name ?? country];
      const entry: Entry = {
        id,
        kind,
        country,
        name,
        label: [name, ...parents].filter((part, index, all) => part && all.indexOf(part) === index).join(", "),
        latitude,
        longitude,
        population,
        admin1Id,
        localName: local,
        englishName: english,
        keys: [...new Set([name, local, english].flatMap((value) => (value ? [normalize(value)] : [])))],
      };
      entries.set(id, entry);
      if (kind === "country") countries.set(country, entry);
    }
  }
  return { entries, countries };
}

function toPlace({ id, kind, country, name, label }: Entry): Place {
  return { id, kind, country, name, label };
}

// « kyoto » trouve « Kyōto », « mont saint » trouve « Le Mont-Saint-Michel ».
function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Recherche (champ « étapes », éditeur de récit) : début du nom ou d'un de ses mots, en français, local ou anglais.
export function searchPlaces(query: string): Place[] {
  const search = normalize(query);
  if (!search) return [];
  const scored: { entry: Entry; score: number }[] = [];
  for (const entry of load().entries.values()) {
    let score = -1;
    for (const key of entry.keys) {
      if (key === search) score = Math.max(score, 3);
      else if (key.startsWith(search)) score = Math.max(score, 2);
      else if (key.includes(` ${search}`)) score = Math.max(score, 1);
    }
    if (score >= 0) scored.push({ entry, score });
  }
  // Un même lieu décrit plusieurs fois par GeoNames (la Crète : île, région, région administrative) : une seule suggestion.
  const seen = new Set<string>();
  return scored
    .sort((a, b) => b.score - a.score || KIND_RANK[a.entry.kind] - KIND_RANK[b.entry.kind] || b.entry.population - a.entry.population)
    .filter(({ entry }) => {
      const key = entry.kind === "city" ? `${entry.id}` : `${entry.country}:${normalize(entry.name)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_RESULTS)
    .map(({ entry }) => toPlace(entry));
}

export function getPlace(id: number): Place | null {
  const entry = load().entries.get(id);
  return entry ? toPlace(entry) : null;
}

// Nom court affiché à côté du drapeau (cartes de récit et de voyage) : null pour un pays entier ou un lieu inconnu.
export function shortPlaceName(id: number | null): string | null {
  const entry = id !== null ? load().entries.get(id) : undefined;
  return entry && entry.kind !== "country" ? entry.name : null;
}

// Ajoute le nom affiché du lieu enregistré (destination d'un récit ou d'un voyage) à une ligne lue en base.
export function withPlaceName<T extends { destination_place_id: number | null }>(row: T): T & { destination_name: string | null } {
  return { ...row, destination_name: shortPlaceName(row.destination_place_id) };
}

export function countryPlace(country: string): Place | null {
  const entry = load().countries.get(country);
  return entry ? toPlace(entry) : null;
}

export function placeCoordinates(id: number): PlacePoint | null {
  const entry = load().entries.get(id);
  return entry ? { latitude: entry.latitude, longitude: entry.longitude } : null;
}

// ≈ 80 km : villes rattachées à une région géographique ou une île (GeoNames ne dit pas lesquelles en font partie).
const AREA_RADIUS_DEGREES = 0.72;

// Périmètre d'un lieu pour retrouver les récits qui s'y passent : pays entier (ids null), région administrative et ses
// villes, ville seule, région géographique ou île et les villes proches de son centre (approximation).
export function placeScope(id: number): { country: string; ids: number[] | null } | null {
  const { entries: all } = load();
  const entry = all.get(id);
  if (!entry) return null;
  if (entry.kind === "country") return { country: entry.country, ids: null };
  if (entry.kind === "city") return { country: entry.country, ids: [id] };
  const scale = Math.cos((entry.latitude * Math.PI) / 180);
  const ids = [id];
  for (const other of all.values()) {
    if (other.country !== entry.country || other.kind !== "city") continue;
    const inside =
      entry.kind === "admin1"
        ? other.admin1Id === id
        : Math.hypot(other.latitude - entry.latitude, (other.longitude - entry.longitude) * scale) <= AREA_RADIUS_DEGREES;
    if (inside) ids.push(other.id);
  }
  return { country: entry.country, ids };
}

// Noms pour un prompt ou une page : « Nauplie », région « Péloponnèse », pays « Grèce ».
export type PlaceNames = { name: string; region: string | null; country: string; kind: PlaceKind };

export function describePlace(id: number): PlaceNames | null {
  const { entries: all, countries: byCode } = load();
  const entry = all.get(id);
  if (!entry) return null;
  const region = entry.admin1Id !== null && entry.kind !== "admin1" && entry.kind !== "country" ? (all.get(entry.admin1Id)?.name ?? null) : null;
  return { name: entry.name, region, country: byCode.get(entry.country)?.name ?? entry.country, kind: entry.kind };
}

// Fuseau horaire IANA d'un point (ex. « Asia/Tokyo »), calculé hors ligne : null si les coordonnées sont invalides.
export function timeZoneAt({ latitude, longitude }: PlacePoint) {
  try {
    return tzLookup(latitude, longitude);
  } catch {
    return null;
  }
}

// ≈ 30 km.
const NEAREST_CITY_MAX_DEGREES = 0.27;

// Ville la plus proche d'un point (position du voyageur), à 30 km au plus : null en pleine nature ou en mer.
export function nearestCity({ latitude, longitude }: PlacePoint) {
  let best: { entry: Entry; distance: number } | null = null;
  const scale = Math.cos((latitude * Math.PI) / 180);
  for (const entry of load().entries.values()) {
    if (entry.kind !== "city") continue;
    const dLat = entry.latitude - latitude;
    if (Math.abs(dLat) > NEAREST_CITY_MAX_DEGREES) continue;
    // Distance approchée (projection équirectangulaire), suffisante à cette échelle.
    const distance = Math.hypot(dLat, (entry.longitude - longitude) * scale);
    if (distance <= NEAREST_CITY_MAX_DEGREES && (!best || distance < best.distance)) best = { entry, distance };
  }
  return best && { city: best.entry.name, country: countryNames.of(best.entry.country) ?? best.entry.country };
}

// Nom comparable entre deux sources (accents, casse, suffixes administratifs « -shi », « City », « Prefecture »…).
function nameKey(name: string) {
  return normalize(name)
    .replace(/ (shi|city|ku|prefecture|province|region|chiho)$/, "")
    .replace(/^(prefecture de|province de|region de) /, "")
    .trim();
}

// Lieu d'un pays retrouvé par ses noms possibles (écrits par l'IA ou lus dans un document : anglais, local, français).
// Ville d'abord (la plus peuplée en cas d'homonymes, celle de la région indiquée si elle est donnée), sinon région ou
// île. Dans la région indiquée seulement, une orthographe voisine suffit (« Irakleio » → Irákleion).
export function findPlace(country: string, names: string[], region: string | null = null): Place | null {
  const { entries: all, countries: byCode } = load();
  if (!byCode.has(country)) return null;
  const wanted = new Set(names.map(nameKey).filter((key) => key.length >= 2));
  if (wanted.size === 0) return null;
  // Région inconnue de la base (« Norte », découpage statistique…) : ignorée, sinon elle écarterait la bonne ville.
  const givenRegion = region ? nameKey(region) : "";
  const regionKnown = (key: string) =>
    [...all.values()].some((entry) => entry.country === country && entry.kind !== "city" && entry.keys.some((name) => nameKey(name) === key));
  const regionKey = givenRegion && regionKnown(givenRegion) ? givenRegion : "";
  const regionOf = (entry: Entry) => (entry.admin1Id !== null ? all.get(entry.admin1Id) : undefined);
  const inRegion = (entry: Entry) => Boolean(regionKey) && Boolean(regionOf(entry)?.keys.some((key) => nameKey(key) === regionKey));
  const matches: Entry[] = [];
  const close: Entry[] = [];
  for (const entry of all.values()) {
    if (entry.country !== country || entry.kind === "country") continue;
    const keys = entry.keys.map(nameKey);
    if (keys.some((key) => wanted.has(key))) matches.push(entry);
    else if (regionKey && entry.kind === "city" && inRegion(entry)) {
      const near = keys.some((key) => [...wanted].some((name) => Math.min(name.length, key.length) >= 5 && (key.startsWith(name) || name.startsWith(key))));
      if (near) close.push(entry);
    }
  }
  const byPreference = (a: Entry, b: Entry) =>
    Number(b.kind === "city") - Number(a.kind === "city") || Number(inRegion(b)) - Number(inRegion(a)) || b.population - a.population;
  // Ville et sa propre région du même nom (Porto et le district de Porto) : la ville.
  const namesake = matches.find((entry) => entry.kind === "city" && matches.some((other) => other.id === entry.admin1Id));
  const found =
    namesake ?? matches.sort(byPreference).find((entry) => !regionKey || inRegion(entry) || entry.kind !== "city") ?? close.sort(byPreference)[0] ?? matches[0];
  return found ? toPlace(found) : null;
}

export type CityMatch = { id: number; name: string; country: string; latitude: number; longitude: number };

// Noms de villes qui sont aussi des mots courants dans un planning en français (faux positifs).
const CITY_DENYLIST = new Set(["date", "sens", "tours", "orange", "marche", "plage", "port", "centre", "ville", "nord", "sud", "ouest", "parc", "musee", "temple", "gare", "chateau", "pont", "lac", "mont", "nice"]);
// Noms les plus courts écartés (« Ami », « Ise »…) : trop de faux positifs.
const CITY_MIN_LENGTH = 4;
const CITY_MAX_WORDS = 4;
const cityIndexes = new Map<string, Map<string, CityMatch>>();

// Villes d'un pays par nom (français, local, anglais), calculé une fois par pays. Homonymes : la plus peuplée.
function cityIndex(country: string) {
  let index = cityIndexes.get(country);
  if (index) return index;
  index = new Map();
  const cities = [...load().entries.values()].filter((entry) => entry.country === country && entry.kind === "city").sort((a, b) => b.population - a.population);
  for (const city of cities) {
    for (const key of city.keys.map(nameKey)) {
      if (key.length < CITY_MIN_LENGTH || CITY_DENYLIST.has(key) || index.has(key)) continue;
      index.set(key, { id: city.id, name: city.name, country, latitude: city.latitude, longitude: city.longitude });
    }
  }
  cityIndexes.set(country, index);
  return index;
}

// Villes de ces pays citées dans un texte, dans l'ordre. Seulement un nom écrit avec une majuscule (nom propre).
export function findCitiesInText(text: string, countryCodes: string[]): CityMatch[] {
  const words = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((match) => match[0]);
  const indexes = countryCodes.map(cityIndex);
  const found: CityMatch[] = [];
  for (let start = 0; start < words.length; start++) {
    if (words[start][0] === words[start][0].toLowerCase()) continue;
    for (let count = Math.min(CITY_MAX_WORDS, words.length - start); count >= 1; count--) {
      const key = nameKey(words.slice(start, start + count).join(" "));
      const city = indexes.map((index) => index.get(key)).find(Boolean);
      if (city) {
        found.push(city);
        start += count - 1;
        break;
      }
    }
  }
  return found;
}
