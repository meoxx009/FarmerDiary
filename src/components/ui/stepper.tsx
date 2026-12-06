"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  decrementLabel?: string;
  incrementLabel?: string;
  className?: string;
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 10000,
  step = 1,
  unit,
  decrementLabel = "Decrease",
  incrementLabel = "Increase",
  className,
}: StepperProps) {
  const canDec = value - step >= min;
  const canInc = value + step <= max;

  return (
    <div
      className={cn(
        "inline-flex min-h-[44px] items-center justify-between gap-2 rounded-full border border-ink/15 bg-white/72 p-1 backdrop-blur-md",
        className
      )}
    >
      <button
        type="button"
        aria-label={decrementLabel}
        disabled={!canDec}
        onClick={() => onChange(Math.max(min, value - step))}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/12 bg-white/80 text-ink transition-colors cursor-pointer hover:bg-blue-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-4 w-4" strokeWidth={1.5} />
      </button>

      <div className="min-w-[72px] px-2 text-center font-display text-lg font-extrabold tabular-nums text-ink">
        {value}
        {unit ? (
          <span className="ml-1 font-sans text-sm font-medium text-ink-muted">
            {unit}
          </span>
        ) : null}
      </div>

      <button
        type="button"
        aria-label={incrementLabel}
        disabled={!canInc}
        onClick={() => onChange(Math.min(max, value + step))}
        className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/12 bg-white/80 text-ink transition-colors cursor-pointer hover:bg-blue-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-4 w-4" strokeWidth={1.5} />
      </button>
    </div>
  );
}
