"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { FeedFilterLink } from "@/components/FeedFilterLink";
import { Icon } from "@/components/ui/Icon";
import { exploreHref, FEED_SORTS, type FeedSort } from "@/lib/posts";

// Tri du fil d'Explorer : onglets sur tablette et ordinateur, liste native sur téléphone (compacte, au pouce). Le type de
// récit choisi est gardé.
export function FeedSortControl({ sort, archetype }: { sort: FeedSort; archetype?: string }) {
  const t = useTranslations("Home.sort");
  const router = useRouter();

  return (
    <div className="flex items-center gap-2">
      <label htmlFor="feed-sort" className="font-display text-label-md text-ink-soft sm:sr-only">
        {t("label")}
      </label>
      <span className="relative flex-1 sm:hidden">
        <select
          id="feed-sort"
          value={sort}
          onChange={(event) => router.push(exploreHref({ archetype, sort: event.target.value as FeedSort }), { scroll: false })}
          className="h-10 w-full appearance-none rounded-lg border border-line bg-surface pr-9 pl-3 font-display text-label-lg text-ink focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
        >
          {FEED_SORTS.map((value) => (
            <option key={value} value={value}>
              {t(value)}
            </option>
          ))}
        </select>
        <Icon name="chevronDown" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-soft" />
      </span>
      <nav aria-label={t("label")} className="hidden w-fit max-w-full overflow-x-auto rounded-lg bg-surface-muted p-1 [scrollbar-width:none] sm:flex">
        {FEED_SORTS.map((value) => (
          <FeedFilterLink
            key={value}
            href={exploreHref({ archetype, sort: value })}
            aria-current={value === sort ? "page" : undefined}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-display text-label-md whitespace-nowrap transition focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none ${
              value === sort ? "bg-surface text-ink shadow-xs" : "text-ink-soft hover:text-ink"
            }`}
          >
            <Icon name={SORT_ICONS[value]} className="size-4" />
            {t(value)}
          </FeedFilterLink>
        ))}
      </nav>
    </div>
  );
}

const SORT_ICONS = { recent: "clock", trending: "sparkles", likes: "heart", oldest: "calendar" } as const;
