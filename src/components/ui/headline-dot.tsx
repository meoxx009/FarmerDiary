import * as React from "react";
import { cn } from "@/lib/utils";

export interface HeadlineDotProps {
  text: string;
  dotSize?: "md" | "lg";
  className?: string;
}

export function HeadlineDot({
  text,
  dotSize = "md",
  className,
}: HeadlineDotProps) {
  const parts = text.trimEnd().split(/\s+/);
  const lastWord = parts.pop() ?? "";
  const leading = parts.join(" ");

  const dotClass =
    dotSize === "lg"
      ? "ml-2 inline-block h-2.5 w-2.5 rounded-full bg-lime ring-1 ring-ink/30 align-baseline"
      : "ml-1.5 inline-block h-2 w-2 rounded-full bg-lime ring-1 ring-ink/30 align-baseline";

  return (
    <span className={cn(className)}>
      {leading ? `${leading} ` : ""}
      <span className="whitespace-nowrap">
        {lastWord}
        <span aria-hidden="true" className={dotClass} />
      </span>
    </span>
  );
}
