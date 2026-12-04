import type { ComponentProps, ReactNode } from "react";

type CheckboxProps = Omit<ComponentProps<"input">, "type"> & { children: ReactNode };

export function Checkbox({ className = "", children, ...props }: CheckboxProps) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-2 select-none has-disabled:cursor-not-allowed ${className}`}>
      <input type="checkbox" className="size-4.5 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-50" {...props} />
      <span className="text-body-sm text-ink-soft">{children}</span>
    </label>
  );
}
