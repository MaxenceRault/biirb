import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { WelcomeOnboarding } from "@/components/WelcomeOnboarding";
import { Card } from "@/components/ui/Card";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Welcome");
  return { title: t("metaTitle"), robots: { index: false } };
}

// Parcours d'accueil (#91), après l'inscription ou relancé depuis la Navbar. ?next= : page où revenir (chemin du site uniquement).
export default function WelcomePage({ searchParams }: PageProps<"/[locale]/welcome">) {
  return (
    <>
      <Navbar />
      <main className="w-full flex-1 pt-24 pb-20">
        <div className="mx-auto max-w-180 px-4 md:px-6">
          <Suspense fallback={<Card className="h-96 animate-pulse bg-surface-muted" />}>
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
  return <WelcomeOnboarding nextPath={safeNextPath(next)} />;
}

// Même règle que nextPathAfterLogin (client/session.ts) : un chemin du site, jamais une autre origine.
function safeNextPath(next: string | string[] | undefined) {
  return typeof next === "string" && next.length <= 300 && /^\/(?![/\\])/.test(next) && !/[\p{Cc}\s]/u.test(next) ? next : "/explore";
}
