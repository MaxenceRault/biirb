import type { ReactNode } from "react";
import { Label } from "@/components/ui/Label";
import { InfoTip } from "@/components/ui/Tooltip";

type FieldProps = {
  id: string;
  label: string;
  aside?: ReactNode;
  // Aide du champ : infobulle à côté du libellé ; texte gardé pour le lecteur d'écran (le champ le cite par
  // aria-describedby="<id>-hint").
  hint?: { label: string; text: string };
  children: ReactNode;
};

export function Field({ id, label, aside, hint, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1">
          <Label htmlFor={id}>{label}</Label>
          {hint && (
            <InfoTip label={hint.label} align="start">
              {hint.text}
            </InfoTip>
          )}
        </span>
        {aside}
      </div>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="sr-only">
          {hint.text}
        </p>
      )}
    </div>
  );
}
