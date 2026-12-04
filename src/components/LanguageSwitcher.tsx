"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { useDismiss } from "@/client/hooks/useDismiss";
import { apiFetch, getSessionSnapshot, parseSessionUser } from "@/client/session";
import { usePathname, useRouter } from "@/i18n/navigation";
import { LOCALES, type AppLocale } from "@/lib/locales";

// Bouton « FR ▾ » de la Navbar : même page dans l'autre langue (paramètres et fragment gardés, ex. le code d'invitation).
// Connecté : la langue est aussi gardée sur le compte (emails, notifications, exports, Biirbou), sans bloquer le changement.
export function LanguageSwitcher() {
  const t = useTranslations("Navbar");
  const current = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, open, close);

  function choose(locale: AppLocale) {
    setOpen(false);
    if (locale === current) return;
    if (parseSessionUser(getSessionSnapshot())) void apiFetch("/api/v1/users/me/locale", { method: "PUT", body: { locale } });
    const { search, hash } = window.location;
    startTransition(() => router.replace(`${pathname}${search}${hash}`, { locale, scroll: false }));
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={t("language", { current: t(`languages.${current}`) })}
        disabled={pending}
        className="flex items-center gap-1 rounded-lg px-2 py-1.5 font-display text-label-lg text-ink-soft uppercase transition hover:bg-surface-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none disabled:opacity-60"
      >
        {current}
        <Icon name="chevronDown" className="size-4" />
      </button>
      {open && (
        <ul className="absolute top-full right-0 z-50 mt-1.5 w-40 rounded-lg border border-line bg-surface py-1.5 shadow-lg">
          {LOCALES.map((locale) => (
            <li key={locale}>
              <button
                type="button"
                lang={locale}
                onClick={() => choose(locale)}
                aria-current={locale === current ? "true" : undefined}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-body-md text-ink-soft transition hover:bg-canvas hover:text-ink aria-[current]:font-medium aria-[current]:text-ink"
              >
                {t(`languages.${locale}`)}
                {locale === current && <Icon name="check" className="size-4 text-accent" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
