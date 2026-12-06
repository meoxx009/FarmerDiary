"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps {
  value: string;
  onValueChange: (value: string) => void;
  options: ReadonlyArray<SelectOption>;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function SelectField({
  value,
  onValueChange,
  options,
  placeholder,
  ariaLabel,
  className,
}: SelectFieldProps) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
      <SelectPrimitive.Trigger
        aria-label={ariaLabel}
        className={cn(
          "inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-full border border-ink/15 bg-white/75 px-4 py-2.5 text-base text-ink backdrop-blur-md transition-colors hover:bg-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory",
          className
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="h-4 w-4 text-ink-muted" strokeWidth={1.5} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          className="glass-popover z-[var(--z-popover)] max-h-[min(60vh,420px)] min-w-[var(--radix-select-trigger-width)] overflow-y-auto rounded-[24px] p-1.5 text-ink"
        >
          <SelectPrimitive.Viewport className="flex flex-col gap-0.5">
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt.value}
                value={opt.value}
                className="relative flex min-h-[44px] cursor-pointer select-none items-center justify-between rounded-full px-4 py-2 text-base text-ink outline-none transition-colors data-[highlighted]:bg-blue-soft/80 data-[state=checked]:bg-blue/65"
              >
                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator>
                  <Check className="h-4 w-4 text-ink" strokeWidth={1.5} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
