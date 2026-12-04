import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";
import { getUserIdFromRequest } from "@/server/jwt";
import { getPostSlug, legacyPlaceId } from "@/server/services/post.service";
import { legacyPlaceQuerySchema, postIdSchema } from "@/schemas/post.schema";

const intl = createMiddleware(routing);

// Pages :
// 1. Anciens liens /post/{id} : redirection 308 avant le rendu (depuis la page, rendue en streaming, ce serait 200).
// 2. Anciens liens du feed sur l'accueil (/?q=, /?archetype=) : redirection 308 vers la page Explorer, mêmes paramètres.
// 3. Anciens liens de lieu (/tags?country=FR&state=IDF&city=Paris, avant GeoNames) : 308 vers /tags?place=<numéro>.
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

  // Anciens liens de lieu seulement (la base de lieux n'est chargée que pour eux).
  if (path === "/tags" && (searchParams.has("state") || searchParams.has("city"))) {
    const legacy = legacyPlaceQuerySchema.safeParse(Object.fromEntries(searchParams));
    const placeId = legacy.success ? legacyPlaceId(legacy.data.country, legacy.data.city ?? null) : null;
    if (placeId) return NextResponse.redirect(new URL(`${prefix}/tags?place=${placeId}`, request.url), 308);
  }

  return intl(request);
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
