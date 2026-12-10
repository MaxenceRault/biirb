// Sans "use client" : aussi utilisé par des composants serveur (onglets d'un profil public).
import type { KeyboardEvent } from "react";

// Piste et segments d'un commutateur (vues du planning, onglets du profil, tri d'Explorer…) : un seul style partout.
// sm : compact, en ligne ; md : barre principale ; fluid : serré sur téléphone, md à partir de sm.
const SIZES = {
  sm: "px-3 py-1.5 text-label-md",
  md: "px-4 py-2 text-label-lg",
  fluid: "px-1.5 py-2 text-label-md sm:px-4 sm:text-label-lg",
} as const;
export type SegmentSize = keyof typeof SIZES;

export const SEGMENTED_TRACK_CLASS_NAME = "gap-1 rounded-lg bg-surface-muted p-1";

// Segment seul : pour un lien (onglets d'un profil public, tri d'Explorer), avec aria-current côté appelant.
export function segmentClassName(active: boolean, size: SegmentSize = "md") {
  return `flex items-center justify-center gap-1.5 rounded-lg font-display whitespace-nowrap transition focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none ${SIZES[size]} ${
    active ? "bg-surface text-ink shadow-sm" : "text-ink-soft hover:text-ink"
  }`;
}

// Onglets (role="tab") : flèches gauche / droite (ou haut / bas), Début et Fin passent à l'onglet voisin et l'ouvrent
// (activation automatique) ; seul l'onglet ouvert est atteint par Tab (tabIndex). À poser sur le conteneur role="tablist".
export function handleTabListKeys(event: KeyboardEvent<HTMLElement>) {
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled])')];
  const index = tabs.indexOf(document.activeElement as HTMLElement);
  if (index === -1) return;
  const last = tabs.length - 1;
  const next =
    event.key === "ArrowRight" || event.key === "ArrowDown"
      ? (index + 1) % tabs.length
      : event.key === "ArrowLeft" || event.key === "ArrowUp"
        ? (index - 1 + tabs.length) % tabs.length
        : event.key === "Home"
          ? 0
          : event.key === "End"
            ? last
            : null;
  if (next === null) return;
  event.preventDefault();
  tabs[next].focus();
  tabs[next].click();
}
