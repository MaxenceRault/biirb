import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";
import { getUserIdFromRequest } from "@/server/jwt";
import { countryPlaceId, destinationExists, destinationPathOf, getPostSlug, legacyPlaceId } from "@/server/services/post.service";
import { destinationSlugSchema, legacyPlaceQuerySchema, placePageQuerySchema, postIdSchema } from "@/schemas/post.schema";

const intl = createMiddleware(routing);

// Pages :
// 1. Anciens liens /post/{id} : redirection 308 avant le rendu (depuis la page, rendue en streaming, ce serait 200).
// 2. Anciens liens du feed sur l'accueil (/?q=, /?archetype=) : redirection 308 vers la page Explorer, mêmes paramètres.
// 3. Liens de lieu /tags?place=<numéro>, /tags?country=FR et anciens /tags?country=FR&state=IDF&city=Paris (avant
//    GeoNames) : 308 vers la page destination /destinations/<pays>/<lieu> (#97). Adresse /destinations/… inconnue : vrai
//    404 décidé ici (la page, rendue en streaming, répondrait 200).
// 4. Langue : /en/… pour l'anglais, sans préfixe pour le français (réécrit vers le segment [locale]).
// API : routes privées refusées sans token valide (chaque controller revérifie aussi).
export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname.startsWith("/api/")) return api(request);

  const prefix = pathname === "/en" || pathname.startsWith("/en/") ? "/en" : "";
  const path = pathname.slice(prefix.length) || "/";

  if (path.startsWith("/post/")) {
    const id = postIdSchema.safeParse(path.slice("/post/".length));
    const slug = id.success ? await getPostSlug(id.data) : null;
    // Sans révéler l'existence d'un post masqué.
    if (slug) return NextResponse.redirect(new URL(`${prefix}/post/${slug}`, request.url), 308);
  }

  if (path === "/" && (searchParams.has("q") || searchParams.has("archetype"))) {
    return NextResponse.redirect(new URL(`${prefix}/explore${request.nextUrl.search}`, request.url), 308);
  }

  if (path.startsWith("/destinations/")) {
    const slug = destinationSlugSchema.safeParse(path.slice("/destinations/".length).split("/"));
    // Route inexistante : Next y répond par la page introuvable, avec le statut 404.
    if (!slug.success || !destinationExists(slug.data[0], slug.data[1] ?? null)) {
      return NextResponse.rewrite(new URL(`/${prefix ? "en" : "fr"}/destinations-introuvable`, request.url));
    }
  }

  // La base de lieux n'est chargée que pour ces liens.
  if (path === "/tags") {
    const destination = tagsDestination(Object.fromEntries(searchParams));
    if (destination) return NextResponse.redirect(new URL(`${prefix}${destination}`, request.url), 308);
  }

  return intl(request);
}

function tagsDestination(params: Record<string, string>): string | null {
  const query = placePageQuerySchema.safeParse(params);
  if (query.success) {
    const placeId = "place" in query.data ? query.data.place : countryPlaceId(query.data.country);
    return placeId ? destinationPathOf(placeId) : null;
  }
  const legacy = legacyPlaceQuerySchema.safeParse(params);
  const placeId = legacy.success ? legacyPlaceId(legacy.data.country, legacy.data.city ?? null) : null;
  return placeId ? destinationPathOf(placeId) : null;
}

async function api(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Le feed (GET /api/v1/posts) est public.
  if (request.method === "GET" && pathname === "/api/v1/posts") return NextResponse.next();
  // Le profil public d'un utilisateur (GET /api/v1/users/{pseudo}) se lit sans compte.
  // « me » (2 lettres) ne peut pas être un pseudo (3 à 30 caractères) : /api/v1/users/me reste privé.
  if (request.method === "GET" && /^\/api\/v1\/users\/[a-z0-9_]{3,30}$/.test(pathname)) return NextResponse.next();
  // Les commentaires d'un récit se lisent sans compte.
  if (request.method === "GET" && /^\/api\/v1\/posts\/\d+\/comments$/.test(pathname)) return NextResponse.next();
  // Vue d'un récit (compteur anonyme du profil créateur) : comptée aussi pour un visiteur sans compte.
  if (request.method === "POST" && /^\/api\/v1\/posts\/\d+\/view$/.test(pathname)) return NextResponse.next();

  if (!(await getUserIdFromRequest(request))) {
    return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // Toutes les pages, sauf les fichiers (point dans le nom) et les ressources de Next.
    "/((?!api/|_next/|_vercel/|.*\\..*).*)",
    // Les pages ne reçoivent pas le token (navigateur, pas de cookie) : seules ces routes API sont filtrées.
    "/api/v1/users/:path*",
    "/api/v1/posts/:path*",
    "/api/v1/trips/:path*",
    "/api/v1/admin/:path*",
    "/api/v1/tickets/:path*",
  ],
};
