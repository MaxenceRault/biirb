// Langues de l'interface : partagé par le routage, le serveur (emails, exports, Biirbou) et les schémas Zod.
export const LOCALES = ["fr", "en"] as const;
export type AppLocale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: AppLocale = "fr";

export function isLocale(value: unknown): value is AppLocale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

// En-tête des appels à l'API : langue de la page, pour les noms de lieux renvoyés (jamais un cookie : CLAUDE.md, CSRF).
export const LOCALE_HEADER = "x-biirb-locale";

// Chemin d'une page dans une langue (liens des emails et des notifications) : français sans préfixe.
export function localePath(locale: AppLocale, path: string) {
  return locale === DEFAULT_LOCALE ? path : `/${locale}${path}`;
}

// Locale complète pour Intl (dates, nombres) : jamais celle de l'appareil, toujours celle de l'interface.
export const INTL_LOCALES: Record<AppLocale, string> = { fr: "fr-FR", en: "en-GB" };
