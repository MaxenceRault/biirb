// Biirb hors ligne : le planificateur (pages, voyages, dépenses) reste consultable sans réseau.
// Lecture seule : seules les requêtes GET sont mises en cache ; les modifications exigent le réseau.
// Pages et données gardées seulement avec « Se souvenir de moi » (sinon la session finit sans déconnexion qui les efface) ;
// effacées à la déconnexion (src/client/session.ts).

const STATIC_CACHE = "brb-static-v1";
const PAGE_CACHE = "brb-pages";
const DATA_CACHE = "brb-data";
// Cache vide posé par src/client/session.ts tant que la session est « Se souvenir de moi ».
const REMEMBERED_MARKER = "brb-remembered";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("brb-static-") && key !== STATIC_CACHE).map((key) => caches.delete(key))))
      .then(purgeIfNotRemembered)
      .then(() => self.clients.claim()),
  );
});

// Notification d'un voyage partagé (push web, src/server/infra/webPush.ts) : texte affiché tel quel par le système.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(typeof data.title === "string" ? data.title : "Biirb", {
      body: typeof data.body === "string" ? data.body : "",
      icon: "/icons/icon-192.png",
      data: { url: plannerPath(data.url) },
    }),
  );
});

// Clic : onglet déjà ouvert sur le voyage, sinon nouvel onglet. Jamais une adresse hors du planificateur.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = plannerPath(event.notification.data?.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).pathname === path);
      return open ? open.focus() : self.clients.openWindow(path);
    }),
  );
});

function plannerPath(value) {
  return typeof value === "string" && /^(\/en)?\/planner\/[0-9a-f-]{36}$/.test(value) ? value : "/planner";
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Fichiers versionnés par leur nom : jamais modifiés, le cache suffit.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request).then((cached) => cached ?? fetchAndStore(request, STATIC_CACHE)));
    return;
  }
  // Voyages en français (/planner) et en anglais (/en/planner).
  if (request.mode === "navigate" && /^(\/en)?\/planner/.test(url.pathname)) {
    event.respondWith(networkFirst(request, PAGE_CACHE));
    return;
  }
  // Clé = URL et langue : l'en-tête Authorization (token en mémoire, perdu hors ligne) n'est pas comparé.
  if (url.pathname.startsWith("/api/v1/trips")) {
    event.respondWith(networkFirst(request, DATA_CACHE));
  }
});

// Pages des voyages ouvertes par un lien de l'app (navigation de Next, jamais vue ici comme une page) :
// hors ligne, Next retombe sur un chargement complet, qui doit trouver la page en cache (src/client/session.ts).
const PAGE_PATH = /^(\/en)?\/planner(\/[0-9a-f-]{36})?$/;
const MAX_KEPT_PAGES = 40;

self.addEventListener("message", (event) => {
  if (event.data?.type !== "keep-offline" || !Array.isArray(event.data.paths)) return;
  const paths = event.data.paths.filter((path) => typeof path === "string" && PAGE_PATH.test(path)).slice(0, MAX_KEPT_PAGES);
  event.waitUntil(keepPagesOffline(paths));
});

async function keepPagesOffline(paths) {
  if (!(await caches.has(REMEMBERED_MARKER))) return;
  const assets = new Set();
  for (const path of paths) {
    const response = await fetchAndStore(new Request(new URL(path, self.location.origin)), PAGE_CACHE).catch(() => null);
    if (!response?.ok) continue;
    // Scripts et styles de la page : sans eux, la page en cache ne s'afficherait pas.
    for (const asset of (await response.text()).match(/\/_next\/static\/[^"'\\\s)]+/g) ?? []) assets.add(asset);
  }
  const cache = await caches.open(STATIC_CACHE);
  for (const asset of assets) {
    const request = new Request(new URL(asset, self.location.origin));
    if (!(await cache.match(request))) await fetchAndStore(request, STATIC_CACHE).catch(() => null);
  }
}

async function fetchAndStore(request, cacheName) {
  const response = await fetch(request);
  if (response.ok && (cacheName === STATIC_CACHE || (await caches.has(REMEMBERED_MARKER)))) {
    const cache = await caches.open(cacheName);
    await cache.put(cacheKey(request, cacheName), response.clone());
  }
  return response;
}

async function networkFirst(request, cacheName) {
  try {
    return await fetchAndStore(request, cacheName);
  } catch (error) {
    // Données d'une session non mémorisée (cache d'une version précédente, réponse arrivée après la déconnexion) : jamais servies.
    if (await purgeIfNotRemembered()) throw error;
    const cached = await caches.match(cacheKey(request, cacheName), { cacheName });
    if (cached) return cached;
    throw error;
  }
}

// Données de l'API : une entrée par langue (noms de lieux traduits, en-tête x-biirb-locale de src/client/session.ts),
// sinon une réponse en français serait servie hors ligne sur /en. Paramètre de la clé seulement, jamais envoyé au serveur.
function cacheKey(request, cacheName) {
  if (cacheName !== DATA_CACHE) return request.url;
  const url = new URL(request.url);
  url.searchParams.set("__locale", request.headers.get("x-biirb-locale") === "en" ? "en" : "fr");
  return url.href;
}

async function purgeIfNotRemembered() {
  if (await caches.has(REMEMBERED_MARKER)) return false;
  await Promise.all([caches.delete(PAGE_CACHE), caches.delete(DATA_CACHE)]);
  return true;
}
