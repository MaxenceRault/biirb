// Prépare src/server/places/places.json à partir des exports publics de GeoNames (https://www.geonames.org, licence
// CC BY 4.0 : la source est créditée dans l'app). Lancé à la main, rarement (mise à jour des noms, nouvelle langue) :
//
//   npx tsx scripts/build-places.mts <dossier>
//
// <dossier> contient les fichiers téléchargés depuis https://download.geonames.org/export/dump/ : countryInfo.txt,
// admin1CodesASCII.txt, allCountries.zip et alternateNamesV2.zip. Les archives sont lues en flux, sans être décompressées
// sur le disque (outil unzip du système requis).

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import readline from "node:readline";

const LANGUAGES = ["fr", "en"] as const;
// Pays retirés des suggestions (même règle que l'ancienne base de lieux).
const EXCLUDED_COUNTRIES = new Set(["IL"]);
const CITY_MIN_POPULATION = 5000;
// Lieux habités gardés : villes, villages, chefs-lieux. Écartés : quartiers (PPLX), lieux abandonnés ou historiques.
const CITY_CODES = new Set(["PPL", "PPLA", "PPLA2", "PPLA3", "PPLA4", "PPLA5", "PPLC", "PPLG", "PPLS", "PPLF", "PPLL", "PPLR"]);
const SEAT_CODES = new Set(["PPLC", "PPLA", "PPLA2"]);
// Régions géographiques (Tōhoku, Cyclades…) et îles : gardées si elles ont une page Wikipédia (lien recensé par
// GeoNames), signe d'un lieu connu.
const REGION_CODES = new Set(["RGN", "RGNH"]);
const ISLAND_CODES = new Set(["ISL", "ISLS", "ARCH"]);

const dir = process.argv[2];
if (!dir) throw new Error("Usage : npx tsx scripts/build-places.mts <dossier des fichiers GeoNames>");
const out = path.join(import.meta.dirname, "../src/server/places/places.json");

type Candidate = {
  id: number;
  kind: "country" | "admin1" | "city" | "region" | "island";
  country: string;
  admin1: string | null;
  latitude: number;
  longitude: number;
  population: number;
  name: string;
  names: Partial<Record<(typeof LANGUAGES)[number], { name: string; preferred: boolean }>>;
};

const round = (value: number) => Math.round(value * 10_000) / 10_000;
const started = Date.now();
const elapsed = () => `${((Date.now() - started) / 1000).toFixed(0)} s`;

// Pays : code ISO → identifiant GeoNames ; pays où le français est langue officielle (nom local = nom français).
const countryIds = new Map<number, string>();
const francophone = new Set<string>();
for (const line of fs.readFileSync(path.join(dir, "countryInfo.txt"), "utf8").split("\n")) {
  if (!line || line.startsWith("#")) continue;
  const columns = line.split("\t");
  if (!EXCLUDED_COUNTRIES.has(columns[0]) && columns[16]) countryIds.set(Number(columns[16]), columns[0]);
  // Première langue officielle seulement : en Belgique ou en Suisse, le nom local peut être néerlandais ou allemand.
  if (columns[15]?.split(",")[0]?.startsWith("fr")) francophone.add(columns[0]);
}
// Régions administratives (niveau 1) : identifiant GeoNames → « FR.11 ».
const admin1Ids = new Map<number, string>();
for (const line of fs.readFileSync(path.join(dir, "admin1CodesASCII.txt"), "utf8").split("\n")) {
  const columns = line.split("\t");
  if (columns[3]) admin1Ids.set(Number(columns[3]), columns[0]);
}
console.log(`[0/4] ${countryIds.size} pays, ${admin1Ids.size} régions administratives (${elapsed()})`);

// Lit chaque ligne du fichier texte d'une archive zip, en flux, avec l'outil unzip du système (archives de plusieurs
// centaines de Mo : la lecture en flux de fflate s'arrête avant la fin sur ces fichiers).
async function eachZippedLine(zipFile: string, entry: string, onLine: (line: string) => void) {
  const child = spawn("unzip", ["-p", zipFile, entry], { stdio: ["ignore", "pipe", "inherit"] });
  for await (const line of readline.createInterface({ input: child.stdout, crlfDelay: Infinity })) if (line) onLine(line);
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  if (code !== 0) throw new Error(`unzip ${entry} : code ${code}`);
}

