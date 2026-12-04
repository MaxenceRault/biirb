import "server-only";
import { locale as rootLocale } from "next/root-params";
import { DEFAULT_LOCALE, isLocale } from "@/lib/locales";
import { inLocale } from "@/server/locale";

// Page (Server Component) : appels aux services dans la langue de l'URL (/en/…). À part de locale.ts : next/root-params
// est refusé dans le middleware (proxy.ts), qui importe des services.
export async function inPageLocale<T>(run: () => Promise<T>): Promise<T> {
  const requested = await rootLocale().catch(() => undefined);
  return inLocale(isLocale(requested) ? requested : DEFAULT_LOCALE, run);
}
