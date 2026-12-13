"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { LoginLink } from "@/components/LoginLink";
import { Icon, type IconName } from "@/components/ui/Icon";
import { getSessionSnapshot, parseSessionUser, subscribeSession } from "@/client/session";

type Tab = { href: string; label: "tabHome" | "explore" | "plan" | "tabWrite" | "profile"; icon: IconName; active: (path: string) => boolean };

const COMMON: Tab[] = [
  { href: "/", label: "tabHome", icon: "home", active: (path) => path === "/" },
  { href: "/explore", label: "explore", icon: "explore", active: (path) => ["/explore", "/tags", "/destinations"].some((p) => path.startsWith(p)) },
  { href: "/planner", label: "plan", icon: "calendar", active: (path) => path.startsWith("/planner") },
];
const SIGNED_IN: Tab[] = [
  { href: "/post/new", label: "tabWrite", icon: "add", active: (path) => path === "/post/new" },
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

// Barre d'onglets flottante en verre dépoli (la page reste visible, floutée, derrière) en bas de l'écran sur téléphone (et dans l'app installée) ; la page garde sa place (globals.css).
export function MobileTabBar() {
  const t = useTranslations("Navbar");
  const pathname = usePathname();
  // Session inconnue côté serveur : seuls les onglets communs, le dernier arrive au chargement.
  const snapshot = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => undefined);
  const user = snapshot === undefined ? undefined : parseSessionUser(snapshot);

  return (
    <nav
      aria-label={t("tabBar")}
      data-tab-bar
      className="fixed inset-x-3 tab-bar-offset z-40 mx-auto h-tab-bar max-w-md rounded-xl border border-line bg-surface/55 p-1 shadow-lg inset-shadow-[0_1px_0_0] inset-shadow-surface/80 backdrop-blur-xl backdrop-saturate-150 md:hidden print:hidden"
    >
      <div className="flex h-full items-stretch gap-1">
        {[...COMMON, ...(user ? SIGNED_IN : [])].map(({ href, label, icon, active }) => {
          const current = active(pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-current={current ? "page" : undefined}
              className={tabClassName(current)}
            >
              <TabContent icon={icon} active={current}>{t(label)}</TabContent>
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
  );
}