// Passe 0 : lieux qui ont une page Wikipédia.
const linked = new Set<number>();
await eachZippedLine(path.join(dir, "alternateNamesV2.zip"), "alternateNamesV2.txt", (line) => {
  const c = line.split("\t");
  if (c[2] === "link" && c[3].includes("wikipedia.org")) linked.add(Number(c[1]));
});
console.log(`[1/4] ${linked.size} lieux avec une page Wikipédia (${elapsed()})`);

// Passe 1 : les lieux retenus.
const candidates = new Map<number, Candidate>();
let read = 0;
await eachZippedLine(path.join(dir, "allCountries.zip"), "allCountries.txt", (line) => {
  if (++read % 2_000_000 === 0) console.log(`      ${(read / 1e6).toFixed(0)} M lignes lues, ${candidates.size} lieux retenus (${elapsed()})`);
  const c = line.split("\t");
  const id = Number(c[0]);
  const featureClass = c[6];
  const code = c[7];
  const country = c[8];
  const population = Number(c[14]) || 0;
  let kind: Candidate["kind"] | null = null;
  if (countryIds.has(id)) kind = "country";
  else if (EXCLUDED_COUNTRIES.has(country) || !country) return;
  else if (featureClass === "A" && code === "ADM1" && admin1Ids.has(id)) kind = "admin1";
  else if (featureClass === "P" && CITY_CODES.has(code) && (population >= CITY_MIN_POPULATION || SEAT_CODES.has(code))) kind = "city";
  else if (featureClass === "L" && REGION_CODES.has(code) && linked.has(id)) kind = "region";
  else if (featureClass === "T" && ISLAND_CODES.has(code) && linked.has(id)) kind = "island";
  if (!kind) return;
  candidates.set(id, {
    id,
    kind,
    country: kind === "country" ? countryIds.get(id)! : country,
    admin1: c[10] && c[10] !== "00" ? `${country}.${c[10]}` : null,
    latitude: round(Number(c[4])),
    longitude: round(Number(c[5])),
    population,
    name: c[1],
    names: {},
  });
});
console.log(`[2/4] ${read} lieux GeoNames lus, ${candidates.size} retenus (${elapsed()})`);

// Passe 2 : noms français et anglais (nom usuel d'abord ; jamais un nom familier, historique ou un lien).
await eachZippedLine(path.join(dir, "alternateNamesV2.zip"), "alternateNamesV2.txt", (line) => {
  const c = line.split("\t");
  const place = candidates.get(Number(c[1]));
  const language = c[2] as (typeof LANGUAGES)[number];
  if (!place || !LANGUAGES.includes(language) || c[6] === "1" || c[7] === "1") return;
  const preferred = c[4] === "1";
  const current = place.names[language];
  if (!current || (preferred && !current.preferred)) place.names[language] = { name: c[3], preferred };
});
console.log(`[3/4] noms français et anglais associés (${elapsed()})`);

// Sortie compacte (tableaux) : lue une fois par le serveur, au premier besoin.
const admin1Codes = new Map([...admin1Ids].map(([id, code]) => [code, id]));
const rows = [...candidates.values()]
  .sort((a, b) => b.population - a.population || a.id - b.id)
  .map((place) => [
    place.id,
    { country: "p", admin1: "a", city: "c", region: "r", island: "i" }[place.kind],
    place.country,
    place.kind === "city" || place.kind === "island" || place.kind === "region" ? (admin1Codes.get(place.admin1 ?? "") ?? null) : null,
    place.latitude,
    place.longitude,
    place.population,
    // « Tōhoku Chihō » : le mot « région » japonais retiré du nom affiché.
    place.kind === "region" ? place.name.replace(/[\s-]Chih[oō]$/i, "") : place.name,
    // Pays francophone : son nom local fait foi, sauf nom français marqué usuel (« Mer-d'Eze » n'est pas Èze).
    (francophone.has(place.country) && place.kind !== "country" && !place.names.fr?.preferred ? null : place.names.fr?.name) ?? null,
    place.names.en?.name ?? null,
  ]);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(
  out,
  JSON.stringify({
    source: "GeoNames (https://www.geonames.org), CC BY 4.0",
    generated: new Date().toISOString().slice(0, 10),
    columns: ["id", "kind", "country", "admin1Id", "latitude", "longitude", "population", "name", "fr", "en"],
    places: rows,
  }),
);
const counts: Record<string, number> = {};
for (const row of rows) counts[row[1] as string] = (counts[row[1] as string] ?? 0) + 1;
console.log(`[4/4] ${rows.length} lieux écrits dans ${path.relative(process.cwd(), out)} (${(fs.statSync(out).size / 1e6).toFixed(1)} Mo) :`, counts, `(${elapsed()})`);
