"use client";

import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export interface ToggleProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  className?: string;
}

export function Toggle({
  id,
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  className,
}: ToggleProps) {
  const generatedId = React.useId();
  const controlId = id ?? generatedId;

  return (
    <div
      className={cn(
        "flex min-h-[44px] items-center justify-between gap-4 rounded-[24px] border border-ink/12 bg-white/60 px-4 py-2.5",
        className
      )}
    >
      <label
        htmlFor={controlId}
        className="flex flex-1 cursor-pointer flex-col gap-0.5 select-none"
      >
        <span className="text-base font-semibold text-ink">{label}</span>
        {description ? (
          <span className="text-sm text-ink-muted">{description}</span>
        ) : null}
      </label>

      <SwitchPrimitive.Root
        id={controlId}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className={cn(
          "relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border border-ink/20 p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-blue" : "bg-blue-soft/90"
        )}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            "pointer-events-none block h-6 w-6 rounded-full border border-ink/20 bg-white shadow-xs transition-transform duration-200",
            checked ? "translate-x-6" : "translate-x-0"
          )}
        />
      </SwitchPrimitive.Root>
    </div>
  );
}
