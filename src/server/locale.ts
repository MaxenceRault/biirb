import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { DEFAULT_LOCALE, isLocale, LOCALE_HEADER, type AppLocale } from "@/lib/locales";

// Langue de la requête en cours, posée une fois à l'entrée (page, controller) et lue au fond du serveur (noms de lieux,
// libellés) sans la passer de fonction en fonction. Hors d'une requête posée : français.
const store = new AsyncLocalStorage<AppLocale>();

export function inLocale<T>(locale: AppLocale, run: () => T): T {
  return store.run(locale, run);
}

export function serverLocale(): AppLocale {
  return store.getStore() ?? DEFAULT_LOCALE;
}

// Langue posée par withLocale / inPageLocale, sinon undefined (configuration de next-intl).
export function requestLocale(): AppLocale | undefined {
  return store.getStore();
}

// En-tête envoyé par le navigateur (langue de la page, src/client/session.ts). Valeur inconnue : français.
export function localeOf(request: Request): AppLocale {
  const value = request.headers.get(LOCALE_HEADER);
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

// Route handler dont tout le travail se fait dans la langue de la page qui appelle (noms de lieux renvoyés).
export function withLocale<A extends [Request, ...unknown[]], R>(handler: (...args: A) => R) {
  return (...args: A): R => inLocale(localeOf(args[0]), () => handler(...args));
}
