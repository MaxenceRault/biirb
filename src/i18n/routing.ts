import { defineRouting } from "next-intl/routing";
import { DEFAULT_LOCALE, LOCALES } from "@/lib/locales";

// Français sans préfixe (les liens existants ne changent pas), anglais sous /en.
// Ni détection par Accept-Language ni cookie NEXT_LOCALE : la langue ne vient que de l'URL (CLAUDE.md : aucun nouveau cookie).
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "as-needed",
  localeDetection: false,
  localeCookie: false,
});
