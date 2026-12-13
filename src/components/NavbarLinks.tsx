"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

const LINKS: { href: string; label: "explore" | "myTrips" }[] = [
  { href: "/explore", label: "explore" },
  { href: "/planner", label: "myTrips" },
];

// Liens principaux de la Navbar sur grand écran (sur téléphone : barre d'onglets du bas).
export function NavbarLinks() {
  const t = useTranslations("Navbar");
  const pathname = usePathname();

  return LINKS.map(({ href, label }) => {
    const active = pathname.startsWith(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        // Page active : texte foncé + trait corail sous le lien.
        className={`relative font-display text-label-lg transition after:absolute after:inset-x-0 after:-bottom-1.5 after:h-0.5 after:rounded-full after:transition ${
          active ? "text-ink after:bg-accent" : "text-ink-soft after:bg-transparent hover:text-ink hover:after:bg-line"
        }`}
      >
        {t(label)}
      </Link>
    );
  });
}
