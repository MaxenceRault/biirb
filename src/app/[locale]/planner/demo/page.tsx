import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { TripDemo } from "@/components/TripDemo";
import { Card } from "@/components/ui/Card";
import { demoDates } from "@/lib/demoTrip";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("TripDemo");
  return { title: t("metaTitle"), description: t("banner.text") };
}

// Voyage de démonstration (#92) : ouvert à tous, visiteurs compris, sans compte ni appel à l'API.
export default function TripDemoPage() {
  return (
    <>
      <Navbar />
      <main className="w-full flex-1 pt-24 pb-20">
        <div className="mx-auto max-w-300 px-4 md:px-6">
          <Suspense fallback={<Card className="h-96 animate-pulse bg-surface-muted" />}>
            <Demo />
          </Suspense>
        </div>
      </main>
      <Footer />
    </>
  );
}

// Dates recalculées à chaque visite (départ dans un mois) : jamais figées au build.
async function Demo() {
  await connection();
  return <TripDemo {...demoDates(new Date())} />;
}
