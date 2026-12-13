"use client";

import { usePathname } from "@/i18n/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "@/components/ui/Icon";
import { useDismiss } from "@/client/hooks/useDismiss";

// Recherche sur petit écran (< md) : la loupe ouvre le champ sous la barre ; les liens sont dans la barre d'onglets du bas.
export function NavbarMobileSearch({ search }: { search: ReactNode }) {
  const t = useTranslations("Navbar");
  const pathname = usePathname();
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  // Ouverte seulement sur la page où elle a été ouverte : un changement de page la ferme.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const close = useCallback(() => setOpenedOn(null), []);
  useDismiss(root, open, close);

  useEffect(() => {
    if (open) root.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
  }, [open]);

  return (
    <div ref={root} className="md:hidden">
      <button
        type="button"
        onClick={() => setOpenedOn(open ? null : pathname)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? t("closeSearch") : t("openSearch")}
        // Visite guidée sur téléphone : la recherche est derrière cette loupe.
        data-tour="nav-menu"
        className="flex size-10 items-center justify-center rounded-lg text-ink transition hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
      >
        <Icon name={open ? "close" : "search"} className="size-6" />
      </button>

      {open && (
        <div id={panelId} className="absolute inset-x-0 top-full border-b border-line bg-surface px-4 pt-3 pb-4 shadow-lg">
          {search}
        </div>
      )}
    </div>
  );
}
