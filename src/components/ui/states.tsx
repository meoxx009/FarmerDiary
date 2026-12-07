import * as React from "react";
import { AlertTriangle, RotateCw, WifiOff, type LucideIcon } from "lucide-react";
import { Shimmer } from "@/components/motion";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Glass } from "./glass";

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <Glass variant="frost" className={cn("flex flex-col gap-3 p-5", className)}>
      <Shimmer className="h-3.5 w-1/3" rounded="pill" />
      <Shimmer className="h-8 w-1/2" rounded="md" />
      <Shimmer className="h-3.5 w-full" rounded="pill" />
    </Glass>
  );
}

export function EmptyState({
  icon: Icon,
  message,
  action,
  className,
}: {
  icon: LucideIcon;
  message: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <Glass
      variant="clear"
      className={cn(
        "flex flex-col items-center justify-center gap-3 p-6 text-center",
        className
      )}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
        <Icon className="h-5 w-5 text-ink" strokeWidth={1.5} aria-hidden="true" />
      </span>
      <p className="text-base text-ink-muted">{message}</p>
      {action}
    </Glass>
  );
}

export function ErrorRetry({
  message,
  retryLabel,
  onRetry,
  errorCode,
  className,
}: {
  message: string;
  retryLabel: string;
  onRetry: () => void;
  errorCode?: string;
  className?: string;
}) {
  return (
    <Glass
      variant="frost"
      className={cn(
        "flex flex-wrap items-center justify-between gap-4 p-5",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-warn/30 bg-white/80">
          <AlertTriangle
            className="h-4 w-4 text-warn"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </span>
        <div className="flex flex-col">
          <p className="text-base font-medium text-ink">{message}</p>
          {errorCode && (
            <span
              data-testid="error-code-label"
              className="text-[11px] font-medium text-ink-muted"
            >
              {errorCode}
            </span>
          )}
        </div>
      </div>

      <Button variant="secondary" size="sm" showDot={false} onClick={onRetry}>
        <RotateCw className="mr-1.5 inline h-4 w-4" strokeWidth={1.5} />
        {retryLabel}
      </Button>
    </Glass>
  );
}

export function OfflineBanner({
  message,
  className,
}: {
  message: string;
  className?: string;
}) {
  return (
    <Glass
      variant="clear"
      pill
      className={cn(
        "flex min-h-[44px] items-center gap-2.5 px-4 py-2 text-sm text-ink",
        className
      )}
    >
      <WifiOff className="h-4 w-4 shrink-0 text-warn" strokeWidth={1.5} aria-hidden="true" />
      <span>{message}</span>
    </Glass>
  );
}
