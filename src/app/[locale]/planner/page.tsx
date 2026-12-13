import { inPageLocale } from "@/server/pageLocale";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PlannerHome } from "@/components/PlannerHome";
import { Card } from "@/components/ui/Card";
import { listActiveArchetypes } from "@/server/services/archetype.service";
import { postIdSchema } from "@/schemas/post.schema";
import { getPlace } from "@/server/services/location.service";
import { DEMO_TRIP, demoDates } from "@/lib/demoTrip";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Planner");

  return { title: t("metaTitle") };
}

// Token dans le navigateur (pas de cookie) : les voyages sont chargés côté client.
// ?from=<id du récit> : « Reprendre ce voyage » (#85) ; ?demo=1 : « Créer le mien » depuis le voyage de démonstration (#92) ;
// ?new=1 : « + Voyage » et « Créer mon voyage », formulaire ouvert d'office.
export default function PlannerPage({ searchParams }: PageProps<"/[locale]/planner">) {
  return (
    <>
      <Navbar />
      <main className="w-full flex-1 pt-24 pb-20">
        <div className="mx-auto max-w-300 px-4 md:px-6">
          {/* Types de récit lus en base : rendu à la requête. */}
          <Suspense fallback={<Card className="h-96 animate-pulse bg-surface-muted" />}>
            <Planner searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}

async function Planner({ searchParams }: Pick<PageProps<"/[locale]/planner">, "searchParams">) {
  await connection();
  const params = await searchParams;
  const from = postIdSchema.safeParse(params.from);
  const archetypes = await inPageLocale(listActiveArchetypes);
  const place = params.demo === "1" ? await inPageLocale(async () => getPlace(DEMO_TRIP.placeId)) : null;
  // Même voyage que la démo (destination, dates, voyageurs, type, envies), à générer sur son propre quota.
  const demo = place && {
    destination: place,
    ...demoDates(new Date()),
    travelers: DEMO_TRIP.travelers,
    archetype: archetypes.some(({ slug }) => slug === DEMO_TRIP.archetype) ? DEMO_TRIP.archetype : null,
    preferences: DEMO_TRIP.preferences,
  };
  return <PlannerHome archetypes={archetypes} fromPostId={from.success ? from.data : null} demo={demo} openCreate={params.new === "1"} />;
}
