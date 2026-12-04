import { inPageLocale } from "@/server/pageLocale";
import { getPathname, Link } from "@/i18n/navigation";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { StoryCard, StoryGrid } from "@/components/StoryCard";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { flagEmoji } from "@/lib/country";
import { LOCALES } from "@/lib/locales";
import { DESTINATION_MIN_STORIES, getDestination, type Destination } from "@/server/services/post.service";
import { destinationSlugSchema } from "@/schemas/post.schema";

type Params = PageProps<"/[locale]/destinations/[...slug]">["params"];

// /destinations/<pays> ou /destinations/<pays>/<lieu> (#97). Autre forme ou lieu inconnu → 404.
const loadDestination = cache(async (slug: string[]): Promise<Destination | null> => {
  const parsed = destinationSlugSchema.safeParse(slug);
  if (!parsed.success) return null;
  const [country, place = null] = parsed.data;
  return inPageLocale(() => getDestination(country, place));
});

function parentOf({ place }: Destination) {
  return [place.region, place.kind === "country" ? null : place.country].filter(Boolean).join(", ");
}

export async function generateMetadata({ params }: PageProps<"/[locale]/destinations/[...slug]">): Promise<Metadata> {
  const destination = await loadDestination((await params).slug);
  if (!destination) return {};

  const [t, locale] = [await getTranslations("Destination"), await getLocale()];
  const { place, posts, path } = destination;
  const title = t("metaTitle", { place: place.name });
  const description = t("metaDescription", { place: place.name, count: posts.length, parent: parentOf(destination) || "none" });
  const url = (target: string) => getPathname({ href: path, locale: target });
  return {
    title,
    description,
    alternates: {
      canonical: url(locale),
      languages: { ...Object.fromEntries(LOCALES.map((other) => [other, url(other)])), "x-default": url("fr") },
    },
    // Trop peu de récits : page maigre, gardée pour les visiteurs mais hors des moteurs de recherche.
    robots: posts.length < DESTINATION_MIN_STORIES ? { index: false, follow: true } : undefined,
    openGraph: { title, description, url: url(locale), images: posts[0] ? [{ url: posts[0].photo_url, alt: posts[0].photo_alt }] : undefined },
  };
}

export default function DestinationPage({ params }: PageProps<"/[locale]/destinations/[...slug]">) {
  return (
    <>
      <Navbar />
      <main className="w-full flex-1 pt-24 pb-20">
        <div className="mx-auto max-w-300 px-4 md:px-6">
          {/* Dépend de l'URL et des récits : rendu à la requête. */}
          <Suspense fallback={<DestinationSkeleton />}>
            <DestinationPosts params={params} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}

async function DestinationPosts({ params }: { params: Params }) {
  const destination = await loadDestination((await params).slug);
  if (!destination) notFound();

  const t = await getTranslations("Destination");
  const { place, posts } = destination;
  const parent = parentOf(destination);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <Link
          href="/explore"
          className="group flex w-fit items-center gap-1.5 font-display text-label-md text-ink-soft/70 transition hover:text-ink"
        >
          <Icon name="arrowBack" className="size-4 transition group-hover:-translate-x-0.5" />
          {t("back")}
        </Link>
        <h1 className="font-display text-headline-xl-mobile text-ink md:text-headline-xl">
          {t("title", { place: place.name })} <span aria-hidden="true">{flagEmoji(place.countryCode)}</span>
        </h1>
        <p className="flex flex-wrap items-center gap-2 text-body-md text-ink-soft">
          {parent && (
            <>
              <span className="flex items-center gap-1">
                <Icon name="pin" className="size-4" />
                {parent}
              </span>
              <span aria-hidden="true">•</span>
            </>
          )}
          <span>{t("count", { count: posts.length })}</span>
        </p>
        {posts.length > 0 && (
          <p className="max-w-180 text-body-md text-ink-soft">
            {t("metaDescription", { place: place.name, count: posts.length, parent: parent || "none" })}
          </p>
        )}
      </header>

      {posts.length === 0 ? (
        <Card className="px-6 py-12 text-center text-body-md text-ink-soft">{t("empty")}</Card>
      ) : (
        <StoryGrid>
          {posts.map((post) => (
            <li key={post.id}>
              <StoryCard story={post} />
            </li>
          ))}
        </StoryGrid>
      )}
    </div>
  );
}

function DestinationSkeleton() {
  return (
    <div aria-hidden="true" className="flex animate-pulse flex-col gap-8">
      <div className="h-12 w-80 max-w-full rounded-lg bg-surface-muted" />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="aspect-4/3" />
        ))}
      </div>
    </div>
  );
}
