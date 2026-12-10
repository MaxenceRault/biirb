import type { ComponentProps } from "react";
import { FIELD_CLASS_NAME } from "@/components/ui/Input";

const HEIGHTS = { sm: "h-9", md: "h-10", lg: "h-11" } as const;

// Liste déroulante native, même champ que Input (lg : même hauteur, dans un formulaire) ; sm / md : en ligne ou compacte.
export function Select({ size = "lg", className = "", ...props }: Omit<ComponentProps<"select">, "size"> & { size?: keyof typeof HEIGHTS }) {
  return <select className={`${HEIGHTS[size]} ${FIELD_CLASS_NAME} ${className}`} {...props} />;
}
