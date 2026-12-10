"use client";

import type { ReactNode } from "react";
import { handleTabListKeys, SEGMENTED_TRACK_CLASS_NAME, segmentClassName, type SegmentSize } from "@/components/ui/segmented";

export type SegmentOption<T> = { value: T; label: ReactNode };

// mode "tabs" : onglets qui changent ce qui est affiché dessous (tablist, aria-selected, flèches du clavier ; tabId et
// panelId relient chaque onglet à son panneau). mode "toggle" : choix d'un réglage (aria-pressed).
export function SegmentedControl<T extends string | boolean>({
  mode,
  label,
  options,
  value,
  onChange,
  size = "md",
  className = "flex",
  segmentClassName: extra = "",
  tabId,
  panelId,
}: {
  mode: "tabs" | "toggle";
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: SegmentSize;
  // Disposition de la piste (flex, grille…), ajoutée à son style.
  className?: string;
  segmentClassName?: string;
  tabId?: (value: T) => string;
  panelId?: string;
}) {
  const tabs = mode === "tabs";
  return (
    <div
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      onKeyDown={tabs ? handleTabListKeys : undefined}
      className={`${SEGMENTED_TRACK_CLASS_NAME} ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            id={tabs && tabId ? tabId(option.value) : undefined}
            role={tabs ? "tab" : undefined}
            aria-selected={tabs ? active : undefined}
            aria-controls={tabs ? panelId : undefined}
            aria-pressed={tabs ? undefined : active}
            tabIndex={tabs && !active ? -1 : undefined}
            onClick={() => onChange(option.value)}
            className={`${segmentClassName(active, size)} ${extra}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
