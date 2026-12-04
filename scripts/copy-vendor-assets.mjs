// Fichiers de dépendances servis par le site lui-même (CSP 'self'), copiés depuis node_modules avant dev et build, toujours
// à la version installée (dossiers ignorés par git) :
// - worker de la carte (MapLibre), qui importe maplibre-gl-shared.mjs par un chemin relatif : les deux sont copiés ;
// - police des drapeaux (country-flag-emoji-polyfill, dessins Twemoji CC BY 4.0) pour Windows, qui n'a pas d'emoji drapeau.
import { copyFileSync, mkdirSync } from "node:fs";

const copies = [
  ["node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre/maplibre-gl-worker.mjs"],
  ["node_modules/maplibre-gl/dist/maplibre-gl-shared.mjs", "public/maplibre/maplibre-gl-shared.mjs"],
  ["node_modules/country-flag-emoji-polyfill/dist/TwemojiCountryFlags.woff2", "public/fonts/TwemojiCountryFlags.woff2"],
];

copies.forEach(([source, target], index) => {
  mkdirSync(target.slice(0, target.lastIndexOf("/")), { recursive: true });
  copyFileSync(source, target);
  console.log(`[${index + 1}/${copies.length}] ${target}`);
});
