import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/server/config";

// Pages personnelles ou sans intérêt pour un moteur de recherche (#97) : jamais explorées. Les pages destinations trop
// maigres sont exclues par leur balise noindex (elles restent explorées pour suivre leurs liens).
const PRIVATE = ["/api/", "/admin", "/planner", "/profile", "/login", "/welcome", "/support", "/passes", "/post/new", "/api-docs"];

export default function robots(): MetadataRoute.Robots {
  const site = getSiteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/planner/demo", "/en/planner/demo"],
      disallow: [...PRIVATE, ...PRIVATE.filter((path) => !path.startsWith("/api")).map((path) => `/en${path}`)],
    },
    sitemap: site ? new URL("/sitemap.xml", site).href : undefined,
  };
}
