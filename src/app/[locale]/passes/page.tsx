import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { TripPassWallet } from "@/components/TripPassWallet";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("TripPassWallet");
  return { title: t("metaTitle"), robots: { index: false } };
}

// Mes pass voyage : pass à activer, achat d'un pass ou d'un lot. ?trip=<uuid> : voyage d'où vient l'acheteur.
export default async function PassesPage() {
  const t = await getTranslations("TripPassWallet");

  return (
    <>
      <Navbar />
      <main className="w-full flex-1 pt-24 pb-20">
        <div className="mx-auto flex max-w-180 flex-col gap-6 px-4 md:px-6">
          <header className="flex flex-col gap-1">
            <h1 className="font-display text-display-lg-mobile text-ink md:text-headline-xl">{t("pageTitle")}</h1>
            <p className="text-body-md text-ink-soft">{t("subtitle")}</p>
          </header>
          <TripPassWallet />
        </div>
      </main>
      <Footer />
    </>
  );
}
