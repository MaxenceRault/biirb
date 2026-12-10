import { Link } from "@/i18n/navigation";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CreateTripLink } from "@/components/CreateTripLink";
import { FeedFilterLink } from "@/components/FeedFilterLink";
import { buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { countryName, flagEmoji, placeHref } from "@/lib/country";
import { exploreHref, type Archetype, type FeedSort, type TrendingDestination } from "@/lib/posts";

// Lien d'une colonne latérale de l'accueil (types de récit, raccourcis).
export function sidebarLinkClassName(isActive = false) {
  return `flex items-center gap-2.5 rounded-lg px-3 py-2 font-display text-label-lg transition ${
    isActive ? "bg-ink text-surface" : "text-ink-soft hover:bg-surface-muted hover:text-ink"
  }`;
}

function SidebarSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col gap-3 p-4 shadow-xs">
      <h2 className="px-1 font-display text-label-lg text-ink">{title}</h2>
      {children}
    </Card>
  );
}

// Colonne de gauche (grand écran) : tous les types de récit d'un coup, en liste compacte, sans rien à déplier ; le tri choisi
// est gardé. active : undefined = tous les récits ; null = aucun (résultats de recherche).
export function HomeArchetypeNav({ archetypes, active, sort }: { archetypes: Archetype[]; active: string | null | undefined; sort: FeedSort }) {
  const t = useTranslations("Home");
  const links = [
    { key: "all", label: t("allArchetypes"), href: exploreHref({ sort }), isActive: active === undefined },
    ...archetypes.map(({ slug, label }) => ({ key: slug, label, href: exploreHref({ archetype: slug, sort }), isActive: active === slug })),
  ];

  return (
    <SidebarSection title={t("archetypesTitle")}>
      <nav aria-label={t("archetypesLabel")}>
        <ul className="-mx-1 flex flex-col gap-0.5">
          {links.map((link) => (
            <li key={link.key}>
              <FeedFilterLink
                href={link.href}
                aria-current={link.isActive ? "page" : undefined}
                className={`block rounded-lg px-3 py-1.5 font-display text-label-md transition focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none ${
                  link.isActive ? "bg-ink text-surface" : "text-ink-soft hover:bg-surface-muted hover:text-ink"
                }`}
              >
                {link.label}
              </FeedFilterLink>
            </li>
          ))}
        </ul>
      </nav>
    </SidebarSection>
  );
}

export function TrendingDestinations({ destinations }: { destinations: TrendingDestination[] }) {
  const t = useTranslations("HomeSidebar");
  const locale = useLocale();
  if (destinations.length === 0) return null;

  return (
    <SidebarSection title={t("trendingTitle")}>
      <ol className="flex flex-col">
        {destinations.map(({ countryCode, postCount }) => (
          <li key={countryCode}>
            <Link
              href={placeHref({ country: countryCode })}
              className="flex items-center gap-3 rounded-lg px-1 py-2 transition hover:bg-surface-muted"
            >
              <span aria-hidden="true" className="text-headline-sm">
                {flagEmoji(countryCode)}
              </span>
              <span className="min-w-0 flex-1 truncate font-display text-label-lg text-ink">{countryName(countryCode, locale)}</span>
              <span className="text-label-sm text-ink-soft">{t("postCount", { count: postCount })}</span>
            </Link>
          </li>
        ))}
      </ol>
    </SidebarSection>
  );
}

export function PlannerInvite() {
  const t = useTranslations("HomeSidebar");

  return (
    <Card className="flex flex-col gap-3 p-4 shadow-xs">
      <Icon name="sparkles" className="size-6 text-accent" />
      <h2 className="font-display text-headline-sm text-ink">{t("plannerTitle")}</h2>
      <p className="text-body-md text-ink-soft">{t("plannerText")}</p>
      <CreateTripLink placement="sidebar" className={buttonClassName("sm", "w-full")}>
        {t("plannerCta")}
      </CreateTripLink>
    </Card>
  );
}
