"use client";

import { Link } from "@/i18n/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { analyticsAttributes } from "@/lib/analytics";
import { getSessionSnapshot, subscribeSession } from "@/client/session";

// Visiteur : inscription, puis retour direct au formulaire de création ; connecté : le formulaire, ouvert en haut du planificateur.
// placement : où se trouve le bouton (mesure d'audience, aucune donnée personnelle).
export function CreateTripLink({ placement, className, ariaLabel, children }: { placement: string; className: string; ariaLabel?: string; children: ReactNode }) {
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => null);
  const href = session ? "/planner?new=1" : `/login?${new URLSearchParams({ view: "register", next: "/planner?new=1" })}`;

  return (
    <Link href={href} aria-label={ariaLabel} className={className} {...analyticsAttributes("create_trip_clicked", { placement })}>
      {children}
    </Link>
  );
}

