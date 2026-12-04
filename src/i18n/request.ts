import { locale as rootLocale } from "next/root-params";
import { getRequestConfig } from "next-intl/server";
import { DEFAULT_LOCALE, isLocale } from "@/lib/locales";
import { requestLocale } from "@/server/locale";

// Langue passée explicitement (emails, notifications : langue du compte), sinon celle de la requête d'API
// (withLocale), sinon le segment [locale] de la page (next/root-params, compatible avec cacheComponents). Inconnue → français.
export default getRequestConfig(async ({ locale }) => {
  const requested = locale ?? requestLocale() ?? (await rootLocale().catch(() => undefined));
  const resolved = isLocale(requested) ? requested : DEFAULT_LOCALE;

  return {
    locale: resolved,
    messages: (await import(`../../messages/${resolved}.json`)).default,
  };
});
