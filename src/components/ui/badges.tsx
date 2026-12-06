"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { AlertTriangle, CheckCircle2, CircleDot, ShieldCheck } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { SPRING_SNAPPY } from "@/components/motion/springs";
import { cn } from "@/lib/utils";
import { SampleLabel } from "./sample-label";

export type ConfidenceLevel = "High" | "Medium" | "Low";

export interface ChipProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

export function Chip({
  selected = false,
  className,
  type = "button",
  children,
  ...props
}: ChipProps) {
  const prefersReduced = useReducedMotion();

  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        "relative inline-flex min-h-[44px] items-center gap-2 overflow-hidden rounded-full px-4 py-2 text-sm font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-ivory",
        selected
          ? "bg-blue text-ink border border-ink/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]"
          : "glass-clear text-ink border border-ink/12 hover:bg-white/75",
        className
      )}
      {...props}
    >
      {selected && !prefersReduced && (
        <motion.span
          key="chip-ripple"
          aria-hidden="true"
          initial={{ scale: 0.55, opacity: 0.45 }}
          animate={{ scale: 1.35, opacity: 0 }}
          transition={SPRING_SNAPPY}
          className="pointer-events-none absolute inset-0 rounded-full bg-blue-soft"
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2">
        {children}
      </span>
    </button>
  );
}

export interface ConfidenceBadgeProps {
  level: ConfidenceLevel;
  label?: string;
  className?: string;
}

export function ConfidenceBadge({
  level,
  label,
  className,
}: ConfidenceBadgeProps) {
  const displayLabel = label ?? level;

  if (level === "High") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-ink/25 bg-lime px-3 py-1 text-xs font-semibold text-ink",
          className
        )}
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-ink" strokeWidth={1.5} />
        <span>{displayLabel}</span>
      </span>
    );
  }

  if (level === "Medium") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-ink/18 bg-blue-soft px-3 py-1 text-xs font-semibold text-ink",
          className
        )}
      >
        <CircleDot className="h-3.5 w-3.5 text-ink" strokeWidth={1.5} />
        <span>{displayLabel}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-white/85 px-3 py-1 text-xs font-semibold text-ink",
        className
      )}
    >
      <AlertTriangle className="h-3.5 w-3.5 text-warn" strokeWidth={1.5} />
      <span>{displayLabel}</span>
    </span>
  );
}

export function DemoDataChip({
  label = "Demo data",
  surface,
  className,
}: {
  label?: string;
  surface?: "landing" | "app";
  className?: string;
}) {
  const pathname = usePathname();
  const isLanding = surface === "landing" || (surface !== "app" && pathname === "/");

  if (isLanding) {
    return <SampleLabel className={className} />;
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-ink/25 bg-lime px-3 py-0.5 text-xs font-semibold text-ink",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-ink"
      />
      <span>{label}</span>
    </span>
  );
}

export function LastUpdated({
  timestamp,
  source,
  prefix = "Last updated:",
  className,
}: {
  timestamp: string;
  source?: string;
  prefix?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted",
        className
      )}
    >
      <span>
        {prefix} {timestamp}
      </span>
      {source && <span className="font-medium text-ink/75">{source}</span>}
    </div>
  );
}

export function VerifiedBadge({
  label = "Verified",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-ink/18 bg-blue-soft px-3 py-1 text-xs font-semibold text-ink",
        className
      )}
    >
      <ShieldCheck className="h-3.5 w-3.5 text-ink" strokeWidth={1.5} />
      <span>{label}</span>
    </span>
  );
}
