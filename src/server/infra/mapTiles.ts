import "server-only";
import { VectorTile, type VectorTileFeature } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { z } from "zod";
import { getSiteUrl, isE2eMode } from "@/server/config";
import { logInfo } from "@/server/logger";

// Fond de carte des chapitres du carnet PDF : tuiles vectorielles OpenFreeMap (données OpenStreetMap, schéma OpenMapTiles),
// gratuites y compris en usage commercial, sans clé. Seuls les tracés sont gardés (eau, parcs, routes) : jamais un nom.
// Le service ne reçoit que les numéros des tuiles autour de la ville, aucune donnée du voyageur.
const TILEJSON_URL = "https://tiles.openfreemap.org/planet";
const ZOOM = 13;
// Taille d'une tuile dans le PDF, en points : un cadre A5 couvre environ 4 km de ville.
const TILE_SIZE = 280;
const TIMEOUT_MS = 5_000;
const TILEJSON_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHED_TILES = 48;
// Points plus proches que ça (en points PDF) : fusionnés, le fichier reste léger.
const MIN_STEP = 0.7;

// Tracés en coordonnées du cadre (origine en haut à gauche, y vers le bas, en points), au format d'un chemin SVG.
export type CityMap = {
  water: string[];
  green: string[];
  waterways: string[];
  majorRoads: string[];
  roads: string[];
  minorRoads: string[];
  rails: string[];
};

const tileJsonSchema = z.object({ tiles: z.array(z.string().startsWith("https://tiles.openfreemap.org/")).min(1) });

let tileTemplate: { url: string; expires: number } | null = null;
const tileCache = new Map<string, Promise<Uint8Array | null>>();

function userAgent() {
  return `Biirb/1.0 (${getSiteUrl()?.origin ?? "https://github.com/MaxenceRault/biirb"})`;
}

async function fetchBytes(url: string) {
  const response = await fetch(url, { headers: { "User-Agent": userAgent() }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`tiles ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

// Adresse des tuiles du moment (OpenFreeMap la change à chaque mise à jour des données).
async function tileUrl() {
  if (tileTemplate && tileTemplate.expires > Date.now()) return tileTemplate.url;
  const response = await fetch(TILEJSON_URL, { headers: { "User-Agent": userAgent() }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`tilejson ${response.status}`);
  const url = tileJsonSchema.parse(await response.json()).tiles[0];
  tileTemplate = { url, expires: Date.now() + TILEJSON_TTL_MS };
  return url;
}

function tile(template: string, x: number, y: number) {
  const url = template.replace("{z}", String(ZOOM)).replace("{x}", String(x)).replace("{y}", String(y));
  let cached = tileCache.get(url);
  if (!cached) {
    cached = fetchBytes(url).catch(() => null);
    if (tileCache.size >= MAX_CACHED_TILES) tileCache.delete(tileCache.keys().next().value as string);
    tileCache.set(url, cached);
  }
  return cached;
}

// Projection Web Mercator, en points au zoom choisi.
function project(latitude: number, longitude: number) {
  const scale = 2 ** ZOOM * TILE_SIZE;
  const sin = Math.sin((Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

const MAJOR = new Set(["motorway", "trunk", "primary"]);
const MEDIUM = new Set(["secondary", "tertiary"]);
const MINOR = new Set(["minor", "service"]);
const GREEN = new Set(["wood", "grass", "farmland", "wetland"]);

// Carte d'une ville centrée sur ses coordonnées, au format du cadre. null : service injoignable ou mode test (le
// chapitre sort sans carte, jamais d'erreur pour le voyageur).
export async function getCityMap(center: { latitude: number; longitude: number }, width: number, height: number): Promise<CityMap | null> {
  if (isE2eMode()) return null;
  try {
    const template = await tileUrl();
    const middle = project(center.latitude, center.longitude);
    const left = middle.x - width / 2;
    const top = middle.y - height / 2;
    const tiles: { x: number; y: number }[] = [];
    for (let x = Math.floor(left / TILE_SIZE); x <= Math.floor((left + width) / TILE_SIZE); x++) {
      for (let y = Math.floor(top / TILE_SIZE); y <= Math.floor((top + height) / TILE_SIZE); y++) tiles.push({ x, y });
    }
    const buffers = await Promise.all(tiles.map(({ x, y }) => tile(template, x, y)));
    if (buffers.every((buffer) => buffer === null)) return null;

    const map: CityMap = { water: [], green: [], waterways: [], majorRoads: [], roads: [], minorRoads: [], rails: [] };
    tiles.forEach(({ x, y }, index) => {
      const buffer = buffers[index];
      if (!buffer) return;
      const layers = new VectorTile(new PbfReader(buffer)).layers;
      const path = (feature: VectorTileFeature, close: boolean) =>
        toPath(feature, (px, py) => [x * TILE_SIZE + px * (TILE_SIZE / feature.extent) - left, y * TILE_SIZE + py * (TILE_SIZE / feature.extent) - top], width, height, close);
      const each = (name: string, visit: (feature: VectorTileFeature) => void) => {
        const layer = layers[name];
        for (let i = 0; layer && i < layer.length; i++) visit(layer.feature(i));
      };

      each("water", (feature) => push(map.water, path(feature, true)));
      each("park", (feature) => push(map.green, path(feature, true)));
      each("landcover", (feature) => {
        if (GREEN.has(String(feature.properties.class))) push(map.green, path(feature, true));
      });
      each("waterway", (feature) => {
        if (feature.properties.brunnel !== "tunnel") push(map.waterways, path(feature, false));
      });
      each("transportation", (feature) => {
        if (feature.type !== 2 || feature.properties.brunnel === "tunnel") return;
        const kind = String(feature.properties.class);
        const target = MAJOR.has(kind) ? map.majorRoads : MEDIUM.has(kind) ? map.roads : MINOR.has(kind) ? map.minorRoads : kind === "rail" ? map.rails : null;
        if (target) push(target, path(feature, false));
      });
    });
    return map;
  } catch (error) {
    logInfo("map-tiles", { event: "unavailable", message: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

function push(list: string[], path: string | null) {
  if (path) list.push(path);
}

// Chemin SVG d'un objet de la tuile ; null s'il tombe entièrement hors du cadre (marge comprise).
function toPath(
  feature: VectorTileFeature,
  place: (x: number, y: number) => [number, number],
  width: number,
  height: number,
  close: boolean,
) {
  const MARGIN = 20;
  let visible = false;
  const parts: string[] = [];
  for (const ring of feature.loadGeometry()) {
    let previous: [number, number] | null = null;
    const points: string[] = [];
    ring.forEach((point, index) => {
      const [px, py] = place(point.x, point.y);
      const last = index === ring.length - 1;
      if (previous && !last && Math.abs(px - previous[0]) < MIN_STEP && Math.abs(py - previous[1]) < MIN_STEP) return;
      if (px > -MARGIN && px < width + MARGIN && py > -MARGIN && py < height + MARGIN) visible = true;
      points.push(`${points.length === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`);
      previous = [px, py];
    });
    if (points.length > 1) parts.push(points.join("") + (close ? "Z" : ""));
  }
  return visible && parts.length > 0 ? parts.join("") : null;
}
