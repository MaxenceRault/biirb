import { inPageLocale } from "@/server/pageLocale";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PostEditorForm } from "@/components/PostEditorForm";
import { Card } from "@/components/ui/Card";
import { listActiveArchetypes } from "@/server/services/archetype.service";
import { tripIdParamSchema } from "@/schemas/trip.schema";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("PostEditor");

  return { title: t("metaTitle") };
}

export default async function NewPostPage({ searchParams }: PageProps<"/[locale]/post/new">) {
  const t = await getTranslations("PostEditor");

  return (
    <>
      <Navbar />

      <main className="w-full flex-1 pt-24 pb-20">
        <div className="mx-auto max-w-225 px-4 md:px-6">
          <h1 className="sr-only">{t("heading")}</h1>
          {/* Types de récit lus en base : rendu à la requête. */}
          <Suspense fallback={<Card className="h-96 animate-pulse bg-surface-muted" />}>
            <Editor searchParams={searchParams} />
          </Suspense>
        </div>
      </main>

      <Footer />
    </>
  );
}

// ?trip=<uuid> (« Raconter mon voyage ») : identifiant vérifié ici, le voyage est lu par le navigateur avec son token.
async function Editor({ searchParams }: Pick<PageProps<"/[locale]/post/new">, "searchParams">) {
  await connection();
  const trip = tripIdParamSchema.safeParse((await searchParams).trip);
  return <PostEditorForm archetypes={await inPageLocale(listActiveArchetypes)} fromTrip={trip.success ? trip.data : null} />;
}
