import type { ComponentProps } from "react";

// iOS zoome sur un champ ciblé dont le texte fait moins de 16 px : 16 px sur écran tactile, sans bloquer le zoom (accessibilité).
export const FIELD_TOUCH_TEXT_CLASS_NAME = "pointer-coarse:text-base";

export const FIELD_CLASS_NAME =
  `w-full rounded-lg border border-transparent bg-surface-muted px-4 text-body-md ${FIELD_TOUCH_TEXT_CLASS_NAME} text-ink transition placeholder:text-ink-soft/50 focus:border-ink focus:bg-surface focus:ring-2 focus:ring-accent/25 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60`;

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={`h-11 ${FIELD_CLASS_NAME} ${className}`} {...props} />;
}
