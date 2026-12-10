import type { ReactNode } from "react";

// Texte, ou message avec un lien (t.rich).
export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;

  return (
    <p role="alert" className="text-body-md text-error">
      {children}
    </p>
  );
}
