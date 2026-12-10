import type { ComponentProps } from "react";

// Panneau flottant (menu, infobulle riche, choix rapide) : un seul fond, bord et ombre. La position (absolute, fixed,
// top-full…), la largeur et le z-index restent à l'appelant.
export const POPOVER_CLASS_NAME = "rounded-lg border border-line bg-surface shadow-lg";

// Entrée d'un menu : survol et focus clavier identiques partout. Alignement, espacement et texte : à l'appelant.
export const MENU_ITEM_CLASS_NAME =
  "flex w-full text-left transition hover:bg-surface-muted focus-visible:bg-surface-muted focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

export function Popover({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`${POPOVER_CLASS_NAME} ${className}`} {...props} />;
}
