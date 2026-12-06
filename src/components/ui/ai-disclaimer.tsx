import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export const MANDATORY_AI_DISCLAIMER_TEXT =
  "AI can be wrong. Advice is based on past data and trends and is not guaranteed. Confirm the rate at the mandi before selling.";

export interface AIDisclaimerProps {
  prefixLabel?: string;
  showPrefix?: boolean;
  text?: string;
  hindiSubline?: string;
  className?: string;
}

export function AIDisclaimer({
  prefixLabel = "AI",
  showPrefix = false,
  text,
  hindiSubline,
  className,
}: AIDisclaimerProps) {
  return (
    <div
      role="note"
      className={cn(
        "flex items-start gap-2.5 rounded-[24px] border border-ink/12 bg-white/80 px-4 py-3 text-sm text-ink",
        className
      )}
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-warn"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      <div className="flex flex-col gap-1 leading-snug text-ink-muted">
        <p>
          {showPrefix && prefixLabel ? (
            <span className="font-semibold text-ink">{prefixLabel}: </span>
          ) : null}
          {text ?? MANDATORY_AI_DISCLAIMER_TEXT}
        </p>
        {hindiSubline ? (
          <p className="text-xs font-medium text-ink-muted">{hindiSubline}</p>
        ) : null}
      </div>
    </div>
  );
}
