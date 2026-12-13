import { inPageLocale } from "@/server/pageLocale";
import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { FeedFilterLink } from "@/components/FeedFilterLink";
import { FeedList } from "@/components/FeedList";
import { ForYouPosts } from "@/components/ForYouPosts";
import { HomeShortcuts } from "@/components/HomeShortcuts";
import { HomeArchetypeNav, PlannerInvite, TrendingDestinations } from "@/components/HomeSidebar";
import { BackToTop } from "@/components/BackToTop";
import { NewPostButton } from "@/components/NewPostButton";
import { Card } from "@/components/ui/Card";
import { filterChipClassName } from "@/components/ui/FilterChip";
import { DEFAULT_FEED_SORT, exploreHref, FEED_ANCHOR_ID, type Archetype, type FeedPage, type FeedSort } from "@/lib/posts";
import { listActiveArchetypes } from "@/server/services/archetype.service";
import { getFeedPage, getTrendingDestinations, searchPosts } from "@/server/services/post.service";
import { feedSortSchema, searchQuerySchema } from "@/schemas/post.schema";
import { FeedSortControl } from "@/components/FeedSortControl";

type SearchParams = PageProps<"/[locale]/explore">["searchParams"];

// Lus par le feed et par la colonne de gauche : une seule requête par affichage.
// Libellés dans la langue de la page (/en : label_en).
const getArchetypes = cache(() => inPageLocale(listActiveArchetypes));

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Home");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

// undefined = tous les types (« Tendances ») ; null = résultats de recherche, aucun type actif.
async function resolveArchetype(searchParams: SearchParams, archetypes: Archetype[]): Promise<string | null | undefined> {
  const params = await searchParams;
  if (searchQuerySchema.safeParse(params.q).success) return null;
  // Un ?archetype= inconnu ou désactivé retombe sur le feed complet.
  return archetypes.find(({ slug }) => slug === params.archetype)?.slug;
}

// Tri demandé (?sort=) ; inconnu : récents.
async function resolveSort(searchParams: SearchParams): Promise<FeedSort> {
  const parsed = feedSortSchema.safeParse((await searchParams).sort);
  return parsed.success ? parsed.data : DEFAULT_FEED_SORT;
}

// Explorer : tous les récits de la communauté (filtres, recherche ?q=, infinite scroll). L'accueil (/) présente Biirb.
export default function Explore({ searchParams }: PageProps<"/[locale]/explore">) {
  return (
    <>
      <Navbar />

      <main className="relative w-full flex-1 pt-24 pb-20">
        {/* Colonnes latérales sur grand écran : à droite dès lg, à gauche dès xl (types de récit + raccourcis). */}
        <div className="mx-auto max-w-190 px-4 md:px-6 lg:grid lg:max-w-300 lg:grid-cols-[minmax(0,1fr)_--spacing(72)] lg:items-start lg:gap-8 xl:grid-cols-[--spacing(52)_minmax(0,1fr)_--spacing(72)]">
          {/* Collante mais jamais plus haute que l'écran : la liste des types défile à l'intérieur. */}
          <aside className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] flex-col gap-3 overflow-y-auto overscroll-contain p-1 -m-1 xl:flex">
            <Suspense fallback={<SidebarSkeleton />}>
              <LeftSidebar searchParams={searchParams} />
            </Suspense>
            <HomeShortcuts />
          </aside>

          {/* scroll-mt : sous la barre de navigation fixe quand un filtre ramène au début du feed. */}
          <div id={FEED_ANCHOR_ID} className="min-w-0 scroll-mt-24">
            {/* Dépend de l'URL (?archetype=) : rendu à la requête. */}
            <Suspense fallback={<FeedSkeleton />}>
              <Feed searchParams={searchParams} />
            </Suspense>
          </div>

          <aside className="sticky top-24 hidden flex-col gap-4 lg:flex">
            <Suspense fallback={<SidebarSkeleton />}>
              <RightSidebar />
            </Suspense>
          </aside>
        </div>
      </main>

      {/* Boutons flottants empilés en bas à droite : jamais l'un sur l'autre. */}
      <div className="fixed right-4 above-tab-bar z-50 flex flex-col items-end gap-3 md:right-6 md:bottom-6">
        <BackToTop />
        <NewPostButton />
      </div>

      <Footer />
    </>
  );
}

