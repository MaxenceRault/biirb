import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { TravelProfileForm } from "@/components/TravelProfileForm";
import { Card } from "@/components/ui/Card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("TravelProfile");
  return { title: t("metaTitle"), robots: { index: false } };
}

// Parcours d'accueil (#91), juste après l'inscription. ?next= : page où l'inscription menait (chemin du site uniquement).
export default async function WelcomePage({ searchParams }: PageProps<"/[locale]/welcome">) {
  const t = await getTranslations("TravelProfile");

  return (
    <>
      <Navbar />
      <main className="w-full flex-1 pt-24 pb-20">
        <div className="mx-auto flex max-w-180 flex-col gap-6 px-4 md:px-6">
          <header className="flex flex-col gap-1">
            <h1 className="font-display text-display-lg-mobile text-ink md:text-headline-xl">{t("welcomeTitle")}</h1>
            <p className="text-body-md text-ink-soft">{t("welcomeIntro")}</p>
          </header>
          <Suspense fallback={<Card className="h-64 animate-pulse bg-surface-muted" />}>
            <Welcome searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}

async function Welcome({ searchParams }: Pick<PageProps<"/[locale]/welcome">, "searchParams">) {
  const { next } = await searchParams;
  return <TravelProfileForm mode="welcome" nextPath={safeNextPath(next)} />;
}

// Même règle que nextPathAfterLogin (client/session.ts) : un chemin du site, jamais une autre origine.
function safeNextPath(next: string | string[] | undefined) {
  return typeof next === "string" && next.length <= 300 && /^\/(?![/\\])/.test(next) && !/[\p{Cc}\s]/u.test(next) ? next : "/explore";
}
