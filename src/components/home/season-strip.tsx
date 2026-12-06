"use client";

import Link from "next/link";
import { Calendar, Sparkles } from "lucide-react";
import { useToday } from "@/hooks/use-today";
import { useI18n } from "@/i18n/i18n-context";
import { formatDateForLocale, getSeasonLabel } from "@/lib/season";
import { Glass } from "@/components/ui";

export function SeasonStrip() {
  const { locale, t } = useI18n();
  const su = t.seasonUi;
  const { today, season, nextSeason, nextSeasonStartDate, daysUntilNext } =
    useToday();

  const formattedDate = formatDateForLocale(today, locale, "full");
  const currentLabel = getSeasonLabel(season, today, locale);
  const nextLabel = getSeasonLabel(nextSeason, nextSeasonStartDate, locale);

  return (
    <Glass
      variant="frost"
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink/12 bg-blue-soft">
          <Calendar className="h-4 w-4 text-ink" strokeWidth={1.5} />
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow">{su.stripEyebrow}</span>
            <span className="rounded-full border border-ink/12 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-ink">
              {su.generalGuidanceBadge}
            </span>
          </div>
          <h2 className="mt-0.5 font-display text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            {currentLabel}
          </h2>
          <p className="mt-1 text-base font-medium text-ink-muted">
            {formattedDate} · {su.sowingLabel}: {season.sowingNote} ·{" "}
            {su.harvestLabel}: {season.harvestNote}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <span className="rounded-full border border-ink/15 bg-blue-soft/65 px-3 py-1.5 text-xs font-semibold tabular-nums text-ink">
          {nextLabel} · {su.startsInPrefix} {daysUntilNext} {su.daysSuffix}
        </span>

        <Link
          href="/planner"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-ink/20 bg-white/85 px-3.5 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-lime/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <Sparkles className="h-3.5 w-3.5 text-ink" strokeWidth={1.6} />
          <span>{su.planNextBtn}</span>
        </Link>
      </div>
    </Glass>
  );
}
