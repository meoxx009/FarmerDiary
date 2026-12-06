import * as React from "react";
import { cn } from "@/lib/utils";

export interface ShimmerProps extends React.HTMLAttributes<HTMLDivElement> {
  rounded?: "card" | "pill" | "md";
}

export function Shimmer({
  rounded = "md",
  className,
  ...props
}: ShimmerProps) {
  const radiusClass =
    rounded === "card"
      ? "rounded-[24px]"
      : rounded === "pill"
        ? "rounded-full"
        : "rounded-xl";

  return (
    <div
      aria-busy="true"
      className={cn(
        "relative overflow-hidden bg-blue-soft/85",
        radiusClass,
        className
      )}
      {...props}
    >
      <div
        aria-hidden="true"
        className="fd-shimmer-bar absolute inset-0 bg-gradient-to-r from-transparent via-white/70 to-transparent"
      />
    </div>
  );
}
