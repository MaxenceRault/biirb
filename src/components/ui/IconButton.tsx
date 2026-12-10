import { useId } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";

// Bouton carré avec seulement une icône : le libellé sert au lecteur d'écran et à l'infobulle.
// pressed : bouton à bascule (aria-pressed), en accent quand il est enfoncé.
// hint : infobulle courte (survol et clavier) qui remplace le libellé à l'écran ; le libellé reste lu par le lecteur d'écran.
// iconClassName : animation de l'icône après une action (ex. cadenas qui se referme).
// menu : bouton qui ouvre un menu (aria-haspopup, aria-expanded, aria-controls).
// tone "danger" : action destructive (supprimer), rouge au survol. className : placement (marges), sur l'enveloppe.
// Écran tactile : zone de 36 px au lieu de 28 (doigt), sans changer l'affichage à la souris.
export function IconButton({
  icon,
  label,
  hint,
  onClick,
  pressed,
  iconClassName = "",
  menu,
  tone,
  className = "",
}: {
  icon: IconName;
  label: string;
  hint?: string;
  onClick: () => void;
  pressed?: boolean;
  iconClassName?: string;
  menu?: { open: boolean; id: string };
  tone?: "danger";
  className?: string;
}) {
  const hintId = useId();
  return (
    <span className={`group/hint relative inline-flex ${className}`}>
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-pressed={pressed}
        aria-haspopup={menu ? "menu" : undefined}
        aria-expanded={menu?.open}
        aria-controls={menu?.id}
        aria-describedby={hint ? hintId : undefined}
        title={hint ? undefined : label}
        className={`rounded-lg p-1.5 transition pointer-coarse:p-2.5 hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent ${
          pressed ? "text-accent" : tone === "danger" ? "text-ink-soft hover:text-error" : "text-ink-soft hover:text-ink"
        }`}
      >
        <Icon name={icon} className={`size-4 ${iconClassName}`} />
      </button>
      {hint && (
        <span
          id={hintId}
          role="tooltip"
          className="pointer-events-none absolute right-0 bottom-full z-30 mb-1.5 w-max max-w-60 rounded-lg bg-ink px-2.5 py-1.5 text-label-sm text-surface opacity-0 shadow-sm transition-opacity group-hover/hint:opacity-100 group-has-focus-visible/hint:opacity-100"
        >
          {hint}
        </span>
      )}
    </span>
  );
}
