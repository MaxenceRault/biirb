import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { ConfirmProvider } from "@/components/ui/ConfirmDialog";
import { ProductTourProvider } from "@/components/ProductTour";
import { getAnalyticsConfig, getSiteUrl } from "@/server/config";
import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import Script from "next/script";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { isLocale, LOCALES } from "@/lib/locales";
import "../globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");

  return {
    metadataBase: getSiteUrl(),
    title: { default: t("title"), template: `%s · ${t("title")}` },
    description: t("description"),
  };
}

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await rootLocale();
  if (!isLocale(locale)) notFound();
  const analytics = getAnalyticsConfig();

  return (
    <html
      lang={locale}
      className={`${inter.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-canvas font-sans text-body-md text-ink">
        {/* Fond de toutes les pages : courbes de niveau (le SVG sert de masque, la couleur vient du token ink).
            -z-10 : derrière le contenu ; masqué à l'impression (planning en PDF). */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 bg-ink/5 [mask-image:url(/topo.svg)] [mask-size:60rem] print:hidden"
        />
        <NextIntlClientProvider>
          {/* Fenêtre de confirmation commune (useConfirm), à la place de window.confirm. */}
          {/* Visite guidée (#91) : gardée d'une page à l'autre. */}
          <ConfirmProvider>
            <ProductTourProvider>{children}</ProductTourProvider>
          </ConfirmProvider>
        </NextIntlClientProvider>
        <ServiceWorkerRegister />
        {/* Sans query ni fragment : ils portent des recherches, l'UUID d'un voyage, le code d'invitation et celui du mot de passe oublié. */}
        {analytics && (
          <Script
            src="https://cloud.umami.is/script.js"
            data-website-id={analytics.websiteId}
            data-domains={analytics.domain ?? undefined}
            data-exclude-search="true"
            data-exclude-hash="true"
            data-do-not-track="true"
          />
        )}
      </body>
    </html>
  );
}
