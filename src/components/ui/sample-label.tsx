import * as React from "react";
import { cn } from "@/lib/utils";

export interface SampleLabelProps {
  label?: string;
  className?: string;
}

/**
 * Quiet mockup marker for the landing page and preview blocks.
 * Blue-soft outline pill with ink 11px uppercase label and ink dot (never lime).
 */
export function SampleLabel({
  label = "SAMPLE PREVIEW",
  className,
}: SampleLabelProps) {
  return (
    <span
      data-testid="sample-label"
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-blue bg-blue-soft/45 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink",
        className
      )}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ink" />
      <span>{label}</span>
    </span>
  );
}
