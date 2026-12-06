"use client";

import * as React from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { Calendar, Sparkles, X } from "lucide-react";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import { formatDateForLocale, getSeasonLabel } from "@/lib/season";
import { cn } from "@/lib/utils";

export interface SeasonChipProps {
  compact?: boolean;
  className?: string;
  testId?: string;
}

export function SeasonChip({
  compact = false,
  className,
  testId,
}: SeasonChipProps) {
  const { locale, t } = useI18n();
  const su = t.seasonUi;
  const { today, season, nextSeason, nextSeasonStartDate, daysUntilNext } =
    useToday();

  const [open, setOpen] = React.useState(false);

  const formattedFull = formatDateForLocale(today, locale, "full");
  const formattedShort = formatDateForLocale(today, locale, "short");
  const seasonLabel = getSeasonLabel(season, today, locale);
  const seasonShortName = locale === "hi" ? season.nameHi : season.nameEn;
  const nextSeasonLabel = getSeasonLabel(
    nextSeason,
    nextSeasonStartDate,
    locale
  );

  const pillText = compact
    ? `${seasonShortName} · ${formattedShort}`
    : `${formattedFull} · ${seasonLabel}`;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          data-testid={testId ?? (compact ? "season-chip-mobile" : "season-chip")}
          aria-label={su.chipAria}
          aria-expanded={open}
          className={cn(
            "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 bg-blue-soft/80 px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-blue-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:text-sm",
            className
          )}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0 text-ink" strokeWidth={1.5} />
          <span className="whitespace-nowrap">{pillText}</span>
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[55] bg-ink/20 backdrop-blur-xs" />
        <Dialog.Content
          className={cn(
            "glass-popover fixed inset-x-3 bottom-3 z-[var(--z-popover)] flex max-h-[85dvh] flex-col gap-3.5 overflow-y-auto rounded-[24px] p-5 text-ink focus:outline-none",
            "sm:inset-x-auto sm:top-[76px] sm:right-6 sm:bottom-auto sm:w-[360px]"
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="font-display text-lg font-extrabold text-ink">
                {su.popoverTitle}
              </Dialog.Title>
              <Dialog.Description className="text-xs font-medium text-ink-muted">
                {formattedFull} · {today}
              </Dialog.Description>
            </div>

            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={su.closePopover}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-ink/12 bg-white text-ink transition-colors hover:bg-blue-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </Dialog.Close>
          </div>

          <div className="rounded-[18px] border border-ink/12 bg-blue-soft/45 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="eyebrow">{su.currentSeasonLabel}</span>
              <span className="rounded-full border border-ink/15 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                {su.generalGuidanceBadge}
              </span>
            </div>
            <p className="mt-1 font-display text-xl font-extrabold text-ink">
              {seasonLabel}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-ink">
              <div>
                <span className="text-ink-muted">{su.sowingLabel}: </span>
                <span className="font-semibold">{season.sowingNote}</span>
              </div>
              <div>
                <span className="text-ink-muted">{su.harvestLabel}: </span>
                <span className="font-semibold">{season.harvestNote}</span>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-ink-muted">
              {su.generalGuidanceNote}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-[18px] border border-ink/12 bg-white px-3.5 py-3 text-sm">
            <div>
              <p className="eyebrow">{su.nextSeasonLabel}</p>
              <p className="mt-0.5 font-semibold text-ink">{nextSeasonLabel}</p>
            </div>
            <span className="rounded-full border border-ink/15 bg-blue-soft/65 px-3 py-1 text-xs font-bold tabular-nums text-ink">
              {su.startsInPrefix} {daysUntilNext} {su.daysSuffix}
            </span>
          </div>

          <Link
            href="/planner"
            onClick={() => setOpen(false)}
            data-testid="season-chip-plan-btn"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-ink/25 bg-lime px-4 py-2 text-sm font-bold text-ink transition-transform active:scale-[0.98] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <Sparkles className="h-4 w-4 text-ink" strokeWidth={1.6} />
            <span>{su.planNextBtn}</span>
          </Link>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
