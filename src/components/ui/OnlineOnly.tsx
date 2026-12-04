"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useOnline } from "@/client/hooks/useOnline";

// Actions qui ont besoin du serveur : hors ligne, tous les boutons et champs du groupe sont désactivés (fieldset natif),
// le contenu reste lisible et l'infobulle dit pourquoi. Sans effet sur la mise en page (display: contents).
export function OnlineOnly({ children }: { children: ReactNode }) {
  const t = useTranslations("Planner");
  const online = useOnline();
  return (
    <fieldset disabled={!online} title={online ? undefined : t("offlineAction")} className="contents">
      {children}
    </fieldset>
  );
}