async function LeftSidebar({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const archetypes = await getArchetypes().catch(() => []);
  return (
    <HomeArchetypeNav archetypes={archetypes} active={await resolveArchetype(searchParams, archetypes)} sort={await resolveSort(searchParams)} />
  );
}

// Section secondaire : une panne n'empêche pas l'accueil de s'afficher, la section est simplement omise.
async function RightSidebar() {
  await connection();
  const destinations = await inPageLocale(() => getTrendingDestinations()).catch(() => []);

  return (
    <>
      <TrendingDestinations destinations={destinations} />
      <PlannerInvite />
    </>
  );
}

function SidebarSkeleton() {
  return <div className="h-64 animate-pulse rounded-lg bg-surface-muted" />;
}

async function Feed({ searchParams }: Pick<PageProps<"/[locale]">, "searchParams">) {
  // Dates relatives : rendu à chaque requête.
  await connection();
  const params = await searchParams;
  const query = searchQuerySchema.safeParse(params.q);
  if (query.success) return <SearchResults query={query.data} />;

  const t = await getTranslations("Home");

  const sort = await resolveSort(searchParams);
  let archetypes: Archetype[] = [];
  let archetype: string | undefined;
  let page: FeedPage | null;
  try {
    // Server Component = couche controller : appel direct au service.
    archetypes = await getArchetypes();
    archetype = (await resolveArchetype(searchParams, archetypes)) ?? undefined;
    page = await inPageLocale(() => getFeedPage({ archetype, sort }));
  } catch {
    page = null;
  }
  const now = new Date();

  return (
    <>
      {/* Titre sur sa ligne, tri en dessous : côte à côte, la colonne du fil est trop étroite pour les deux. */}
      <div className="mb-4 flex flex-col gap-4 md:mb-6">
        <h1 className="font-display text-headline-md text-balance text-ink md:text-headline-lg">{t("title")}</h1>
        <FeedSortControl sort={sort} archetype={archetype} />
      </div>
      <ArchetypeTabs archetypes={archetypes} active={archetype} sort={sort} />

      {page === null && <p className="py-10 text-center text-body-md text-ink-soft">{t("error")}</p>}
      {page?.posts.length === 0 && <p className="py-10 text-center text-body-md text-ink-soft">{t("empty")}</p>}

      {/* Fil complet seulement (ni filtre, ni tri, ni recherche) : récits choisis d'après le profil de voyage (#91). */}
      {archetype === undefined && sort === DEFAULT_FEED_SORT && <ForYouPosts />}

      {/* key : un changement de filtre ou de tri repart d'une liste neuve. */}
      {page && page.posts.length > 0 && (
        <FeedList
          key={`${archetype ?? "all"}:${sort}`}
          initialPosts={page.posts}
          initialCursor={page.nextCursor}
          archetype={archetype}
          sort={sort}
          now={now}
        />
      )}
    </>
  );
}

async function SearchResults({ query }: { query: string }) {
  const t = await getTranslations("Home");

  let posts: FeedPage["posts"] | null;
  try {
    posts = await inPageLocale(() => searchPosts(query));
  } catch {
    posts = null;
  }

  return (
    <>
      <header className="mb-8 flex flex-col gap-2 border-b border-line pb-4">
        <h1 className="font-display text-headline-md text-ink">{t("searchTitle", { query })}</h1>
        <p className="flex flex-wrap items-center gap-3 text-body-md text-ink-soft">
          {posts && <span>{t("searchCount", { count: posts.length })}</span>}
          <Link href="/explore" className="font-display text-label-md text-ink-soft underline transition hover:text-ink">
            {t("searchClear")}
          </Link>
        </p>
      </header>

      {posts === null && <p className="py-10 text-center text-body-md text-ink-soft">{t("error")}</p>}
      {posts?.length === 0 && <p className="py-10 text-center text-body-md text-ink-soft">{t("searchEmpty")}</p>}
      {posts && posts.length > 0 && (
        <FeedList key={`search:${query}`} initialPosts={posts} initialCursor={null} now={new Date()} />
      )}
    </>
  );
}

// Types de récit sous le titre (sans la colonne de gauche) : une rangée qui défile au doigt, bord droit estompé pour
// montrer qu'il y en a d'autres ; elle déborde jusqu'aux bords de l'écran sur téléphone.
async function ArchetypeTabs({ archetypes, active, sort }: { archetypes: Archetype[]; active: string | undefined; sort: FeedSort }) {
  const t = await getTranslations("Home");
  const tabs = [
    { key: "all", label: t("allArchetypes"), href: exploreHref({ sort }), isActive: active === undefined },
    ...archetypes.map(({ slug, label }) => ({
      key: slug,
      label,
      href: exploreHref({ archetype: slug, sort }),
      isActive: active === slug,
    })),
  ];

  return (
    <nav aria-label={t("archetypesLabel")} className="-mx-4 mb-6 border-b border-line pb-3 md:mx-0 md:mb-8 xl:hidden">
      <ul className="flex snap-x items-center gap-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none] md:px-0">
        {tabs.map((tab) => (
          <li key={tab.key} className="snap-start">
            <FeedFilterLink
              href={tab.href}
              aria-current={tab.isActive ? "page" : undefined}
              className={filterChipClassName(tab.isActive)}
            >
              {tab.label}
            </FeedFilterLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function FeedSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-12 pt-14">
      {[0, 1].map((i) => (
        <Card key={i} className="h-150 animate-pulse p-6">
          <div className="mb-4 flex items-center gap-3">
            <div className="size-10 rounded-lg bg-surface-muted" />
            <div className="h-4 w-40 rounded-lg bg-surface-muted" />
          </div>
          <div className="h-105 rounded-lg bg-surface-muted" />
        </Card>
      ))}
    </div>
  );
}
