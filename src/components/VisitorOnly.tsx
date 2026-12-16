"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { getSessionSnapshot, subscribeSession } from "@/client/session";

// Contenu pour visiteurs seulement (présentation de l'accueil) : retiré dès que la session du navigateur est connue.
// Rendu par le serveur pour tous (la session n'existe que dans le navigateur) : à réserver à ce dont la disparition
// ne déplace pas le haut de l'écran (blocs sous le bandeau, ligne courte à côté d'un autre élément).
export function VisitorOnly({ children }: { children: ReactNode }) {
  const signedIn = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => null) !== null;
  return signedIn ? null : children;
}
