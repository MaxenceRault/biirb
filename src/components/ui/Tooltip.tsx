"use client";

import { cloneElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";

type Align = "start" | "center" | "end";

const ALIGN: Record<Align, string> = { start: "left-0", center: "left-1/2 -translate-x-1/2", end: "right-0" };

// Infobulle (survol, clavier) posée sur un élément focusable : son texte est relié par aria-describedby. Remplace un
// texte d'aide affiché en permanence à côté d'un bouton ou d'un champ.
export function Tooltip({ content, children, align = "center" }: { content: ReactNode; children: ReactElement<{ "aria-describedby"?: string }>; align?: Align }) {
  const id = useId();
  return (
    <span className="group/tip relative inline-flex">
      {cloneElement(children, { "aria-describedby": id })}
      <TooltipBubble id={id} align={align} visible={false}>
        {content}
      </TooltipBubble>
    </span>
  );
}

// Petit « i » à côté d'un titre ou d'un champ : l'aide s'affiche au survol, au clavier, et au toucher (mobile : pas de
// survol, un appui l'ouvre, un autre appui, Échap ou un appui ailleurs la ferme).
export function InfoTip({ label, children, align = "center" }: { label: string; children: ReactNode; align?: Align }) {
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <span ref={root} className="group/tip relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex size-6 items-center justify-center rounded-full text-ink-soft transition hover:bg-surface-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-accent/25 focus-visible:outline-none"
      >
        <Icon name="info" className="size-4" />
      </button>
      <TooltipBubble id={id} align={align} visible={open}>
        {children}
      </TooltipBubble>
    </span>
  );
}

function TooltipBubble({ id, align, visible, children }: { id: string; align: Align; visible: boolean; children: ReactNode }) {
  return (
    <span
      id={id}
      role="tooltip"
      // Masquée (display: none) tant qu'elle n'est pas affichée : invisible, elle élargirait quand même la page sur téléphone.
      className={`pointer-events-none absolute bottom-full z-30 mb-1.5 w-max max-w-[min(18rem,calc(100vw-4rem))] rounded-lg bg-ink px-2.5 py-1.5 text-left text-label-sm font-normal tracking-normal text-surface normal-case shadow-sm group-hover/tip:block group-has-focus-visible/tip:block ${ALIGN[align]} ${
        visible ? "block" : "hidden"
      }`}
    >
      {children}
    </span>
  );
}
