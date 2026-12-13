"use client";

import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { CreateTripLink } from "@/components/CreateTripLink";
import { LoginLink } from "@/components/LoginLink";
import { MENU_ITEM_CLASS_NAME, POPOVER_CLASS_NAME } from "@/components/ui/Popover";
import { buttonClassName } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useDismiss } from "@/client/hooks/useDismiss";
import { getSessionSnapshot, parseSessionUser, subscribeSession } from "@/client/session";

type Tab = { href: string; label: "tabHome" | "explore" | "tabTrips" | "profile"; icon: IconName; active: (path: string) => boolean };

const COMMON: Tab[] = [
  { href: "/", label: "tabHome", icon: "home", active: (path) => path === "/" },
  { href: "/explore", label: "explore", icon: "explore", active: (path) => ["/explore", "/tags", "/destinations"].some((p) => path.startsWith(p)) },
];
const SIGNED_IN: Tab[] = [
  { href: "/planner", label: "tabTrips", icon: "calendar", active: (path) => path.startsWith("/planner") },
  { href: "/profile", label: "profile", icon: "person", active: (path) => path === "/profile" },
];

// Onglet actif : icône corail et libellé encre (le corail en petit texte manquerait de contraste sur le verre).
function tabClassName(active: boolean) {
  return `flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg font-display text-label-sm transition focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none ${
    active ? "text-ink" : "text-ink-soft hover:text-ink"
  }`;
}

function TabContent({ icon, active, children }: { icon: IconName; active: boolean; children: ReactNode }) {
  return (
    <>
      <Icon name={icon} className={`size-6 ${active ? "text-accent" : ""}`} />
      <span className="max-w-full truncate">{children}</span>
    </>
  );
}

const CREATE_ITEM_CLASS_NAME = `${MENU_ITEM_CLASS_NAME} items-center gap-2.5 px-3 py-2.5 font-display text-label-lg text-ink`;

// Bouton corail détaché de la barre : les deux façons de créer (voyage, récit), à un geste de chaque page.
function CreateMenu({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations("Navbar");
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  // Ouvert seulement sur la page où il a été ouvert : un changement de page le ferme.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const close = useCallback(() => setOpenedOn(null), []);
  useDismiss(root, open, close);

  return (
    <div ref={root} className="relative h-full">
      <button
        type="button"
        onClick={() => setOpenedOn(open ? null : pathname)}
        aria-expanded={open}
        aria-label={open ? t("createClose") : t("createOpen")}
        className={buttonClassName("md", "aspect-square h-full rounded-xl px-0 shadow-lg md:h-full")}
      >
        <Icon name={open ? "close" : "add"} className="size-7" />
      </button>
      {open && (
        <div className={`absolute right-0 bottom-full mb-2 flex w-56 flex-col py-1.5 ${POPOVER_CLASS_NAME}`}>
          <CreateTripLink placement="tab_bar" className={CREATE_ITEM_CLASS_NAME}>
            <Icon name="sparkles" className="size-5 text-accent" />
            {t("newTrip")}
          </CreateTripLink>
          <Link href={signedIn ? "/post/new" : { pathname: "/login", query: { next: "/post/new" } }} className={CREATE_ITEM_CLASS_NAME}>
            <Icon name="edit" className="size-5 text-accent" />
            {t("newStory")}
          </Link>
        </div>
      )}
    </div>
  );
}

// Barre d'onglets flottante en verre dépoli (la page reste visible, floutée, derrière) en bas de l'écran sur téléphone
// (et dans l'app installée), avec à sa droite le bouton « Créer » ; la page garde sa place (globals.css).
export function MobileTabBar() {
  const t = useTranslations("Navbar");
  const pathname = usePathname();
  // Session inconnue côté serveur : les onglets du compte arrivent au chargement.
  const snapshot = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => undefined);
  const user = snapshot === undefined ? undefined : parseSessionUser(snapshot);

  return (
    <div data-tab-bar className="fixed inset-x-3 tab-bar-offset z-40 mx-auto flex h-tab-bar max-w-md gap-2 md:hidden print:hidden">
      <nav
        aria-label={t("tabBar")}
        className="min-w-0 flex-1 rounded-xl border border-line bg-surface/55 p-1 shadow-lg inset-shadow-[0_1px_0_0] inset-shadow-surface/80 backdrop-blur-xl backdrop-saturate-150"
      >
        <div className="flex h-full items-stretch gap-1">
          {[...COMMON, ...(user ? SIGNED_IN : [])].map((tab) => {
            const current = tab.active(pathname);
            return (
              <Link key={tab.href} href={tab.href} aria-current={current ? "page" : undefined} className={tabClassName(current)}>
                <TabContent icon={tab.icon} active={current}>{t(tab.label)}</TabContent>
              </Link>
            );
          })}
          {user === null && (
            <LoginLink className={tabClassName(false)}>
              <TabContent icon="person" active={false}>{t("tabLogin")}</TabContent>
            </LoginLink>
          )}
        </div>
      </nav>
      <CreateMenu signedIn={Boolean(user)} />
    </div>
  );
}
