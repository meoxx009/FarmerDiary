import * as React from "react";
import { cn } from "@/lib/utils";
import { HeadlineDot } from "./headline-dot";

export interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  sub?: string;
  headingId?: string;
  align?: "left" | "center";
  dotSize?: "md" | "lg";
  withDot?: boolean;
  className?: string;
}

/**
 * Standard landing & section header applying DESIGN.md typography rules:
 * Bricolage Grotesque 800 (-0.02em) in Latin, Noto Sans Devanagari 800 (0 tracking,
 * 1.3 line-height) in Hindi, optional sub-line, and trailing lime HeadlineDot.
 */
export function SectionHeader({
  eyebrow,
  title,
  sub,
  headingId,
  align = "left",
  dotSize = "md",
  withDot = true,
  className,
}: SectionHeaderProps) {
  const isCentered = align === "center";

  return (
    <header
      className={cn(
        "flex flex-col gap-3",
        isCentered ? "items-center text-center" : "items-start text-left",
        className
      )}
    >
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 id={headingId} className="landing-h2 font-display text-ink">
        {withDot ? <HeadlineDot text={title} dotSize={dotSize} /> : title}
      </h2>
      {sub && (
        <p
          className={cn(
            "text-base leading-relaxed text-ink-muted sm:text-[17px]",
            isCentered ? "max-w-xl" : "max-w-2xl"
          )}
        >
          {sub}
        </p>
      )}
    </header>
  );
}
