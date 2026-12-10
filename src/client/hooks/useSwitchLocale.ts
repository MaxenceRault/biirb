"use client";

import { useTransition } from "react";
import { useLocale } from "next-intl";
import { apiFetch, getSessionSnapshot, parseSessionUser } from "@/client/session";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/lib/locales";

// Même page dans l'autre langue (paramètres et fragment gardés, ex. le code d'invitation). Connecté : la langue est
// aussi gardée sur le compte (emails, notifications, exports, Biirbou), sans bloquer le changement.
export function useSwitchLocale() {
  const current = useLocale() as AppLocale;
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  function choose(locale: AppLocale) {
    if (locale === current) return;
    if (parseSessionUser(getSessionSnapshot())) void apiFetch("/api/v1/users/me/locale", { method: "PUT", body: { locale } });
    const { search, hash } = window.location;
    startTransition(() => router.replace(`${pathname}${search}${hash}`, { locale, scroll: false }));
  }

  return { current, pending, choose };
}
