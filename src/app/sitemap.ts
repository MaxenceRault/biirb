import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getPathname } from "@/i18n/navigation";
import { LEGAL_PAGES } from "@/lib/legal";
import { LOCALES } from "@/lib/locales";
import { getSiteUrl } from "@/server/config";
import { listIndexableDestinations } from "@/server/services/post.service";

// Plan du site (#97) : pages publiques et destinations assez fournies (DESTINATION_MIN_STORIES), chacune dans les deux
// langues. Jamais les pages privées (voyages, profil, admin). Sans APP_URL (adresses absolues impossibles) : vide.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Lu à chaque demande : les récits changent, et la base n'est pas joignable pendant le build.
  await connection();
  const site = getSiteUrl();
  if (!site) return [];

  const entry = (path: string, lastModified?: string): MetadataRoute.Sitemap[number] => {
    const urls = Object.fromEntries(LOCALES.map((locale) => [locale, new URL(getPathname({ href: path, locale }), site).href]));
    return { url: urls.fr, lastModified, alternates: { languages: urls } };
  };
  const destinations = await listIndexableDestinations();
  return [
    entry("/"),
    entry("/explore"),
    entry("/planner/demo"),
    ...LEGAL_PAGES.map((page) => entry(`/legal/${page}`)),
    ...destinations.map(({ path, lastModified }) => entry(path, lastModified)),
  ];
}
