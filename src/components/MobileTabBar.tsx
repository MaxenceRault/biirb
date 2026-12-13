"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { CreateTripLink } from "@/components/CreateTripLink";
import { LoginLink } from "@/components/LoginLink";
import { Avatar } from "@/components/ui/Avatar";
import { Icon, type IconName } from "@/components/ui/Icon";
import { getSessionSnapshot, parseSessionUser, subscribeSession, type SessionUser } from "@/client/session";

type Tab = { href: string; label: "tabHome" | "explore" | "tabTrips"; icon: IconName; active: (path: string) => boolean };

const BEFORE_CTA: Tab[] = [
  { href: "/", label: "tabHome", icon: "home", active: (path) => path === "/" },
  { href: "/explore", label: "explore", icon: "explore", active: (path) => ["/explore", "/tags", "/destinations"].some((p) => path.startsWith(p)) },
];
const TRIPS_TAB: Tab = { href: "/planner", label: "tabTrips", icon: "calendar", active: (path) => path.startsWith("/planner") };

// Onglet actif : icône corail et libellé encre (le corail en petit texte manquerait de contraste sur le verre).
// Largeur selon le libellé (« Mes voyages » plus long que « Profil »), lettres non espacées : tout tient dès 360 px.
function tabClassName(active: boolean) {
  return `flex min-w-0 flex-auto flex-col items-center justify-center gap-0.5 rounded-lg font-display text-label-sm tracking-normal transition focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none ${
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

function TabLink({ tab, pathname }: { tab: Tab; pathname: string }) {
  const t = useTranslations("Navbar");
  const current = tab.active(pathname);
  return (
    <Link href={tab.href} aria-current={current ? "page" : undefined} className={tabClassName(current)}>
      <TabContent icon={tab.icon} active={current}>{t(tab.label)}</TabContent>
    </Link>
  );
}

// Onglet du compte : la photo de profil à la place d'une icône (sur téléphone, plus d'avatar dans la barre du haut).
function ProfileTab({ user, current }: { user: SessionUser; current: boolean }) {
  const t = useTranslations("Navbar");
  return (
    <Link href="/profile" aria-current={current ? "page" : undefined} className={tabClassName(current)}>
      {/* Actif : photo en pleine couleur ; sinon atténuée (pas de cadre corail : le corail reste aux actions). */}
      <span className={`transition-opacity ${current ? "opacity-100" : "opacity-60"}`}>
        <Avatar src={user.avatar_url} name={user.avatar_seed ?? user.id} backgroundColor={user.avatar_background_color} alt="" size={24} />
      </span>
      <span className="max-w-full truncate">{t("profile")}</span>
    </Link>
  );
}

// Barre d'onglets flottante en verre dépoli (la page reste visible, floutée, derrière) en bas de l'écran sur téléphone (et dans l'app installée) ; la page garde sa place (globals.css).
// Au centre, l'action principale de Biirb : « + Planifier » un voyage (carte « Nouveau voyage » ouverte, inscription d'abord pour un visiteur).
export function MobileTabBar() {
  const t = useTranslations("Navbar");
  const pathname = usePathname();
  // Session inconnue côté serveur : les onglets du compte arrivent au chargement.
  const snapshot = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => undefined);
  const user = snapshot === undefined ? undefined : parseSessionUser(snapshot);

  return (
    <nav
      aria-label={t("tabBar")}
      data-tab-bar
      className="fixed inset-x-3 tab-bar-offset z-40 mx-auto h-tab-bar max-w-md rounded-xl border border-line bg-surface/55 p-1 shadow-lg inset-shadow-[0_1px_0_0] inset-shadow-surface/80 backdrop-blur-xl backdrop-saturate-150 md:hidden print:hidden"
    >
      <div className="flex h-full items-stretch gap-1">
        {BEFORE_CTA.map((tab) => <TabLink key={tab.href} tab={tab} pathname={pathname} />)}
        <CreateTripLink placement="tab_bar" ariaLabel={t("tabNewTripLabel")} className={tabClassName(false)}>
          <span className="flex h-6 w-12 items-center justify-center rounded-lg bg-accent text-on-accent shadow-sm">
            <Icon name="add" className="size-4.5" />
          </span>
          <span className="max-w-full truncate text-ink">{t("tabNewTrip")}</span>
        </CreateTripLink>
        {user && (
          <>
            <TabLink tab={TRIPS_TAB} pathname={pathname} />
            <ProfileTab user={user} current={pathname === "/profile"} />
          </>
        )}
        {user === null && (
          <LoginLink className={tabClassName(false)}>
            <TabContent icon="person" active={false}>{t("tabLogin")}</TabContent>
          </LoginLink>
        )}
      </div>
    </nav>
  );
}
