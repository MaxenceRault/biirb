"use client";

import { MENU_ITEM_CLASS_NAME, POPOVER_CLASS_NAME } from "@/components/ui/Popover";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { useDismiss } from "@/client/hooks/useDismiss";
import { useSwitchLocale } from "@/client/hooks/useSwitchLocale";
import { getSessionSnapshot, parseSessionUser, subscribeSession } from "@/client/session";
import { LOCALES, type AppLocale } from "@/lib/locales";

// Bouton « FR ▾ » de la Navbar, pour les visiteurs seulement : connecté, la langue se choisit dans l'onglet Paramètres
// du profil (même logique : useSwitchLocale). Session lue dans le navigateur : inconnue côté serveur → emplacement réservé.
export function LanguageSwitcher() {
  const snapshot = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => undefined);
  if (snapshot === undefined) return <span aria-hidden="true" className="block h-9 w-12" />;
  if (parseSessionUser(snapshot)) return null;
  return <LanguageMenu />;
}

function LanguageMenu() {
  const t = useTranslations("Navbar");
  const { current, pending, choose: switchTo } = useSwitchLocale();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, open, close);

  function choose(locale: AppLocale) {
    setOpen(false);
    switchTo(locale);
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
        <ul className={`absolute top-full right-0 z-50 mt-1.5 w-40 py-1.5 ${POPOVER_CLASS_NAME}`}>
          {LOCALES.map((locale) => (
            <li key={locale}>
              <button
                type="button"
                lang={locale}
                onClick={() => choose(locale)}
                aria-current={locale === current ? "true" : undefined}
                className={`${MENU_ITEM_CLASS_NAME} items-center justify-between gap-2 px-3 py-2 text-body-md text-ink-soft hover:text-ink aria-[current]:font-medium aria-[current]:text-ink`}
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
